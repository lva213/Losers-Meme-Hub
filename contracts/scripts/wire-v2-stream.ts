/**
 * Wiring-only step — run AFTER the Sablier stream has been created via the
 * Sablier UI (because the scripted SablierFlow.create() reverts on Monad,
 * consuming all gas, for reasons we couldn't resolve — the UI path works).
 *
 * It performs ONLY the post-stream wiring:
 *   setStreamId(streamId) → transferOwnership(locker → streamer)
 *   → execOnLocker(setRewardsWallet = streamer)
 *
 * Run:
 *   cd contracts
 *   V2_LOCKER=0x... V2_STREAMER=0x... STREAM_ID=<id> \
 *   DEPLOYER_PRIVATE_KEY=0x... \
 *     node_modules/.bin/ts-node --skip-project scripts/wire-v2-stream.ts
 */

import { ethers } from "ethers";
import * as fs from "fs";
import * as path from "path";

const RPC_URL = "https://rpc.monad.xyz";
const SABLIER_FLOW = "0x95004df5abe86a246664d8f5fb2683f24df768d1";
const TOKEN_ADDRESS = "0x68f80416af610aa46d92b31f71B61671548a7777";

function loadArtifact(contractPath: string) {
  const full = path.resolve(process.cwd(), "artifacts/contracts", contractPath);
  const json = JSON.parse(fs.readFileSync(full, "utf8"));
  return { abi: json.abi as ethers.InterfaceAbi };
}

function requireEnv(name: string): string {
  const v = process.env[name]?.trim();
  if (!v || !/^0x[0-9a-fA-F]{40}$/.test(v))
    throw new Error(`Set ${name} to a valid address (got: ${v ?? "unset"})`);
  return v;
}

const SABLIER_FLOW_ABI = [
  "function getSender(uint256 streamId) external view returns (address)",
  "function getRecipient(uint256 streamId) external view returns (address)",
  "function getToken(uint256 streamId) external view returns (address)",
];

async function main() {
  const pk = process.env.DEPLOYER_PRIVATE_KEY?.trim();
  if (!pk) throw new Error("Set DEPLOYER_PRIVATE_KEY");

  const V2_LOCKER = requireEnv("V2_LOCKER");
  const V2_STREAMER = requireEnv("V2_STREAMER");

  const streamIdRaw = process.env.STREAM_ID?.trim();
  if (!streamIdRaw || !/^\d+$/.test(streamIdRaw))
    throw new Error(
      `Set STREAM_ID to the numeric Sablier stream id (got: ${streamIdRaw ?? "unset"})`,
    );
  const STREAM_ID = BigInt(streamIdRaw);

  const provider = new ethers.JsonRpcProvider(RPC_URL);
  const wallet = new ethers.Wallet(pk, provider);

  const v2Artifact = loadArtifact(
    "LosersTokenTimeLockV2.sol/LosersTokenTimeLockV2.json",
  );
  const streamerArtifact = loadArtifact(
    "LosersLockerStreamer.sol/LosersLockerStreamer.json",
  );

  const lockerContract = new ethers.Contract(V2_LOCKER, v2Artifact.abi, wallet);
  const streamerContract = new ethers.Contract(
    V2_STREAMER,
    streamerArtifact.abi,
    wallet,
  );
  const flow = new ethers.Contract(SABLIER_FLOW, SABLIER_FLOW_ABI, provider);

  console.log("=".repeat(64));
  console.log(`Deployer:     ${wallet.address}`);
  console.log(`V2 Locker:    ${V2_LOCKER}`);
  console.log(`V2 Streamer:  ${V2_STREAMER}`);
  console.log(`Stream id:    ${STREAM_ID}`);
  console.log("=".repeat(64));

  // ── Validate the stream the user created via the UI ──────────────────────
  console.log("\n[validate] Checking stream metadata on SablierFlow...");
  const [sSender, sRecipient, sToken] = await Promise.all([
    flow.getSender(STREAM_ID),
    flow.getRecipient(STREAM_ID),
    flow.getToken(STREAM_ID),
  ]);
  console.log(`  sender    = ${sSender}`);
  console.log(`  recipient = ${sRecipient}`);
  console.log(`  token     = ${sToken}`);

  const problems: string[] = [];
  if (sRecipient.toLowerCase() !== V2_STREAMER.toLowerCase())
    problems.push(
      `recipient is ${sRecipient}, expected V2_STREAMER ${V2_STREAMER}`,
    );
  if (sToken.toLowerCase() !== TOKEN_ADDRESS.toLowerCase())
    problems.push(`token is ${sToken}, expected $LOSERS ${TOKEN_ADDRESS}`);
  if (sSender.toLowerCase() !== wallet.address.toLowerCase())
    problems.push(`sender is ${sSender}, expected deployer ${wallet.address}`);
  if (problems.length) {
    throw new Error(
      "Stream does not match expected parameters:\n  - " +
        problems.join("\n  - ") +
        "\nDouble-check the stream id and the values used in the Sablier UI.",
    );
  }
  console.log("  OK — stream matches expected sender/recipient/token.");

  // ── Idempotency guard ────────────────────────────────────────────────────
  const currentStreamId: bigint = await streamerContract.streamId();
  const currentOwner: string = await lockerContract.owner();
  console.log(
    `\n[state] streamer.streamId()=${currentStreamId}  locker.owner()=${currentOwner}`,
  );

  // ── Wire ───────────────────────────────────────────────────────────────────
  console.log(`\n[wire] setStreamId → transferOwnership → setRewardsWallet...`);

  if (currentStreamId !== STREAM_ID) {
    const setIdTx = await streamerContract.setStreamId(STREAM_ID);
    console.log(`  setStreamId tx:       ${setIdTx.hash}`);
    await setIdTx.wait();
  } else {
    console.log(`  setStreamId: already ${STREAM_ID}, skipping.`);
  }

  if (currentOwner.toLowerCase() !== V2_STREAMER.toLowerCase()) {
    const transferTx = await lockerContract.transferOwnership(V2_STREAMER);
    console.log(`  transferOwnership tx: ${transferTx.hash}`);
    await transferTx.wait();
  } else {
    console.log(
      `  transferOwnership: locker already owned by streamer, skipping.`,
    );
  }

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
  console.log(`  LOCKER_STREAMER_ADDRESS=${V2_STREAMER}`);
  console.log(`  VITE_LOCKER_SABLIER_STREAM_ID=${STREAM_ID}`);
  console.log("=".repeat(64));
}

main().catch((err) => {
  console.error("\nFATAL:", err.message ?? err);
  process.exit(1);
});
