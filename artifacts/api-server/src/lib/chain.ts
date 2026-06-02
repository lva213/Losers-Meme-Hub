import {
  createPublicClient,
  defineChain,
  http,
  parseAbiItem,
  getAddress,
} from "viem";

const RPC_URL = process.env["MONAD_RPC_URL"] ?? "https://rpc.monad.xyz";

// $LOSERS staking contract on Monad mainnet.
export const STAKING_ADDRESS = getAddress(
  process.env["STAKING_ADDRESS"] ??
    "0x47b0Eaa85f13a985098260907dbe4688218d9d2B",
);

// Block the staking contract was deployed at — the indexer backfills from here.
export const DEPLOY_BLOCK = BigInt(
  process.env["STAKING_DEPLOY_BLOCK"] ?? "77502304",
);

export const TOKEN_DECIMALS = 18;

export const monadMainnet = defineChain({
  id: 143,
  name: "Monad",
  nativeCurrency: { name: "Monad", symbol: "MON", decimals: 18 },
  rpcUrls: { default: { http: [RPC_URL] } },
});

export const publicClient = createPublicClient({
  chain: monadMainnet,
  transport: http(RPC_URL, {
    retryCount: 3,
    retryDelay: 500,
    timeout: 15_000,
  }),
});

// The public Monad RPC counts each JSON-RPC call (even batched ones) against a
// ~50 requests/second cap. HTTP batching does not help, so instead we pace the
// *start* of every RPC call through a shared limiter to stay comfortably under
// the cap — both the leaderboard's balance reads and the indexer's getLogs
// fan-out go through here. Tune via RPC_MAX_RPS.
const RPC_MAX_RPS = Number(process.env["RPC_MAX_RPS"] ?? "25");
const MIN_INTERVAL_MS = Math.max(1, Math.ceil(1000 / RPC_MAX_RPS));
let nextSlot = 0;

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

// Serialize call starts to at most RPC_MAX_RPS per second (concurrency is
// unbounded once started; only the launch rate is capped). Safe to await in
// Promise.all fan-outs — each entry simply queues for its slot.
export async function withRpcLimit<T>(fn: () => Promise<T>): Promise<T> {
  const now = Date.now();
  const scheduled = Math.max(now, nextSlot);
  nextSlot = scheduled + MIN_INTERVAL_MS;
  const wait = scheduled - now;
  if (wait > 0) await sleep(wait);
  return fn();
}

// $LOSERS locker (LosersTokenTimeLock) on Monad mainnet.
export const LOCKER_ADDRESS = getAddress(
  process.env["LOCKER_ADDRESS"] ?? "0x44B59e2010d5a8ba435Fac21996dDF014a554Fb7",
);

export const lockerReadAbi = [
  {
    type: "function",
    name: "locksCount",
    stateMutability: "view",
    inputs: [],
    outputs: [{ type: "uint256" }],
  },
  {
    type: "function",
    name: "getLocks",
    stateMutability: "view",
    inputs: [{ type: "uint256" }, { type: "uint256" }],
    outputs: [
      {
        type: "tuple[]",
        components: [
          { type: "address", name: "token" },
          { type: "address", name: "owner" },
          { type: "uint256", name: "amount" },
          { type: "uint64", name: "createdAt" },
          { type: "uint64", name: "unlockTime" },
          { type: "uint32", name: "durationDays" },
          { type: "uint256", name: "feePaid" },
          { type: "uint256", name: "rewardEarned" },
          { type: "bool", name: "withdrawn" },
        ],
      },
    ],
  },
  {
    type: "function",
    name: "getLock",
    stateMutability: "view",
    inputs: [{ type: "uint256" }],
    outputs: [
      {
        type: "tuple",
        components: [
          { type: "address", name: "token" },
          { type: "address", name: "owner" },
          { type: "uint256", name: "amount" },
          { type: "uint64", name: "createdAt" },
          { type: "uint64", name: "unlockTime" },
          { type: "uint32", name: "durationDays" },
          { type: "uint256", name: "feePaid" },
          { type: "uint256", name: "rewardEarned" },
          { type: "bool", name: "withdrawn" },
        ],
      },
    ],
  },
] as const;

export const erc20MetaAbi = [
  {
    type: "function",
    name: "symbol",
    stateMutability: "view",
    inputs: [],
    outputs: [{ type: "string" }],
  },
  {
    type: "function",
    name: "decimals",
    stateMutability: "view",
    inputs: [],
    outputs: [{ type: "uint8" }],
  },
] as const;

// LosersRewardStreamer forwarder (trustless Sablier -> staking top-up).
// Optional: only used by the keeper. When unset, the keeper stays off.
const RAW_STREAMER = process.env["STREAMER_ADDRESS"]?.trim();
export const STREAMER_ADDRESS =
  RAW_STREAMER && /^0x[0-9a-fA-F]{40}$/.test(RAW_STREAMER)
    ? getAddress(RAW_STREAMER)
    : undefined;

// LosersLockerStreamer forwarder (trustless Sablier -> locker reward-reserve
// top-up). Independent of the staking streamer above — its own separate Sablier
// stream funds the locker. Optional: when unset, the keeper just skips the locker
// poke and only tops up staking. Shares the same ABI (poke/streamId/minTopUp).
const RAW_LOCKER_STREAMER = process.env["LOCKER_STREAMER_ADDRESS"]?.trim();
export const LOCKER_STREAMER_ADDRESS =
  RAW_LOCKER_STREAMER && /^0x[0-9a-fA-F]{40}$/.test(RAW_LOCKER_STREAMER)
    ? getAddress(RAW_LOCKER_STREAMER)
    : undefined;

// Legacy (v1) locker streamer. During the v1 -> v2 migration the keeper keeps
// poking the old streamer too, so any fees still routed to the v1 locker's
// reserve continue to flow and pre-existing v1 lockers' rewards stay funded.
// Optional: unset once all v1 locks have been withdrawn.
const RAW_LOCKER_STREAMER_V1 =
  process.env["LOCKER_STREAMER_ADDRESS_V1"]?.trim();
export const LOCKER_STREAMER_ADDRESS_V1 =
  RAW_LOCKER_STREAMER_V1 && /^0x[0-9a-fA-F]{40}$/.test(RAW_LOCKER_STREAMER_V1)
    ? getAddress(RAW_LOCKER_STREAMER_V1)
    : undefined;

export const streamerAbi = [
  {
    type: "function",
    name: "poke",
    stateMutability: "payable",
    inputs: [],
    outputs: [{ name: "forwarded", type: "uint256" }],
  },
  {
    type: "function",
    name: "streamId",
    stateMutability: "view",
    inputs: [],
    outputs: [{ type: "uint256" }],
  },
  {
    type: "function",
    name: "minTopUp",
    stateMutability: "view",
    inputs: [],
    outputs: [{ type: "uint256" }],
  },
] as const;

export const stakedEvent = parseAbiItem(
  "event Staked(address indexed user, uint256 grossAmount, uint256 netStaked, uint256 fee)",
);

export const stakingReadAbi = [
  {
    type: "function",
    name: "balances",
    stateMutability: "view",
    inputs: [{ name: "", type: "address" }],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    type: "function",
    name: "totalStaked",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    type: "function",
    name: "rewardRate",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    type: "function",
    name: "periodFinish",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "uint256" }],
  },
] as const;
