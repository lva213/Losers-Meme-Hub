import { ethers, network } from "hardhat";

/**
 * Points an already-deployed LosersLockerStreamer at its Sablier Flow stream.
 *
 * Required env:
 *   DEPLOYER_PRIVATE_KEY  - admin/owner key of the streamer
 *   STREAMER_ADDRESS      - deployed LosersLockerStreamer
 *   STREAM_ID             - Sablier stream id whose recipient is the streamer
 *
 * Usage:
 *   STREAMER_ADDRESS=0x... STREAM_ID=123 \
 *     pnpm --filter @workspace/contracts run set-locker-stream-id:mainnet
 */
async function main() {
  const streamerAddress = resolveAddress("STREAMER_ADDRESS");
  const streamIdRaw = process.env.STREAM_ID?.trim();
  if (!streamIdRaw) throw new Error("Set STREAM_ID to the Sablier stream id.");
  const streamId = BigInt(streamIdRaw);

  const [signer] = await ethers.getSigners();
  if (!signer)
    throw new Error("No signer — set DEPLOYER_PRIVATE_KEY for this network.");

  const streamer = await ethers.getContractAt(
    "LosersLockerStreamer",
    streamerAddress,
    signer,
  );

  const owner = await streamer.owner();
  if (owner.toLowerCase() !== signer.address.toLowerCase()) {
    throw new Error(
      `Signer ${signer.address} is NOT the streamer admin (${owner}).`,
    );
  }

  const current = await streamer.streamId();
  console.log("=".repeat(64));
  console.log(`Network:     ${network.name}`);
  console.log(`Streamer:    ${streamerAddress}`);
  console.log(`Admin:       ${signer.address}`);
  console.log(`Stream id:   ${current.toString()}  →  ${streamId.toString()}`);
  console.log("=".repeat(64));

  const tx = await streamer.setStreamId(streamId);
  console.log(`\nsetStreamId tx: ${tx.hash}`);
  await tx.wait();
  console.log(
    "Done. The forwarder now pulls from this stream on every poke().",
  );
}

function resolveAddress(name: string): string {
  const v = process.env[name]?.trim();
  if (!v || !/^0x[0-9a-fA-F]{40}$/.test(v)) {
    throw new Error(`Set ${name} to a valid address (got: ${v ?? "unset"}).`);
  }
  return v;
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
