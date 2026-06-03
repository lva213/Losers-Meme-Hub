// $LOSERS token address on Monad mainnet.
export const TOKEN_ADDRESS =
  "0x68f80416af610aa46d92b31f71B61671548a7777" as const;

// Staking contract address — set VITE_STAKING_ADDRESS once deployed on Monad.
// When unset, the UI falls back to mock numbers and prints "preview" labels.
const RAW_STAKING_ADDR = (
  import.meta.env.VITE_STAKING_ADDRESS as string | undefined
)?.trim();
export const STAKING_ADDRESS =
  RAW_STAKING_ADDR && /^0x[0-9a-fA-F]{40}$/.test(RAW_STAKING_ADDR)
    ? (RAW_STAKING_ADDR as `0x${string}`)
    : undefined;

export const TOKEN_DECIMALS = 18;
export const SECONDS_PER_YEAR = 365 * 24 * 60 * 60;

// Monad mainnet chain id. All contracts live here, so read hooks pin to this
// chain — otherwise a visitor with no wallet (or a wallet on another chain)
// reads an address that has no contract and the UI shows all zeros.
export const MAINNET_CHAIN_ID = 143;

// ---------------------------------------------------------------------------
// Sablier reward streamer (LosersRewardStreamer)
// ---------------------------------------------------------------------------
// Trustless, permissionless forwarder that pulls $LOSERS out of a public Sablier
// Flow stream and tops up the staking reward pool. When unset, the stake page
// simply doesn't show the "auto-funded via Sablier" surfacing.
const RAW_STREAMER_ADDR = (
  import.meta.env.VITE_STREAMER_ADDRESS as string | undefined
)?.trim();
export const STREAMER_ADDRESS =
  RAW_STREAMER_ADDR && /^0x[0-9a-fA-F]{40}$/.test(RAW_STREAMER_ADDR)
    ? (RAW_STREAMER_ADDR as `0x${string}`)
    : undefined;

// Sablier stream id whose recipient is the streamer (for display/link and the
// live withdrawable read). Falls back to VITE_SABLIER_STREAM_ID when set.
const RAW_STREAM_ID = (
  import.meta.env.VITE_SABLIER_STREAM_ID as string | undefined
)?.trim();
export const SABLIER_STREAM_ID =
  RAW_STREAM_ID && /^\d+$/.test(RAW_STREAM_ID) ? RAW_STREAM_ID : undefined;

// Sablier Flow contract on Monad mainnet (holds the reward stream). Override via
// VITE_SABLIER_FLOW_ADDRESS if Sablier redeploys.
const RAW_FLOW_ADDR = (
  import.meta.env.VITE_SABLIER_FLOW_ADDRESS as string | undefined
)?.trim();
export const SABLIER_FLOW_ADDRESS = (
  RAW_FLOW_ADDR && /^0x[0-9a-fA-F]{40}$/.test(RAW_FLOW_ADDR)
    ? RAW_FLOW_ADDR
    : "0x95004df5abe86a246664d8f5fb2683f24df768d1"
) as `0x${string}`;

// MonadExplorer address page (always-valid fallback link target).
export const explorerAddressUrl = (addr: string) =>
  `https://monadexplorer.com/address/${addr}`;

// Sablier app contract alias for the Flow release deployed on Monad. The app's
// canonical stream URL is keyed by `{alias}-{chainId}-{streamId}`, where the
// alias encodes the Flow contract version: FL=v1.0, FL2=v1.1, FL3=v2.0,
// FL4=v3.0. Monad runs Sablier Flow v3.0 (=> FL4). Override via
// VITE_SABLIER_FLOW_ALIAS if Sablier upgrades the Flow contract on Monad.
const RAW_FLOW_ALIAS = (
  import.meta.env.VITE_SABLIER_FLOW_ALIAS as string | undefined
)?.trim();
export const SABLIER_FLOW_ALIAS =
  RAW_FLOW_ALIAS && /^[A-Z]{2}\d*$/.test(RAW_FLOW_ALIAS)
    ? RAW_FLOW_ALIAS
    : "FL4";

// Canonical Sablier app page for a Flow stream. Flow streams live under the
// "payments" namespace (Lockup/vesting streams use "vesting"); the legacy
// /stream/{id} path just redirects here. Shows the live funding schedule.
export const sablierFlowStreamUrl = (streamId: string | number | bigint) =>
  `https://app.sablier.com/payments/stream/${SABLIER_FLOW_ALIAS}-${MAINNET_CHAIN_ID}-${streamId}`;

