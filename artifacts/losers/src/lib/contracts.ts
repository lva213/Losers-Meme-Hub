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

export const erc20Abi = [
  { type: "function", name: "balanceOf", stateMutability: "view", inputs: [{ type: "address" }], outputs: [{ type: "uint256" }] },
  { type: "function", name: "allowance", stateMutability: "view", inputs: [{ type: "address" }, { type: "address" }], outputs: [{ type: "uint256" }] },
  { type: "function", name: "decimals", stateMutability: "view", inputs: [], outputs: [{ type: "uint8" }] },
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
