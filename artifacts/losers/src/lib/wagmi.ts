import { getDefaultConfig } from "@rainbow-me/rainbowkit";
import { defineChain, http } from "viem";

export const monadTestnet = defineChain({
  id: 10143,
  name: "Monad Testnet",
  nativeCurrency: { name: "Monad", symbol: "MON", decimals: 18 },
  rpcUrls: {
    default: { http: ["https://testnet-rpc.monad.xyz"] },
  },
  blockExplorers: {
    default: {
      name: "MonadExplorer",
      url: "https://testnet.monadexplorer.com",
    },
  },
  testnet: true,
});

export const monadMainnet = defineChain({
  id: 143,
  name: "Monad",
  nativeCurrency: { name: "Monad", symbol: "MON", decimals: 18 },
  rpcUrls: {
    default: { http: ["https://rpc.monad.xyz"] },
  },
  blockExplorers: {
    default: { name: "MonadExplorer", url: "https://monadexplorer.com" },
  },
});

const projectId =
  (import.meta.env.VITE_WALLETCONNECT_PROJECT_ID as string | undefined) ||
  "0000000000000000000000000000000000000000000000000000000000000000";

// Tuned transport per chain: batch multiple eth_calls into one HTTP request
// (combined with viem's multicall it keeps us well under the public-RPC
// rate limits) and back off + retry on 429s.
const tunedTransport = (url: string) =>
  http(url, {
    batch: { batchSize: 100, wait: 16 },
    retryCount: 3,
    retryDelay: 400,
    timeout: 15_000,
  });

export const wagmiConfig = getDefaultConfig({
  appName: "$LOSERS",
  projectId,
  // Mainnet first so disconnected read hooks default to it (all contracts live
  // on mainnet; defaulting to testnet made reads hit an empty address).
  chains: [monadMainnet, monadTestnet],
  transports: {
    [monadMainnet.id]: tunedTransport(monadMainnet.rpcUrls.default.http[0]!),
    [monadTestnet.id]: tunedTransport(monadTestnet.rpcUrls.default.http[0]!),
  },
  ssr: false,
});
