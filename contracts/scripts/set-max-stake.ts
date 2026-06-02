import { ethers, network } from "hardhat";

/**
 * Sets the per-wallet stake cap on LosersStaking (onlyOwner).
 *
 * Usage:
 *   MAX_STAKE=1000000 pnpm --filter @workspace/contracts run set-max-stake:mainnet
 *
 * Optional env overrides (defaults baked in):
 *   STAKING_ADDRESS  - address of the deployed LosersStaking contract
 */
async function main() {
  const stakingAddress = resolveAddress(
    "STAKING_ADDRESS",
    DEFAULT_STAKING_ADDRESS,
  );
  const rawWei = process.env.MAX_STAKE_WEI?.trim();
  const raw = process.env.MAX_STAKE?.trim();
  let newCap: bigint;
  if (rawWei) {
    newCap = BigInt(rawWei);
  } else if (raw) {
    newCap = ethers.parseUnits(raw, 18);
  } else {
    throw new Error(
      "Set MAX_STAKE (human units, e.g. '1000000') or MAX_STAKE_WEI (raw wei, e.g. '1' to effectively disable).",
    );
  }
  if (newCap <= 0n) throw new Error("Cap must be > 0 (contract rejects zero).");

  const [signer] = await ethers.getSigners();
  if (!signer)
    throw new Error("No signer — set DEPLOYER_PRIVATE_KEY for this network.");

  const staking = await ethers.getContractAt(
    "LosersStaking",
    stakingAddress,
    signer,
  );

  const owner = await staking.owner();
  if (owner.toLowerCase() !== signer.address.toLowerCase()) {
    throw new Error(
      `Signer ${signer.address} is NOT the staking owner (${owner}).`,
    );
  }

  const currentCap = await staking.maxStakePerWallet();
  console.log("=".repeat(64));
  console.log(`Network:          ${network.name}`);
  console.log(`Signer (owner):   ${signer.address}`);
  console.log(`Staking contract: ${stakingAddress}`);
  console.log(`Current cap:      ${ethers.formatUnits(currentCap, 18)} LOSERS`);
  console.log(`New cap:          ${ethers.formatUnits(newCap, 18)} LOSERS`);
  console.log("=".repeat(64));

  if (currentCap === newCap) {
    console.log("Cap is already at the requested value — nothing to do.");
    return;
  }

  const tx = await staking.setMaxStakePerWallet(newCap);
  console.log(`  tx: ${tx.hash}`);
  const receipt = await tx.wait();
  console.log(
    `  mined in block ${receipt?.blockNumber}, gas used: ${receipt?.gasUsed?.toString()}`,
  );

  const after = await staking.maxStakePerWallet();
  console.log("=".repeat(64));
  console.log(`Cap is now:       ${ethers.formatUnits(after, 18)} LOSERS`);
  console.log("=".repeat(64));
}

const DEFAULT_STAKING_ADDRESS = "0x47b0Eaa85f13a985098260907dbe4688218d9d2B";

function resolveAddress(name: string, fallback: string): string {
  const v = process.env[name]?.trim();
  const candidate = v && v.length > 0 ? v : fallback;
  if (!/^0x[0-9a-fA-F]{40}$/.test(candidate)) {
    throw new Error(`Invalid address for ${name}: ${candidate}`);
  }
  return candidate;
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
