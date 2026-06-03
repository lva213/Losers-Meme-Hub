/**
 * Direct ethers deploy script for the full LosersTokenTimeLockV2 setup.
 * Bypasses hardhat (which fails in this environment due to undici v8 conflict).
 *
 * Steps (all in one shot):
 *   1. Deploy LosersTokenTimeLockV2
 *   2. Deploy LosersLockerStreamer (bound to v2 locker, streamId=0)
 *   3. Approve 30 M $LOSERS to SablierFlow
 *   4. SablierFlow.createAndDeposit → stream id
 *   5. Streamer.setStreamId(streamId)
 *   6. Locker.transferOwnership(streamer)
 *   7. Streamer.execOnLocker(setRewardsWallet(streamer))
 *
 * Run:
 *   cd contracts
 *   DEPLOYER_PRIVATE_KEY=0x... \
 *     node_modules/.bin/ts-node --skip-project scripts/deploy-v2-direct.ts
 */

import { ethers } from "ethers";
import * as fs from "fs";
import * as path from "path";

const RPC_URL = "https://rpc.monad.xyz";
const TOKEN_ADDRESS = "0x68f80416af610aa46d92b31f71B61671548a7777";
const TEAM_WALLET = "0x137068Ef43370AcE59dB28acFdf1F6130Ef74396";
const SABLIER_FLOW = "0x95004df5abe86a246664d8f5fb2683f24df768d1";

const DEPOSIT_AMOUNT = 30_000_000n * 10n ** 18n; // 30 M tokens
// 30 M tokens / 365 days in seconds — drips rewards over 1 year
const RATE_PER_SECOND = (30_000_000n * 10n ** 18n) / (365n * 86400n); // ~951_293_759_512_195 wei/s
const MIN_TOP_UP = 100n * 10n ** 18n; // 100 $LOSERS per poke minimum

function loadArtifact(contractPath: string) {
  const full = path.resolve(__dirname, "../artifacts/contracts", contractPath);
  const json = JSON.parse(fs.readFileSync(full, "utf8"));
  return { abi: json.abi as ethers.InterfaceAbi, bytecode: json.bytecode as string };
}

const ERC20_ABI = [
  "function approve(address spender, uint256 amount) external returns (bool)",
  "function allowance(address owner, address spender) external view returns (uint256)",
  "function balanceOf(address owner) external view returns (uint256)",
];

const SABLIER_FLOW_ABI = [
  "function createAndDeposit(address sender, address recipient, uint128 ratePerSecond, address token, bool transferable, uint128 amount) external payable returns (uint256 streamId)",
  "function nextStreamId() external view returns (uint256)",
];

