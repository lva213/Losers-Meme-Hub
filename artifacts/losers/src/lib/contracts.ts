// $LOSERS token address on Monad mainnet.
export const TOKEN_ADDRESS = "0x68f80416af610aa46d92b31f71B61671548a7777" as const;

// Staking contract address — set VITE_STAKING_ADDRESS once deployed on Monad.
// When unset, the UI falls back to mock numbers and prints "preview" labels.
const RAW_STAKING_ADDR = (import.meta.env.VITE_STAKING_ADDRESS as string | undefined)?.trim();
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
// Losers Locker (LosersTokenTimeLock)
// ---------------------------------------------------------------------------

// Locker contract address — set VITE_LOCKER_ADDRESS once deployed on Monad.
// When unset, the Locker page shows a "launching soon" preview instead of live data.
const RAW_LOCKER_ADDR = (import.meta.env.VITE_LOCKER_ADDRESS as string | undefined)?.trim();
export const LOCKER_ADDRESS =
  RAW_LOCKER_ADDR && /^0x[0-9a-fA-F]{40}$/.test(RAW_LOCKER_ADDR)
    ? (RAW_LOCKER_ADDR as `0x${string}`)
    : undefined;

// Fee charged on the USD value of locked tokens, paid in $LOSERS (basis points).
export const LOCK_FEE_BPS = 600; // 6%
// Split of that fee: half to rewards, half to the team (i.e. 3% + 3% of value).
export const LOCK_FEE_REWARDS_BPS = 300; // 3% of value
export const LOCK_FEE_TEAM_BPS = 300; // 3% of value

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
  { type: "function", name: "locksCount", stateMutability: "view", inputs: [], outputs: [{ type: "uint256" }] },
  { type: "function", name: "activeLocks", stateMutability: "view", inputs: [], outputs: [{ type: "uint256" }] },
  { type: "function", name: "totalFeesCollected", stateMutability: "view", inputs: [], outputs: [{ type: "uint256" }] },
  { type: "function", name: "totalRewardsPaid", stateMutability: "view", inputs: [], outputs: [{ type: "uint256" }] },
  { type: "function", name: "rewardReserve", stateMutability: "view", inputs: [], outputs: [{ type: "uint256" }] },
  { type: "function", name: "teamWallet", stateMutability: "view", inputs: [], outputs: [{ type: "address" }] },
  { type: "function", name: "rewardsWallet", stateMutability: "view", inputs: [], outputs: [{ type: "address" }] },
  // Tier read: returns (enabled, rewardBps)
  {
    type: "function",
    name: "tiers",
    stateMutability: "view",
    inputs: [{ type: "uint32" }],
    outputs: [{ type: "bool", name: "enabled" }, { type: "uint16", name: "rewardBps" }],
  },
  // Lock reads
  { type: "function", name: "userLockIds", stateMutability: "view", inputs: [{ type: "address" }], outputs: [{ type: "uint256[]" }] },
  { type: "function", name: "isUnlockable", stateMutability: "view", inputs: [{ type: "uint256" }], outputs: [{ type: "bool" }] },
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
  { type: "function", name: "createLock", stateMutability: "nonpayable", inputs: [{ type: "address" }, { type: "uint256" }, { type: "uint32" }, { type: "uint256" }], outputs: [{ type: "uint256" }] },
  { type: "function", name: "unlock", stateMutability: "nonpayable", inputs: [{ type: "uint256" }], outputs: [] },
] as const;

export const erc20Abi = [
  { type: "function", name: "balanceOf", stateMutability: "view", inputs: [{ type: "address" }], outputs: [{ type: "uint256" }] },
  { type: "function", name: "allowance", stateMutability: "view", inputs: [{ type: "address" }, { type: "address" }], outputs: [{ type: "uint256" }] },
  { type: "function", name: "decimals", stateMutability: "view", inputs: [], outputs: [{ type: "uint8" }] },
  { type: "function", name: "symbol", stateMutability: "view", inputs: [], outputs: [{ type: "string" }] },
  { type: "function", name: "approve", stateMutability: "nonpayable", inputs: [{ type: "address" }, { type: "uint256" }], outputs: [{ type: "bool" }] },
] as const;

export const stakingAbi = [
  // Global stats
  { type: "function", name: "totalPrincipal", stateMutability: "view", inputs: [], outputs: [{ type: "uint256" }] },
  { type: "function", name: "totalStaked", stateMutability: "view", inputs: [], outputs: [{ type: "uint256" }] },
  { type: "function", name: "rewardRate", stateMutability: "view", inputs: [], outputs: [{ type: "uint256" }] },
  { type: "function", name: "periodFinish", stateMutability: "view", inputs: [], outputs: [{ type: "uint256" }] },
  { type: "function", name: "stakerCount", stateMutability: "view", inputs: [], outputs: [{ type: "uint256" }] },
  { type: "function", name: "rewardPoolBalance", stateMutability: "view", inputs: [], outputs: [{ type: "uint256" }] },
  // Configurable parameters (owner-mutable)
  { type: "function", name: "stakeFee", stateMutability: "view", inputs: [], outputs: [{ type: "uint256" }] },
  { type: "function", name: "withdrawalFee", stateMutability: "view", inputs: [], outputs: [{ type: "uint256" }] },
  { type: "function", name: "teamFee", stateMutability: "view", inputs: [], outputs: [{ type: "uint256" }] },
  { type: "function", name: "cooldownPeriod", stateMutability: "view", inputs: [], outputs: [{ type: "uint256" }] },
  { type: "function", name: "maxStakePerWallet", stateMutability: "view", inputs: [], outputs: [{ type: "uint256" }] },
  // Per-user reads
  { type: "function", name: "balances", stateMutability: "view", inputs: [{ type: "address" }], outputs: [{ type: "uint256" }] },
  { type: "function", name: "cooldownBalances", stateMutability: "view", inputs: [{ type: "address" }], outputs: [{ type: "uint256" }] },
  { type: "function", name: "cooldownEndTime", stateMutability: "view", inputs: [{ type: "address" }], outputs: [{ type: "uint256" }] },
  { type: "function", name: "earned", stateMutability: "view", inputs: [{ type: "address" }], outputs: [{ type: "uint256" }] },
  // Writes
  { type: "function", name: "stake", stateMutability: "nonpayable", inputs: [{ type: "uint256" }], outputs: [] },
  { type: "function", name: "startCooldown", stateMutability: "nonpayable", inputs: [{ type: "uint256" }], outputs: [] },
  { type: "function", name: "withdraw", stateMutability: "nonpayable", inputs: [], outputs: [] },
  { type: "function", name: "getReward", stateMutability: "nonpayable", inputs: [], outputs: [] },
] as const;
