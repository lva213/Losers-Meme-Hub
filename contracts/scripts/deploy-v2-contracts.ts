/**
 * Step 1 of 2 — deploys the contracts only (no $LOSERS needed).
 * Run this first, then fund the deployer with 30 M $LOSERS, then
 * run deploy-v2-stream.ts to create the Sablier stream + wire everything.
 *
 * Run:
 *   cd contracts
 *   DEPLOYER_PRIVATE_KEY=0x... \
 *     node_modules/.bin/ts-node --skip-project scripts/deploy-v2-contracts.ts
 */

import { ethers } from "ethers";
import * as fs from "fs";
import * as path from "path";

const RPC_URL = "https://rpc.monad.xyz";
const TOKEN_ADDRESS = "0x68f80416af610aa46d92b31f71B61671548a7777";
const TEAM_WALLET = "0x137068Ef43370AcE59dB28acFdf1F6130Ef74396";
const SABLIER_FLOW = "0x95004df5abe86a246664d8f5fb2683f24df768d1";
const MIN_TOP_UP = 100n * 10n ** 18n;

function loadArtifact(contractPath: string) {
  const full = path.resolve(process.cwd(), "artifacts/contracts", contractPath);
  const json = JSON.parse(fs.readFileSync(full, "utf8"));
  return {
    abi: json.abi as ethers.InterfaceAbi,
    bytecode: json.bytecode as string,
  };
}

async function main() {
  const pk = process.env.DEPLOYER_PRIVATE_KEY?.trim();
  if (!pk) throw new Error("Set DEPLOYER_PRIVATE_KEY");

  const provider = new ethers.JsonRpcProvider(RPC_URL);
  const wallet = new ethers.Wallet(pk, provider);

  const [balance, network] = await Promise.all([
    provider.getBalance(wallet.address),
    provider.getNetwork(),
  ]);

  console.log("=".repeat(64));
  console.log(`Network:     Monad Mainnet (chainId ${network.chainId})`);
  console.log(`Deployer:    ${wallet.address}`);
  console.log(`Balance:     ${ethers.formatEther(balance)} MON`);
  console.log("=".repeat(64));

  if (balance === 0n) throw new Error("Deployer has 0 MON — fund the wallet.");

  // ── Step 1: Deploy LosersTokenTimeLockV2 ──────────────────────────────────
  console.log("\n[1/2] Deploying LosersTokenTimeLockV2...");
  const v2Artifact = loadArtifact(
    "LosersTokenTimeLockV2.sol/LosersTokenTimeLockV2.json",
  );
  const V2Factory = new ethers.ContractFactory(
    v2Artifact.abi,
    v2Artifact.bytecode,
    wallet,
  );
  const v2Locker = await V2Factory.deploy(
    TOKEN_ADDRESS,
    TEAM_WALLET,
    TEAM_WALLET,
  );
  console.log(`  tx: ${v2Locker.deploymentTransaction()?.hash}`);
  await v2Locker.waitForDeployment();
  const V2_LOCKER = await v2Locker.getAddress();
  console.log(`  LosersTokenTimeLockV2: ${V2_LOCKER}`);

  const penaltyBps = await (
    v2Locker as unknown as { earlyUnlockPenaltyBps(): Promise<bigint> }
  ).earlyUnlockPenaltyBps();
  const shareBps = await (
    v2Locker as unknown as { penaltyRewardShareBps(): Promise<bigint> }
  ).penaltyRewardShareBps();
  console.log(
    `  Penalty: ${Number(penaltyBps) / 100}%  |  Reward share: ${Number(shareBps) / 100}%`,
  );

  // ── Step 2: Deploy LosersLockerStreamer ───────────────────────────────────
  console.log("\n[2/2] Deploying LosersLockerStreamer (streamId=0)...");
  const streamerArtifact = loadArtifact(
    "LosersLockerStreamer.sol/LosersLockerStreamer.json",
  );
  const StreamerFactory = new ethers.ContractFactory(
    streamerArtifact.abi,
    streamerArtifact.bytecode,
    wallet,
  );
  const v2Streamer = await StreamerFactory.deploy(
    TOKEN_ADDRESS,
    V2_LOCKER,
    SABLIER_FLOW,
    0n,
    MIN_TOP_UP,
    wallet.address,
  );
  console.log(`  tx: ${v2Streamer.deploymentTransaction()?.hash}`);
  await v2Streamer.waitForDeployment();
  const V2_STREAMER = await v2Streamer.getAddress();
  console.log(`  LosersLockerStreamer:   ${V2_STREAMER}`);

  console.log("\n" + "=".repeat(64));
  console.log("Contracts deployed. Next step:");
  console.log("=".repeat(64));
  console.log(`\n  Send 30,000,000 $LOSERS to the deployer wallet:`);
  console.log(`    ${wallet.address}`);
  console.log(`\n  Then run:`);
  console.log(`    V2_LOCKER=${V2_LOCKER} V2_STREAMER=${V2_STREAMER} \\`);
  console.log(`      DEPLOYER_PRIVATE_KEY=0x... \\`);
  console.log(
    `      node_modules/.bin/ts-node --skip-project scripts/deploy-v2-stream.ts`,
  );
  console.log("=".repeat(64));
}

main().catch((err) => {
  console.error("\nFATAL:", err.message ?? err);
  process.exit(1);
});
