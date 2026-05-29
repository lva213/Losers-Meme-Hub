import { createPublicClient, defineChain, http, parseAbiItem, getAddress } from "viem";

const RPC_URL = process.env["MONAD_RPC_URL"] ?? "https://rpc.monad.xyz";

// $LOSERS staking contract on Monad mainnet.
export const STAKING_ADDRESS = getAddress(
  process.env["STAKING_ADDRESS"] ?? "0x47b0Eaa85f13a985098260907dbe4688218d9d2B",
);

// Block the staking contract was deployed at — the indexer backfills from here.
export const DEPLOY_BLOCK = BigInt(process.env["STAKING_DEPLOY_BLOCK"] ?? "77502304");

export const TOKEN_DECIMALS = 18;

export const monadMainnet = defineChain({
  id: 143,
  name: "Monad",
  nativeCurrency: { name: "Monad", symbol: "MON", decimals: 18 },
  rpcUrls: { default: { http: [RPC_URL] } },
});

// Batch concurrent eth_calls into single HTTP requests and back off on 429s,
// matching the frontend's tuned transport to stay under public-RPC limits.
export const publicClient = createPublicClient({
  chain: monadMainnet,
  transport: http(RPC_URL, {
    batch: { batchSize: 100, wait: 16 },
    retryCount: 3,
    retryDelay: 400,
    timeout: 15_000,
  }),
});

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
