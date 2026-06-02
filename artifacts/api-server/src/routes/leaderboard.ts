import { Router, type IRouter } from "express";
import { formatUnits } from "viem";
import { db, stakersTable } from "@workspace/db";
import { GetLeaderboardResponse } from "@workspace/api-zod";
import {
  publicClient,
  STAKING_ADDRESS,
  stakingReadAbi,
  TOKEN_DECIMALS,
  withRpcLimit,
} from "../lib/chain";
import { advanceIndexer } from "../indexer";

const router: IRouter = Router();

const MAX_ENTRIES = 100;
const SECONDS_PER_DAY = 86_400n;
// Read addresses in bounded chunks so the RPC fan-out never exceeds the
// transport's batch size even as the staker roster grows.
const BALANCE_CHUNK = 100;
// Serve a cached snapshot so concurrent visitors don't each trigger a full
// chain read (which would self-throttle the public RPC).
const CACHE_TTL_MS = 15_000;

type Leaderboard = ReturnType<typeof GetLeaderboardResponse.parse>;

let cache: { data: Leaderboard; expiresAt: number } | null = null;
let inflight: Promise<Leaderboard> | null = null;

async function readBalances(addresses: string[]): Promise<bigint[]> {
  const staking = { address: STAKING_ADDRESS, abi: stakingReadAbi } as const;
  const out: bigint[] = [];
  for (let i = 0; i < addresses.length; i += BALANCE_CHUNK) {
    const chunk = addresses.slice(i, i + BALANCE_CHUNK);
    const balances = await Promise.all(
      chunk.map((address) =>
        withRpcLimit(() =>
          publicClient.readContract({
            ...staking,
            functionName: "balances",
            args: [address as `0x${string}`],
          }),
        ),
      ),
    );
    out.push(...balances);
  }
  return out;
}

async function buildLeaderboard(): Promise<Leaderboard> {
  // Drive on-demand indexing so new stakers are discovered as the site is
  // visited (works on Autoscale, which freezes between requests). Bounded and
  // failure-tolerant — serving continues from existing data either way.
  await advanceIndexer();

  const stakers = await db
    .select({ address: stakersTable.address })
    .from(stakersTable);

  const staking = { address: STAKING_ADDRESS, abi: stakingReadAbi } as const;

  const [totalStaked, rewardRate, periodFinish] = await Promise.all([
    withRpcLimit(() =>
      publicClient.readContract({ ...staking, functionName: "totalStaked" }),
    ),
    withRpcLimit(() =>
      publicClient.readContract({ ...staking, functionName: "rewardRate" }),
    ),
    withRpcLimit(() =>
      publicClient.readContract({ ...staking, functionName: "periodFinish" }),
    ),
  ]);

  const balances = await readBalances(stakers.map((s) => s.address));

  const nowSec = BigInt(Math.floor(Date.now() / 1000));
  const rewardsActive = periodFinish > nowSec && totalStaked > 0n;

  const ranked = stakers
    .map((s, i) => ({ address: s.address, balance: balances[i] ?? 0n }))
    .filter((s) => s.balance > 0n)
    .sort((a, b) =>
      a.balance < b.balance ? 1 : a.balance > b.balance ? -1 : 0,
    )
    .slice(0, MAX_ENTRIES)
    .map((s, i) => {
      const dailyYieldWei = rewardsActive
        ? (rewardRate * SECONDS_PER_DAY * s.balance) / totalStaked
        : 0n;
      return {
        rank: i + 1,
        address: s.address,
        amountStaked: formatUnits(s.balance, TOKEN_DECIMALS),
        dailyYield: formatUnits(dailyYieldWei, TOKEN_DECIMALS),
      };
    });

  return GetLeaderboardResponse.parse({
    entries: ranked,
    totalStaked: formatUnits(totalStaked, TOKEN_DECIMALS),
    rewardsActive,
    generatedAt: new Date().toISOString(),
  });
}

async function getLeaderboard(): Promise<Leaderboard> {
  if (cache && cache.expiresAt > Date.now()) return cache.data;
  // Single-flight: collapse concurrent rebuilds into one chain read.
  if (!inflight) {
    inflight = buildLeaderboard()
      .then((data) => {
        cache = { data, expiresAt: Date.now() + CACHE_TTL_MS };
        return data;
      })
      .finally(() => {
        inflight = null;
      });
  }
  return inflight;
}

router.get("/leaderboard", async (req, res) => {
  try {
    const data = await getLeaderboard();
    res.json(data);
  } catch (err) {
    req.log.error({ err }, "failed to build leaderboard");
    // Serve a stale snapshot if we have one rather than failing the page.
    if (cache) {
      res.json(cache.data);
      return;
    }
    res.status(502).json({ error: "Failed to load leaderboard" });
  }
});

export default router;
