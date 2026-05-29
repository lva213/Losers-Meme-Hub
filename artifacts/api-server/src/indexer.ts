import { db, stakersTable, indexerStateTable } from "@workspace/db";
import { sql } from "drizzle-orm";
import { logger } from "./lib/logger";
import { publicClient, STAKING_ADDRESS, DEPLOY_BLOCK, stakedEvent } from "./lib/chain";

// The Monad public RPC caps eth_getLogs at ~100 blocks per request, so we scan
// in fixed windows and advance a persisted cursor. On first run we backfill
// from the deploy block; afterwards we just track the chain head.
const INDEXER_KEY = "stakers";
const WINDOW = 100n; // max block span per eth_getLogs call
const WINDOWS_PER_TICK = 40n; // up to 4000 blocks scanned per tick
const TICK_MS = 1500;

let running = false;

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
  await db
    .insert(indexerStateTable)
    .values({ key: INDEXER_KEY, lastBlock: Number(lastBlock) })
    .onConflictDoUpdate({
      target: indexerStateTable.key,
      set: { lastBlock: Number(lastBlock) },
    });
}

async function upsertStakers(entries: { address: string; block: bigint }[]): Promise<void> {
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
      publicClient.getLogs({
        address: STAKING_ADDRESS,
        event: stakedEvent,
        fromBlock: w.from,
        toBlock: w.to,
      }),
    ),
  );

  const found: { address: string; block: bigint }[] = [];
  for (const logs of logsPerWindow) {
    for (const log of logs) {
      const user = log.args.user;
      if (user) found.push({ address: user, block: log.blockNumber ?? toBlock });
    }
  }
  await upsertStakers(found);
}

async function tick(): Promise<void> {
  const cursor = await loadCursor();
  const head = await publicClient.getBlockNumber();
  if (cursor >= head) return;

  const fromBlock = cursor + 1n;
  const maxSpan = WINDOW * WINDOWS_PER_TICK;
  const toBlock = fromBlock + maxSpan - 1n > head ? head : fromBlock + maxSpan - 1n;

  await scanRange(fromBlock, toBlock);
  await saveCursor(toBlock);

  const behind = head - toBlock;
  if (behind > 0n) {
    logger.info({ toBlock: Number(toBlock), behind: Number(behind) }, "indexer backfilling");
  }
}

export function startStakerIndexer(): void {
  if (running) return;
  running = true;
  logger.info(
    { staking: STAKING_ADDRESS, deployBlock: Number(DEPLOY_BLOCK) },
    "starting staker indexer",
  );

  const loop = async () => {
    try {
      await tick();
    } catch (err) {
      logger.error({ err }, "indexer tick failed");
    } finally {
      setTimeout(loop, TICK_MS);
    }
  };
  void loop();
}
