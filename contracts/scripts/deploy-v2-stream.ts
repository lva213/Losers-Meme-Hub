/**
 * Step 2 of 2 — creates the Sablier stream + wires everything.
 * Run AFTER deploy-v2-contracts.ts AND after funding the deployer
 * with 30 M $LOSERS.
 *
 * Run:
 *   cd contracts
 *   V2_LOCKER=0x... V2_STREAMER=0x... \
 *   DEPLOYER_PRIVATE_KEY=0x... \
 *     node_modules/.bin/ts-node --skip-project scripts/deploy-v2-stream.ts
 */

import { ethers } from "ethers";
import * as fs from "fs";
import * as path from "path";

const RPC_URL = "https://rpc.monad.xyz";
const TOKEN_ADDRESS = "0x68f80416af610aa46d92b31f71B61671548a7777";
const SABLIER_FLOW = "0x95004df5abe86a246664d8f5fb2683f24df768d1";

const DEPOSIT_AMOUNT = 30_000_000n * 10n ** 18n;
const RATE_PER_SECOND = (30_000_000n * 10n ** 18n) / (365n * 86400n);

function loadArtifact(contractPath: string) {
  const full = path.resolve(process.cwd(), "artifacts/contracts", contractPath);
  const json = JSON.parse(fs.readFileSync(full, "utf8"));
  return {
    abi: json.abi as ethers.InterfaceAbi,
    bytecode: json.bytecode as string,
  };
}

const ERC20_ABI = [
  "function approve(address spender, uint256 amount) external returns (bool)",
  "function allowance(address owner, address spender) external view returns (uint256)",
  "function balanceOf(address owner) external view returns (uint256)",
];

const SABLIER_FLOW_ABI = [
  "function create(address sender, address recipient, uint128 ratePerSecond, address token, bool transferable) external payable returns (uint256 streamId)",
  "function deposit(uint256 streamId, uint128 amount, address sender, address recipient) external payable",
  "function nextStreamId() external view returns (uint256)",
];

function requireEnv(name: string): string {
  const v = process.env[name]?.trim();
  if (!v || !/^0x[0-9a-fA-F]{40}$/.test(v))
    throw new Error(`Set ${name} to a valid address (got: ${v ?? "unset"})`);
  return v;
}

