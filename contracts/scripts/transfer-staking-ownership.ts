import { ethers, network } from "hardhat";

/**
 * Transfers ownership of the live LosersStaking contract to the
 * LosersRewardStreamer forwarder (or, with TO override, back to a normal wallet).
 *
 * This is the one sensitive, deliberate step: afterwards the staking contract is
 * controlled through the forwarder's execOnStaking, and the forwarder's
 * transferStakingOwnership is the escape hatch to undo it.
 *
 * Required env:
 *   DEPLOYER_PRIVATE_KEY  - current staking owner key
 *   STAKING_ADDRESS       - LosersStaking (defaults to mainnet staking)
 *   STREAMER_ADDRESS      - LosersRewardStreamer (the new owner)
 * Optional:
 *   TO                    - override new owner (e.g. to hand control elsewhere)
 *
 * Usage:
 *   STREAMER_ADDRESS=0x... pnpm --filter @workspace/contracts run transfer-staking-ownership:mainnet
 */
const DEFAULT_STAKING_ADDRESS = "0x47b0Eaa85f13a985098260907dbe4688218d9d2B";

async function main() {
  const stakingAddress = resolveAddress(
    "STAKING_ADDRESS",
    DEFAULT_STAKING_ADDRESS,
  );
  const newOwner = process.env.TO?.trim()
    ? resolveAddress("TO")
    : resolveAddress("STREAMER_ADDRESS");

  const [signer] = await ethers.getSigners();
  if (!signer)
    throw new Error("No signer — set DEPLOYER_PRIVATE_KEY for this network.");

  const staking = await ethers.getContractAt(
    "LosersStaking",
    stakingAddress,
    signer,
  );

  const currentOwner = await staking.owner();
  if (currentOwner.toLowerCase() !== signer.address.toLowerCase()) {
    throw new Error(
      `Signer ${signer.address} is NOT the staking owner (${currentOwner}). ` +
        `Switch DEPLOYER_PRIVATE_KEY to the owner key.`,
    );
  }

  console.log("=".repeat(64));
  console.log(`Network:        ${network.name}`);
  console.log(`Staking:        ${stakingAddress}`);
  console.log(`Current owner:  ${currentOwner}`);
  console.log(`New owner:      ${newOwner}`);
  console.log("=".repeat(64));
  console.log(
    "\n⚠️  This hands control of the live staking contract to the new owner.",
  );
  console.log(
    "    Make sure the streamer is deployed and its stream id is set first.\n",
  );

  const tx = await staking.transferOwnership(newOwner);
  console.log(`transferOwnership tx: ${tx.hash}`);
  await tx.wait();

  const confirmed = await staking.owner();
  console.log(`\nOwnership transferred. staking.owner() = ${confirmed}`);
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
