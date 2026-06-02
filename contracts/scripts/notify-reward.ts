import { ethers, network } from "hardhat";

/**
 * Funds the LosersStaking reward pool by approving + calling notifyRewardAmount.
 *
 * Required env:
 *   DEPLOYER_PRIVATE_KEY    - private key of the staking contract owner
 *   LOSERS_TOKEN_ADDRESS    - address of the $LOSERS ERC-20
 *   STAKING_ADDRESS         - address of the deployed LosersStaking contract
 *   REWARD_AMOUNT           - amount of $LOSERS to deposit, in human units (e.g. "1", "1000000")
 *
 * Usage:
 *   REWARD_AMOUNT=1 pnpm --filter @workspace/contracts run notify-reward:mainnet
 */
async function main() {
  const tokenAddress = resolveAddress(
    "LOSERS_TOKEN_ADDRESS",
    DEFAULT_TOKEN_ADDRESS,
  );
  const stakingAddress = resolveAddress(
    "STAKING_ADDRESS",
    DEFAULT_STAKING_ADDRESS,
  );
  const rewardRaw = process.env.REWARD_AMOUNT?.trim();
  if (!rewardRaw) {
    throw new Error(
      "Set REWARD_AMOUNT to the human-unit amount to deposit (e.g. '1' or '1000000').",
    );
  }
  const rewardAmount = ethers.parseUnits(rewardRaw, 18);
  if (rewardAmount <= 0n) throw new Error("REWARD_AMOUNT must be > 0");

  const [signer] = await ethers.getSigners();
  if (!signer)
    throw new Error("No signer — set DEPLOYER_PRIVATE_KEY for this network.");

  const token = await ethers.getContractAt("IERC20", tokenAddress, signer);
  const staking = await ethers.getContractAt(
    "LosersStaking",
    stakingAddress,
    signer,
  );

  // Sanity: verify the signer is the owner.
  const owner = await staking.owner();
  if (owner.toLowerCase() !== signer.address.toLowerCase()) {
    throw new Error(
      `Signer ${signer.address} is NOT the staking owner (${owner}). ` +
        `notifyRewardAmount is onlyOwner — switch DEPLOYER_PRIVATE_KEY to the owner key.`,
    );
  }

  const [
    gasBal,
    tokenBal,
    allowance,
    poolBefore,
    rate,
    periodFinish,
    duration,
  ] = await Promise.all([
    ethers.provider.getBalance(signer.address),
    token.balanceOf(signer.address),
    token.allowance(signer.address, stakingAddress),
    staking.rewardPoolBalance(),
    staking.rewardRate(),
    staking.periodFinish(),
    staking.rewardsDuration(),
  ]);

  console.log("=".repeat(64));
  console.log(`Network:           ${network.name}`);
  console.log(`Signer (owner):    ${signer.address}`);
  console.log(`Gas balance:       ${ethers.formatEther(gasBal)} MON`);
  console.log(`$LOSERS balance:   ${ethers.formatUnits(tokenBal, 18)} LOSERS`);
  console.log(`Staking contract:  ${stakingAddress}`);
  console.log(`Token:             ${tokenAddress}`);
  console.log(
    `Funding amount:    ${ethers.formatUnits(rewardAmount, 18)} LOSERS  (raw: ${rewardAmount.toString()})`,
  );
  console.log(
    `Current pool:      ${ethers.formatUnits(poolBefore, 18)} LOSERS`,
  );
  console.log(`Current rate:      ${rate.toString()} wei/sec`);
  console.log(
    `Current period:    finishes ${periodFinish === 0n ? "(none)" : new Date(Number(periodFinish) * 1000).toISOString()}`,
  );
  console.log(
    `Rewards duration:  ${duration.toString()} sec (${(Number(duration) / 86400).toFixed(2)} days)`,
  );
  console.log("=".repeat(64));

  if (gasBal === 0n)
    throw new Error(
      "Signer has 0 MON for gas — fund the deployer wallet first.",
    );
  if (tokenBal < rewardAmount) {
    throw new Error(
      `Signer holds ${ethers.formatUnits(tokenBal, 18)} $LOSERS but is trying to deposit ${ethers.formatUnits(rewardAmount, 18)}.`,
    );
  }

  // 1) Approve if needed.
  if (allowance < rewardAmount) {
    console.log(
      `\nApproving staking contract for ${ethers.formatUnits(rewardAmount, 18)} LOSERS...`,
    );
    const tx = await token.approve(stakingAddress, rewardAmount);
    console.log(`  approve tx: ${tx.hash}`);
    await tx.wait();
    console.log("  approved.");
  } else {
    console.log(
      `\nAllowance already sufficient (${ethers.formatUnits(allowance, 18)} LOSERS) — skipping approve.`,
    );
  }

  // 2) notifyRewardAmount.
  console.log(`\nCalling notifyRewardAmount(${rewardAmount.toString()})...`);
  const notifyTx = await staking.notifyRewardAmount(rewardAmount);
  console.log(`  notify tx: ${notifyTx.hash}`);
  const receipt = await notifyTx.wait();
  console.log(
    `  mined in block ${receipt?.blockNumber}, gas used: ${receipt?.gasUsed.toString()}`,
  );

  // 3) Print new state.
  const [poolAfter, newRate, newFinish] = await Promise.all([
    staking.rewardPoolBalance(),
    staking.rewardRate(),
    staking.periodFinish(),
  ]);

  console.log("\n" + "=".repeat(64));
  console.log("Reward pool funded.");
  console.log("=".repeat(64));
  console.log(
    `Pool balance:   ${ethers.formatUnits(poolBefore, 18)}  →  ${ethers.formatUnits(poolAfter, 18)} LOSERS`,
  );
  console.log(
    `Reward rate:    ${rate.toString()}  →  ${newRate.toString()} wei/sec`,
  );
  console.log(
    `                ${ethers.formatUnits(newRate * 86400n, 18)} LOSERS/day at this rate`,
  );
  console.log(
    `Period ends:    ${new Date(Number(newFinish) * 1000).toISOString()}`,
  );
  console.log("=".repeat(64));
}

// Defaults baked in so the weekly call is a one-liner:
//   REWARD_AMOUNT=3000000 pnpm run notify-reward:mainnet
// Override per-call by exporting the matching env var if either address changes.
const DEFAULT_TOKEN_ADDRESS = "0x68f80416af610aa46d92b31f71B61671548a7777";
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