async function main() {
  const pk = process.env.DEPLOYER_PRIVATE_KEY?.trim();
  if (!pk) throw new Error("Set DEPLOYER_PRIVATE_KEY");

  const V2_LOCKER = requireEnv("V2_LOCKER");
  const V2_STREAMER = requireEnv("V2_STREAMER");

  const provider = new ethers.JsonRpcProvider(RPC_URL);
  const wallet = new ethers.Wallet(pk, provider);

  const v2Artifact = loadArtifact(
    "LosersTokenTimeLockV2.sol/LosersTokenTimeLockV2.json",
  );
  const streamerArtifact = loadArtifact(
    "LosersLockerStreamer.sol/LosersLockerStreamer.json",
  );

  const token = new ethers.Contract(TOKEN_ADDRESS, ERC20_ABI, wallet);
  const flow = new ethers.Contract(SABLIER_FLOW, SABLIER_FLOW_ABI, wallet);
  const lockerContract = new ethers.Contract(V2_LOCKER, v2Artifact.abi, wallet);
  const streamerContract = new ethers.Contract(
    V2_STREAMER,
    streamerArtifact.abi,
    wallet,
  );

  const [balance, losersBalance] = await Promise.all([
    provider.getBalance(wallet.address),
    token.balanceOf(wallet.address),
  ]);

  console.log("=".repeat(64));
  console.log(`Deployer:        ${wallet.address}`);
  console.log(`MON balance:     ${ethers.formatEther(balance)}`);
  console.log(`$LOSERS balance: ${ethers.formatUnits(losersBalance, 18)}`);
  console.log(`V2 Locker:       ${V2_LOCKER}`);
  console.log(`V2 Streamer:     ${V2_STREAMER}`);
  console.log(
    `Deposit:         ${ethers.formatUnits(DEPOSIT_AMOUNT, 18)} $LOSERS`,
  );
  console.log(`Rate/sec:        ${RATE_PER_SECOND} wei`);
  console.log("=".repeat(64));

  if (losersBalance < DEPOSIT_AMOUNT) {
    throw new Error(
      `Need 30 M $LOSERS in deployer wallet, have ${ethers.formatUnits(losersBalance, 18)}`,
    );
  }

  // ── Step 3: Approve $LOSERS ───────────────────────────────────────────────
  console.log("\n[3/5] Approving 30 M $LOSERS to SablierFlow...");
  const allowance: bigint = await token.allowance(wallet.address, SABLIER_FLOW);
  if (allowance < DEPOSIT_AMOUNT) {
    const tx = await token.approve(SABLIER_FLOW, DEPOSIT_AMOUNT);
    console.log(`  tx: ${tx.hash}`);
    await tx.wait();
    console.log("  Approved.");
  } else {
    console.log(
      `  Already approved (${ethers.formatUnits(allowance, 18)} $LOSERS).`,
    );
  }

  // ── Step 4a: create stream (no deposit yet) ──────────────────────────────
  console.log("\n[4/5] Creating Sablier stream + depositing 30 M $LOSERS...");
  const nextId: bigint = await flow.nextStreamId();
  console.log(`  Expected stream id: ${nextId}`);

  const createTx = await flow.create(
    wallet.address, // sender
    V2_STREAMER, // recipient
    RATE_PER_SECOND, // ratePerSecond (uint128)
    TOKEN_ADDRESS, // token
    false, // transferable
  );
  console.log(`  create tx: ${createTx.hash}`);
  const createReceipt = await createTx.wait();
  console.log(`  Confirmed in block ${createReceipt?.blockNumber}`);

  const afterId: bigint = await flow.nextStreamId();
  const STREAM_ID = afterId - 1n;
  console.log(`  Stream id: ${STREAM_ID}`);

  // ── Step 4b: deposit 30 M into the stream ────────────────────────────────
  console.log(`  Depositing 30 M $LOSERS into stream ${STREAM_ID}...`);
  const depositTx = await flow.deposit(
    STREAM_ID, // streamId
    DEPOSIT_AMOUNT, // amount (uint128)
    wallet.address, // sender
    V2_STREAMER, // recipient
  );
  console.log(`  deposit tx: ${depositTx.hash}`);
  const depositReceipt = await depositTx.wait();
  console.log(`  Confirmed in block ${depositReceipt?.blockNumber}`);

  // ── Step 5: setStreamId ───────────────────────────────────────────────────
  console.log(
    `\n[5/5] Wiring: setStreamId → transferOwnership → setRewardsWallet...`,
  );

  const setIdTx = await streamerContract.setStreamId(STREAM_ID);
  console.log(`  setStreamId tx:       ${setIdTx.hash}`);
  await setIdTx.wait();

  const transferTx = await lockerContract.transferOwnership(V2_STREAMER);
  console.log(`  transferOwnership tx: ${transferTx.hash}`);
  await transferTx.wait();

  const setRewardsData = lockerContract.interface.encodeFunctionData(
    "setRewardsWallet",
    [V2_STREAMER],
  );
  const execTx = await streamerContract.execOnLocker(setRewardsData);
  console.log(`  setRewardsWallet tx:  ${execTx.hash}`);
  await execTx.wait();

  // ── Verify ────────────────────────────────────────────────────────────────
  const [owner, rewardsWallet, streamId] = await Promise.all([
    lockerContract.owner(),
    lockerContract.rewardsWallet(),
    streamerContract.streamId(),
  ]);

  console.log("\n" + "=".repeat(64));
  console.log("ALL DONE — verification:");
  console.log(`  locker.owner()         = ${owner}`);
  console.log(`  locker.rewardsWallet() = ${rewardsWallet}`);
  console.log(`  streamer.streamId()    = ${streamId}`);
  console.log("=".repeat(64));
  console.log("\nUpdate these env vars:");
  console.log(`  VITE_LOCKER_ADDRESS=${V2_LOCKER}`);
  console.log(
    `  VITE_LOCKER_V1_ADDRESS=0x8A5d55D083d9eEe5B594Bbd2002c72994f8c37Ea`,
  );
  console.log(`  LOCKER_STREAMER_ADDRESS=${V2_STREAMER}`);
  console.log(`  VITE_LOCKER_SABLIER_STREAM_ID=${STREAM_ID}`);
  console.log(`  FL4-143-${STREAM_ID}  ← Sablier stream URL suffix`);
  console.log("=".repeat(64));
}

main().catch((err) => {
  console.error("\nFATAL:", err.message ?? err);
  process.exit(1);
});