// Explicit full-URL override (wins over everything when set).
const RAW_STREAM_URL = (
  import.meta.env.VITE_SABLIER_STREAM_URL as string | undefined
)?.trim();
const SABLIER_STREAM_URL_OVERRIDE =
  RAW_STREAM_URL && /^https?:\/\//.test(RAW_STREAM_URL)
    ? RAW_STREAM_URL
    : undefined;

// Resolve the public "view stream" link for holders. Preference order:
//   1. explicit VITE_SABLIER_STREAM_URL override
//   2. the canonical Sablier app page for the resolved stream id (live on-chain
//      id preferred, else build-time VITE_SABLIER_STREAM_ID) — this lands holders
//      on the actual stream page showing the funding schedule
//   3. the streamer contract on MonadExplorer (never-broken fallback so holders
//      can still verify funding on-chain when no stream id is known)
export function sablierStreamUrlFor(
  streamId?: string | number | bigint,
): string | undefined {
  if (SABLIER_STREAM_URL_OVERRIDE) return SABLIER_STREAM_URL_OVERRIDE;
  const id = streamId ?? SABLIER_STREAM_ID;
  if (id !== undefined && id !== null && `${id}` !== "" && `${id}` !== "0") {
    return sablierFlowStreamUrl(id);
  }
  return STREAMER_ADDRESS ? explorerAddressUrl(STREAMER_ADDRESS) : undefined;
}

// Backward-compatible static link (no live stream id resolved). Prefer
// sablierStreamUrlFor(liveStreamId) at call sites that have the on-chain id.
export const sablierStreamUrl: string | undefined = sablierStreamUrlFor();

// ---------------------------------------------------------------------------
// Losers Locker (LosersTokenTimeLock)
// ---------------------------------------------------------------------------

// ACTIVE locker contract — set VITE_LOCKER_ADDRESS to the v2 locker. This is the
// contract new locks are created in and the one that supports early unlock.
// When unset, the Locker page shows a "launching soon" preview instead of live data.
const RAW_LOCKER_ADDR = (
  import.meta.env.VITE_LOCKER_ADDRESS as string | undefined
)?.trim();
export const LOCKER_ADDRESS =
  RAW_LOCKER_ADDR && /^0x[0-9a-fA-F]{40}$/.test(RAW_LOCKER_ADDR)
    ? (RAW_LOCKER_ADDR as `0x${string}`)
    : undefined;

// LEGACY locker (v1) — the immutable original locker. New locks always go to the
// active (v2) locker above, but holders with existing v1 locks must still be able
// to see and unlock them, so we keep reading this address when set. v1 has no
// early-unlock path; its locks only become withdrawable at maturity.
const RAW_LOCKER_V1_ADDR = (
  import.meta.env.VITE_LOCKER_V1_ADDRESS as string | undefined
)?.trim();
export const LOCKER_V1_ADDRESS =
  RAW_LOCKER_V1_ADDR && /^0x[0-9a-fA-F]{40}$/.test(RAW_LOCKER_V1_ADDR)
    ? (RAW_LOCKER_V1_ADDR as `0x${string}`)
    : undefined;

// Fee charged on the USD value of locked tokens, paid in $LOSERS (basis points).
export const LOCK_FEE_BPS = 600; // 6%
// Split of that fee: half to rewards, half to the team (i.e. 3% + 3% of value).
export const LOCK_FEE_REWARDS_BPS = 300; // 3% of value
export const LOCK_FEE_TEAM_BPS = 300; // 3% of value

// Early-unlock penalty (v2 only): exit a lock before maturity and forfeit the
// accrued reward, paying a penalty taken from the LOCKED principal. The penalty
// is split 50/50 between the rewards streamer and the team wallet (10% + 10%).
export const EARLY_UNLOCK_PENALTY_BPS = 2_000; // 20% of principal
export const EARLY_UNLOCK_PENALTY_REWARDS_BPS = 1_000; // 10% to locker rewards
export const EARLY_UNLOCK_PENALTY_TEAM_BPS = 1_000; // 10% to team

