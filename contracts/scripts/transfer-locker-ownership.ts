import { ethers, network } from "hardhat";

/**
 * Transfers ownership of the live LosersTokenTimeLock ("Losers Locker") contract
 * to the LosersLockerStreamer forwarder (or, with TO override, back to a normal
 * wallet).
 *
 * This is the one sensitive, deliberate step: afterwards the locker is controlled
 * through the forwarder's execOnLocker, and the forwarder's
 * transferLockerOwnership is the escape hatch to undo it.
 *
 * Required env:
 *   DEPLOYER_PRIVATE_KEY  - current locker owner key
 *   LOCKER_ADDRESS        - LosersTokenTimeLock (defaults to mainnet locker)
 *   STREAMER_ADDRESS      - LosersLockerStreamer (the new owner)
 * Optional:
 *   TO                    - override new owner (e.g. to hand control elsewhere)
 *
 * Usage:
 *   STREAMER_ADDRESS=0x... pnpm --filter @workspace/contracts run transfer-locker-ownership:mainnet
 */
const DEFAULT_LOCKER_ADDRESS = "0x44B59e2010d5a8ba435Fac21996dDF014a554Fb7";

async function main() {
  const lockerAddress = resolveAddress(
    "LOCKER_ADDRESS",
    DEFAULT_LOCKER_ADDRESS,
  );
  const newOwner = process.env.TO?.trim()
    ? resolveAddress("TO")
    : resolveAddress("STREAMER_ADDRESS");

  const [signer] = await ethers.getSigners();
  if (!signer)
    throw new Error("No signer — set DEPLOYER_PRIVATE_KEY for this network.");

  const locker = await ethers.getContractAt(
    "LosersTokenTimeLock",
    lockerAddress,
    signer,
  );

  const currentOwner = await locker.owner();
  if (currentOwner.toLowerCase() !== signer.address.toLowerCase()) {
    throw new Error(
      `Signer ${signer.address} is NOT the locker owner (${currentOwner}). ` +
        `Switch DEPLOYER_PRIVATE_KEY to the owner key.`,
    );
  }

  console.log("=".repeat(64));
  console.log(`Network:        ${network.name}`);
  console.log(`Locker:         ${lockerAddress}`);
  console.log(`Current owner:  ${currentOwner}`);
  console.log(`New owner:      ${newOwner}`);
  console.log("=".repeat(64));
  console.log(
    "\n⚠️  This hands control of the live locker contract to the new owner.",
  );
  console.log(
    "    Make sure the streamer is deployed and its stream id is set first.\n",
  );

  const tx = await locker.transferOwnership(newOwner);
  console.log(`transferOwnership tx: ${tx.hash}`);
  await tx.wait();

  const confirmed = await locker.owner();
  console.log(`\nOwnership transferred. locker.owner() = ${confirmed}`);
  if (confirmed.toLowerCase() !== newOwner.toLowerCase()) {
    throw new Error(
      "Owner mismatch after transfer — investigate before relying on it.",
    );
  }
}

function resolveAddress(name: string, fallback?: string): string {
  const v = process.env[name]?.trim();
  const candidate = v && v.length > 0 ? v : fallback;
  if (!candidate || !/^0x[0-9a-fA-F]{40}$/.test(candidate)) {
    throw new Error(`Set ${name} to a valid address (got: ${v ?? "unset"}).`);
  }
  return candidate;
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