async function main() {
  const pk = process.env.DEPLOYER_PRIVATE_KEY?.trim();
  if (!pk) throw new Error("Set DEPLOYER_PRIVATE_KEY");

  const provider = new ethers.JsonRpcProvider(RPC_URL);
  const wallet = new ethers.Wallet(pk, provider);

  const [balance, nonce, network] = await Promise.all([
    provider.getBalance(wallet.address),
    provider.getTransactionCount(wallet.address),
    provider.getNetwork(),
  ]);

  console.log("=".repeat(64));
  console.log(`Network:     Monad Mainnet (chainId ${network.chainId})`);
  console.log(`Deployer:    ${wallet.address}`);
  console.log(`Balance:     ${ethers.formatEther(balance)} MON`);
  console.log(`Nonce:       ${nonce}`);
  console.log(`Rate/sec:    ${RATE_PER_SECOND} wei ($LOSERS)`);
  console.log(`Deposit:     ${ethers.formatUnits(DEPOSIT_AMOUNT, 18)} $LOSERS`);
  console.log("=".repeat(64));

  if (balance === 0n) throw new Error("Deployer has 0 MON — fund the wallet.");

  // Check $LOSERS balance for deposit
  const token = new ethers.Contract(TOKEN_ADDRESS, ERC20_ABI, wallet);
  const losersBalance = await token.balanceOf(wallet.address);
  console.log(`\n$LOSERS balance: ${ethers.formatUnits(losersBalance, 18)}`);
  if (losersBalance < DEPOSIT_AMOUNT) {
    throw new Error(
      `Insufficient $LOSERS: need ${ethers.formatUnits(DEPOSIT_AMOUNT, 18)}, have ${ethers.formatUnits(losersBalance, 18)}`
    );
  }

  // ── Step 1: Deploy LosersTokenTimeLockV2 ──────────────────────────────────
  console.log("\n[1/7] Deploying LosersTokenTimeLockV2...");
  const v2Artifact = loadArtifact("LosersTokenTimeLockV2.sol/LosersTokenTimeLockV2.json");
  const V2Factory = new ethers.ContractFactory(v2Artifact.abi, v2Artifact.bytecode, wallet);
  // rewardsWallet starts as team wallet; will be updated to streamer in step 7
  const v2Locker = await V2Factory.deploy(TOKEN_ADDRESS, TEAM_WALLET, TEAM_WALLET);
  console.log(`  tx: ${v2Locker.deploymentTransaction()?.hash}`);
  await v2Locker.waitForDeployment();
  const V2_LOCKER = await v2Locker.getAddress();
  console.log(`  LosersTokenTimeLockV2: ${V2_LOCKER}`);

  // ── Step 2: Deploy LosersLockerStreamer ───────────────────────────────────
  console.log("\n[2/7] Deploying LosersLockerStreamer (streamId=0)...");
  const streamerArtifact = loadArtifact("LosersLockerStreamer.sol/LosersLockerStreamer.json");
  const StreamerFactory = new ethers.ContractFactory(
    streamerArtifact.abi, streamerArtifact.bytecode, wallet
  );
  const v2Streamer = await StreamerFactory.deploy(
    TOKEN_ADDRESS, // _token
    V2_LOCKER,     // _locker
    SABLIER_FLOW,  // _flow
    0n,            // _streamId (set in step 5)
    MIN_TOP_UP,    // _minTopUp
    wallet.address // _admin
  );
  console.log(`  tx: ${v2Streamer.deploymentTransaction()?.hash}`);
  await v2Streamer.waitForDeployment();
  const V2_STREAMER = await v2Streamer.getAddress();
  console.log(`  LosersLockerStreamer:   ${V2_STREAMER}`);

  // ── Step 3: Approve $LOSERS to SablierFlow ────────────────────────────────
  console.log("\n[3/7] Approving 30 M $LOSERS to SablierFlow...");
  const currentAllowance: bigint = await token.allowance(wallet.address, SABLIER_FLOW);
  if (currentAllowance < DEPOSIT_AMOUNT) {
    const approveTx = await token.approve(SABLIER_FLOW, DEPOSIT_AMOUNT);
    console.log(`  approve tx: ${approveTx.hash}`);
    await approveTx.wait();
    console.log("  Approved.");
  } else {
    console.log(`  Already approved (allowance: ${ethers.formatUnits(currentAllowance, 18)})`);
  }

  // ── Step 4: createAndDeposit on SablierFlow ───────────────────────────────
  console.log("\n[4/7] Creating Sablier Flow stream + depositing 30 M $LOSERS...");
  const flow = new ethers.Contract(SABLIER_FLOW, SABLIER_FLOW_ABI, wallet);
  const nextId: bigint = await flow.nextStreamId();
  console.log(`  Expected stream id: ${nextId}`);

  const createTx = await flow.createAndDeposit(
    wallet.address, // sender (can pause/void stream)
    V2_STREAMER,    // recipient
    RATE_PER_SECOND, // ratePerSecond (uint128)
    TOKEN_ADDRESS,  // token
    false,          // transferable
    DEPOSIT_AMOUNT  // amount (uint128)
  );
  console.log(`  createAndDeposit tx: ${createTx.hash}`);
  const createReceipt = await createTx.wait();
  console.log(`  Confirmed in block ${createReceipt?.blockNumber}`);

  // Confirm the stream id from the next counter
  const streamIdAfter: bigint = await flow.nextStreamId();
  const STREAM_ID = streamIdAfter - 1n;
  console.log(`  Stream id: ${STREAM_ID}`);

  // ── Step 5: setStreamId on v2 streamer ───────────────────────────────────
  console.log(`\n[5/7] setStreamId(${STREAM_ID}) on v2 streamer...`);
  const streamerContract = new ethers.Contract(V2_STREAMER, streamerArtifact.abi, wallet);
  const setIdTx = await streamerContract.setStreamId(STREAM_ID);
  console.log(`  tx: ${setIdTx.hash}`);
  await setIdTx.wait();
  console.log("  Done.");

  // ── Step 6: Transfer v2 locker ownership to v2 streamer ──────────────────
  console.log("\n[6/7] Transferring v2 locker ownership to v2 streamer...");
  const lockerContract = new ethers.Contract(V2_LOCKER, v2Artifact.abi, wallet);
  const transferTx = await lockerContract.transferOwnership(V2_STREAMER);
  console.log(`  tx: ${transferTx.hash}`);
  await transferTx.wait();
  const newOwner: string = await lockerContract.owner();
  console.log(`  locker.owner() = ${newOwner}`);

  // ── Step 7: Set locker rewardsWallet to v2 streamer ──────────────────────
  console.log("\n[7/7] Setting locker rewardsWallet to v2 streamer via execOnLocker...");
  const setRewardsData = lockerContract.interface.encodeFunctionData("setRewardsWallet", [V2_STREAMER]);
  const execTx = await streamerContract.execOnLocker(setRewardsData);
  console.log(`  tx: ${execTx.hash}`);
  await execTx.wait();
  const rewardsWallet: string = await lockerContract.rewardsWallet();
  console.log(`  locker.rewardsWallet() = ${rewardsWallet}`);

  // ── Summary ───────────────────────────────────────────────────────────────
  console.log("\n" + "=".repeat(64));
  console.log("ALL DONE — copy these into your env / frontend config:");
  console.log("=".repeat(64));
  console.log(`VITE_LOCKER_ADDRESS=${V2_LOCKER}`);
  console.log(`VITE_LOCKER_V1_ADDRESS=0x8A5d55D083d9eEe5B594Bbd2002c72994f8c37Ea`);
  console.log(`LOCKER_STREAMER_ADDRESS=${V2_STREAMER}  # keeper target`);
  console.log(`Stream id: ${STREAM_ID}  (FL4-143-${STREAM_ID})`);
  console.log("=".repeat(64));
}

main().catch((err) => {
  console.error("\nFATAL:", err.message ?? err);
  process.exit(1);
});