// Selectable lock durations and their reward multipliers (reward = fee paid × multiplier).
// Mirrors the on-chain default tiers in LosersTokenTimeLock; the contract owner can adjust.
export const LOCK_DURATIONS = [
  { days: 30, label: "30 days", rewardBps: 2_500, rewardLabel: "0.25×" },
  { days: 90, label: "90 days", rewardBps: 7_500, rewardLabel: "0.75×" },
  { days: 180, label: "180 days", rewardBps: 15_000, rewardLabel: "1.5×" },
  { days: 365, label: "365 days", rewardBps: 30_000, rewardLabel: "3×" },
] as const;

export const lockerAbi = [
  // Global stats
  {
    type: "function",
    name: "locksCount",
    stateMutability: "view",
    inputs: [],
    outputs: [{ type: "uint256" }],
  },
  {
    type: "function",
    name: "activeLocks",
    stateMutability: "view",
    inputs: [],
    outputs: [{ type: "uint256" }],
  },
  {
    type: "function",
    name: "totalFeesCollected",
    stateMutability: "view",
    inputs: [],
    outputs: [{ type: "uint256" }],
  },
  {
    type: "function",
    name: "totalRewardsPaid",
    stateMutability: "view",
    inputs: [],
    outputs: [{ type: "uint256" }],
  },
  {
    type: "function",
    name: "rewardReserve",
    stateMutability: "view",
    inputs: [],
    outputs: [{ type: "uint256" }],
  },
  {
    type: "function",
    name: "teamWallet",
    stateMutability: "view",
    inputs: [],
    outputs: [{ type: "address" }],
  },
  {
    type: "function",
    name: "rewardsWallet",
    stateMutability: "view",
    inputs: [],
    outputs: [{ type: "address" }],
  },
  // Tier read: returns (enabled, rewardBps)
  {
    type: "function",
    name: "tiers",
    stateMutability: "view",
    inputs: [{ type: "uint32" }],
    outputs: [
      { type: "bool", name: "enabled" },
      { type: "uint16", name: "rewardBps" },
    ],
  },
  // Lock reads
  {
    type: "function",
    name: "userLockIds",
    stateMutability: "view",
    inputs: [{ type: "address" }],
    outputs: [{ type: "uint256[]" }],
  },
  {
    type: "function",
    name: "isUnlockable",
    stateMutability: "view",
    inputs: [{ type: "uint256" }],
    outputs: [{ type: "bool" }],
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
  // Writes
  {
    type: "function",
    name: "createLock",
    stateMutability: "nonpayable",
    inputs: [
      { type: "address" },
      { type: "uint256" },
      { type: "uint32" },
      { type: "uint256" },
    ],
    outputs: [{ type: "uint256" }],
  },
  {
    type: "function",
    name: "unlock",
    stateMutability: "nonpayable",
    inputs: [{ type: "uint256" }],
    outputs: [],
  },
  // v2-only: early unlock (pre-maturity exit with a principal penalty). Calling
  // these on the legacy v1 locker would revert, so the UI only invokes them on
  // active (v2) locks.
  {
    type: "function",
    name: "earlyUnlock",
    stateMutability: "nonpayable",
    inputs: [{ type: "uint256" }],
    outputs: [],
  },
  {
    type: "function",
    name: "earlyUnlockQuote",
    stateMutability: "view",
    inputs: [{ type: "uint256" }],
    outputs: [
      { type: "uint256", name: "penalty" },
      { type: "uint256", name: "returnedToOwner" },
    ],
  },
  {
    type: "function",
    name: "earlyUnlockPenaltyBps",
    stateMutability: "view",
    inputs: [],
    outputs: [{ type: "uint16" }],
  },
  {
    type: "function",
    name: "penaltyRewardShareBps",
    stateMutability: "view",
    inputs: [],
    outputs: [{ type: "uint16" }],
  },
] as const;

export const erc20Abi = [
  {
    type: "function",
    name: "balanceOf",
    stateMutability: "view",
    inputs: [{ type: "address" }],
    outputs: [{ type: "uint256" }],
  },
  {
    type: "function",
    name: "allowance",
    stateMutability: "view",
    inputs: [{ type: "address" }, { type: "address" }],
    outputs: [{ type: "uint256" }],
  },
  {
    type: "function",
    name: "decimals",
    stateMutability: "view",
    inputs: [],
    outputs: [{ type: "uint8" }],
  },
  {
    type: "function",
    name: "symbol",
    stateMutability: "view",
    inputs: [],
    outputs: [{ type: "string" }],
  },
  {
    type: "function",
    name: "approve",
    stateMutability: "nonpayable",
    inputs: [{ type: "address" }, { type: "uint256" }],
    outputs: [{ type: "bool" }],
  },
] as const;

export const stakingAbi = [
  // Global stats
  {
    type: "function",
    name: "totalPrincipal",
    stateMutability: "view",
    inputs: [],
    outputs: [{ type: "uint256" }],
  },
  {
    type: "function",
    name: "totalStaked",
    stateMutability: "view",
    inputs: [],
    outputs: [{ type: "uint256" }],
  },
  {
    type: "function",
    name: "rewardRate",
    stateMutability: "view",
    inputs: [],
    outputs: [{ type: "uint256" }],
  },
  {
    type: "function",
    name: "periodFinish",
    stateMutability: "view",
    inputs: [],
    outputs: [{ type: "uint256" }],
  },
  {
    type: "function",
    name: "stakerCount",
    stateMutability: "view",
    inputs: [],
    outputs: [{ type: "uint256" }],
  },
  {
    type: "function",
    name: "rewardPoolBalance",
    stateMutability: "view",
    inputs: [],
    outputs: [{ type: "uint256" }],
  },
  // Configurable parameters (owner-mutable)
  {
    type: "function",
    name: "stakeFee",
    stateMutability: "view",
    inputs: [],
    outputs: [{ type: "uint256" }],
  },
  {
    type: "function",
    name: "withdrawalFee",
    stateMutability: "view",
    inputs: [],
    outputs: [{ type: "uint256" }],
  },
  {
    type: "function",
    name: "teamFee",
    stateMutability: "view",
    inputs: [],
    outputs: [{ type: "uint256" }],
  },
  {
    type: "function",
    name: "cooldownPeriod",
    stateMutability: "view",
    inputs: [],
    outputs: [{ type: "uint256" }],
  },
  {
    type: "function",
    name: "maxStakePerWallet",
    stateMutability: "view",
    inputs: [],
    outputs: [{ type: "uint256" }],
  },
  // Per-user reads
  {
    type: "function",
    name: "balances",
    stateMutability: "view",
    inputs: [{ type: "address" }],
    outputs: [{ type: "uint256" }],
  },
  {
    type: "function",
    name: "cooldownBalances",
    stateMutability: "view",
    inputs: [{ type: "address" }],
    outputs: [{ type: "uint256" }],
  },
  {
    type: "function",
    name: "cooldownEndTime",
    stateMutability: "view",
    inputs: [{ type: "address" }],
    outputs: [{ type: "uint256" }],
  },
  {
    type: "function",
    name: "earned",
    stateMutability: "view",
    inputs: [{ type: "address" }],
    outputs: [{ type: "uint256" }],
  },
  // Writes
  {
    type: "function",
    name: "stake",
    stateMutability: "nonpayable",
    inputs: [{ type: "uint256" }],
    outputs: [],
  },
  {
    type: "function",
    name: "startCooldown",
    stateMutability: "nonpayable",
    inputs: [{ type: "uint256" }],
    outputs: [],
  },
  {
    type: "function",
    name: "withdraw",
    stateMutability: "nonpayable",
    inputs: [],
    outputs: [],
  },
  {
    type: "function",
    name: "getReward",
    stateMutability: "nonpayable",
    inputs: [],
    outputs: [],
  },
] as const;

// LosersRewardStreamer forwarder reads (live config the page surfaces).
export const streamerAbi = [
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

// Minimal Sablier Flow read surface for showing live stream status/rate.
export const sablierFlowAbi = [
  {
    type: "function",
    name: "withdrawableAmountOf",
    stateMutability: "view",
    inputs: [{ type: "uint256" }],
    outputs: [{ type: "uint128" }],
  },
  // Per-second streaming rate (18-decimal fixed point in Sablier Flow).
  {
    type: "function",
    name: "getRatePerSecond",
    stateMutability: "view",
    inputs: [{ type: "uint256" }],
    outputs: [{ type: "uint128" }],
  },
  {
    type: "function",
    name: "isPaused",
    stateMutability: "view",
    inputs: [{ type: "uint256" }],
    outputs: [{ type: "bool" }],
  },
] as const;
