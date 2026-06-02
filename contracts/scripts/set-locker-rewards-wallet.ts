import { ethers, network } from "hardhat";

/**
 * Re-points the live locker's `rewardsWallet` (the receiver of the fee's
 * "rewards" cut) via the LosersLockerStreamer's `execOnLocker` passthrough,
 * since the streamer now owns the locker.
 *
 * Default target is the streamer itself: the locker fee's reward share then
 * lands in the streamer and is swept into the locker reward reserve on the next
 * poke() (the streamer forwards its full balance, stream + fees alike). The
 * reward token is non-rescuable on the streamer, so routed fees can only ever
 * flow into the reserve — never be diverted.
 *
 * Required env:
 *   DEPLOYER_PRIVATE_KEY  - admin/owner key of the streamer
 *   STREAMER_ADDRESS      - deployed LosersLockerStreamer (owns the locker)
 * Optional env:
 *   REWARDS_WALLET        - target rewards wallet (default: STREAMER_ADDRESS)
 *
 * Usage:
 *   STREAMER_ADDRESS=0x... \
 *     pnpm --filter @workspace/contracts run set-locker-rewards-wallet:mainnet
 */
async function main() {
  const streamerAddress = resolveAddress("STREAMER_ADDRESS");
  const target = resolveAddress("REWARDS_WALLET", streamerAddress);

  const [signer] = await ethers.getSigners();
  if (!signer)
    throw new Error("No signer — set DEPLOYER_PRIVATE_KEY for this network.");

  const streamer = await ethers.getContractAt(
    "LosersLockerStreamer",
    streamerAddress,
    signer,
  );

  const admin = await streamer.owner();
  if (admin.toLowerCase() !== signer.address.toLowerCase()) {
    throw new Error(
      `Signer ${signer.address} is NOT the streamer admin (${admin}).`,
    );
  }

  const lockerAddress: string = await streamer.locker();
  const locker = await ethers.getContractAt(
    "LosersTokenTimeLock",
    lockerAddress,
    signer,
  );

  const lockerOwner = await locker.owner();
  if (lockerOwner.toLowerCase() !== streamerAddress.toLowerCase()) {
    throw new Error(
      `Streamer ${streamerAddress} is NOT the locker owner (${lockerOwner}). ` +
        `Run transfer-locker-ownership first.`,
    );
  }

  const current = await locker.rewardsWallet();
  console.log("=".repeat(64));
  console.log(`Network:        ${network.name}`);
  console.log(`Streamer:       ${streamerAddress}`);
  console.log(`Locker:         ${lockerAddress}`);
  console.log(`Admin:          ${signer.address}`);
  console.log(`rewardsWallet:  ${current}  →  ${target}`);
  console.log("=".repeat(64));

  if (current.toLowerCase() === target.toLowerCase()) {
    console.log("\nrewardsWallet already set to target — nothing to do.");
    return;
  }

  const data = locker.interface.encodeFunctionData("setRewardsWallet", [
    target,
  ]);
  const tx = await streamer.execOnLocker(data);
  console.log(`\nexecOnLocker(setRewardsWallet) tx: ${tx.hash}`);
  await tx.wait();

  const updated = await locker.rewardsWallet();
  console.log(`Done. locker.rewardsWallet() = ${updated}`);
}

function resolveAddress(name: string, fallback?: string): string {
  const v = process.env[name]?.trim() || fallback;
  if (!v || !/^0x[0-9a-fA-F]{40}$/.test(v)) {
    throw new Error(`Set ${name} to a valid address (got: ${v ?? "unset"}).`);
  }
  return v;
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
