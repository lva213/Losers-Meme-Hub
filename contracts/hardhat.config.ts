import { HardhatUserConfig } from "hardhat/config";
import "@nomicfoundation/hardhat-toolbox";

function accountsFrom(raw: string | undefined): string[] {
  const k = raw?.trim();
  if (!k || !/^(0x)?[0-9a-fA-F]{64}$/.test(k)) return [];
  return [k.startsWith("0x") ? k : `0x${k}`];
}

// Mainnet uses the production deployer/owner key. Testnet prefers a dedicated
// testnet key (TESTNET_DEPLOYER_PRIVATE_KEY) so the mainnet owner key is never
// needed for testnet rehearsals; falls back to DEPLOYER_PRIVATE_KEY if unset.
const mainnetAccounts = accountsFrom(process.env.DEPLOYER_PRIVATE_KEY);
const testnetAccounts = accountsFrom(
  process.env.TESTNET_DEPLOYER_PRIVATE_KEY ?? process.env.DEPLOYER_PRIVATE_KEY,
);

const config: HardhatUserConfig = {
  solidity: {
    version: "0.8.20",
    settings: {
      optimizer: { enabled: true, runs: 200 },
    },
  },
  paths: {
    sources: "./contracts",
    tests: "./test",
    cache: "./cache",
    artifacts: "./artifacts",
  },
  networks: {
    monadTestnet: {
      url: process.env.MONAD_TESTNET_RPC ?? "https://testnet-rpc.monad.xyz",
      chainId: 10143,
      accounts: testnetAccounts,
    },
    monadMainnet: {
      url: process.env.MONAD_MAINNET_RPC ?? "https://rpc.monad.xyz",
      chainId: 143,
      accounts: mainnetAccounts,
    },
  },
  etherscan: {
    apiKey: {
      monadTestnet: "no-api-key-needed",
      monadMainnet: "no-api-key-needed",
    },
    customChains: [
      {
        network: "monadTestnet",
        chainId: 10143,
        urls: {
          apiURL: "https://testnet.monadexplorer.com/api",
          browserURL: "https://testnet.monadexplorer.com",
        },
      },
      {
        network: "monadMainnet",
        chainId: 143,
        urls: {
          apiURL: "https://monadexplorer.com/api",
          browserURL: "https://monadexplorer.com",
        },
      },
    ],
  },
  sourcify: {
    enabled: true,
  },
};

export default config;
