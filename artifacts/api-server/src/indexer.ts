import { db, stakersTable, indexerStateTable } from "@workspace/db";
import { sql } from "drizzle-orm";
import { logger } from "./lib/logger";
import {
  publicClient,
  STAKING_ADDRESS,
  DEPLOY_BLOCK,
  stakedEvent,
  withRpcLimit,
} from "./lib/chain";

// The staking contract exposes no on-chain list of stakers, so we discover them
// by scanning `Staked` events. The Monad public RPC caps eth_getLogs at ~100
// blocks per request, so we scan in fixed windows and persist a cursor.
//
// This runs on-demand (driven by leaderboard requests) rather than as an
// always-on loop, so it works on Autoscale deployments that freeze between
// requests. Each call advances the cursor by a bounded budget to keep request
// latency low; over successive visits it backfills from the deploy block and
// then stays at the chain head. Live balances are always read fresh at serve
// time, so existing stakers' amounts are never stale — only the discovery of
// brand-new stakers waits for the cursor to reach their block.
const INDEXER_KEY = "stakers";
const WINDOW = 100n; // max block span per eth_getLogs call
const WINDOWS_PER_CALL = 50n; // up to 5000 blocks scanned per invocation

let inflight: Promise<void> | null = null;

async function loadCursor(): Promise<bigint> {
  const rows = await db
    .select()
    .from(indexerStateTable)
    .where(sql`${indexerStateTable.key} = ${INDEXER_KEY}`)
    .limit(1);
  const row = rows[0];
  if (row) return BigInt(row.lastBlock);
  // Start one block before deploy so the deploy block itself is scanned.
  return DEPLOY_BLOCK - 1n;
}

async function saveCursor(lastBlock: bigint): Promise<void> {
  // Monotonic: never move the cursor backwards. Guards against a slower
  // instance (or a re-scan) overwriting a newer cursor with an older value,
  // which would otherwise trigger redundant re-scans.
  await db
    .insert(indexerStateTable)
    .values({ key: INDEXER_KEY, lastBlock: Number(lastBlock) })
    .onConflictDoUpdate({
      target: indexerStateTable.key,
      set: {
        lastBlock: sql`GREATEST(${indexerStateTable.lastBlock}, ${Number(lastBlock)})`,
      },
    });
}

async function upsertStakers(
  entries: { address: string; block: bigint }[],
): Promise<void> {
  if (entries.length === 0) return;
  // Dedupe within the batch, keeping the earliest block per address.
  const earliest = new Map<string, bigint>();
  for (const e of entries) {
    const prev = earliest.get(e.address);
    if (prev === undefined || e.block < prev) earliest.set(e.address, e.block);
  }
  const values = Array.from(earliest, ([address, block]) => ({
    address,
    firstSeenBlock: Number(block),
  }));
  await db
    .insert(stakersTable)
    .values(values)
    .onConflictDoNothing({ target: stakersTable.address });
}

async function scanRange(fromBlock: bigint, toBlock: bigint): Promise<void> {
  const windows: { from: bigint; to: bigint }[] = [];
  for (let from = fromBlock; from <= toBlock; from += WINDOW) {
    const to = from + WINDOW - 1n > toBlock ? toBlock : from + WINDOW - 1n;
    windows.push({ from, to });
  }

  const logsPerWindow = await Promise.all(
    windows.map((w) =>
      withRpcLimit(() =>
        publicClient.getLogs({
          address: STAKING_ADDRESS,
          event: stakedEvent,
          fromBlock: w.from,
          toBlock: w.to,
        }),
      ),
    ),
  );

  const found: { address: string; block: bigint }[] = [];
  for (const logs of logsPerWindow) {
    for (const log of logs) {
      const user = log.args.user;
      if (user)
        found.push({ address: user, block: log.blockNumber ?? toBlock });
    }
  }
  await upsertStakers(found);
}

async function runOnce(): Promise<void> {
  const cursor = await loadCursor();
  const head = await withRpcLimit(() => publicClient.getBlockNumber());
  if (cursor >= head) return;

  const fromBlock = cursor + 1n;
  const maxSpan = WINDOW * WINDOWS_PER_CALL;
  const toBlock =
    fromBlock + maxSpan - 1n > head ? head : fromBlock + maxSpan - 1n;

  await scanRange(fromBlock, toBlock);
  await saveCursor(toBlock);

  const behind = head - toBlock;
  if (behind > 0n) {
    logger.info(
      { toBlock: Number(toBlock), behind: Number(behind) },
      "indexer catching up",
    );
  }
}

// Advance the staker index by one bounded budget. Safe to call on every
// leaderboard request: concurrent calls within an instance are collapsed, and
// indexing failures are swallowed so serving can continue from existing data.
export async function advanceIndexer(): Promise<void> {
  if (inflight) return inflight;
  inflight = runOnce()
    .catch((err) => {
      logger.error({ err }, "indexer run failed");
    })
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

// Background catch-up loop. The request-driven advance alone only moves the
// cursor on cache-missed leaderboard requests (≤ once per cache TTL), which is
// not enough to keep pace with Monad's fast blocks on a low-traffic site — the
// cursor drifts far behind the head and newly-staked wallets stay invisible.
// This timer keeps advancing the cursor whenever the process is awake, so the
// roster stays current. On an always-on (Reserved VM) deployment it stays at
// the head; on Autoscale it catches up quickly whenever an instance is serving.
// `advanceIndexer` collapses overlap, so a slow run never stacks ticks.
let loopStarted = false;
export function startIndexerLoop(): void {
  if (loopStarted) return;
  loopStarted = true;
  const parsed = Number(process.env["INDEXER_INTERVAL_MS"] ?? "2000");
  // Guard against a misconfigured value spinning a tight loop.
  const intervalMs = Number.isFinite(parsed) && parsed >= 250 ? parsed : 2000;
  const tick = async () => {
    await advanceIndexer();
    setTimeout(tick, intervalMs).unref();
  };
  setTimeout(tick, 0).unref();
  logger.info({ intervalMs }, "indexer background loop started");
}
