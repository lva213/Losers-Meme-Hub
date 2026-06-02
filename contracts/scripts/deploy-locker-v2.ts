import { ethers, network, run } from "hardhat";

/**
 * Deploys LosersTokenTimeLockV2 (the "Losers Locker v2") — same fee/tier model as
 * v1 plus an early-unlock path (default 20% principal penalty, split 50/50 between
 * the rewards wallet and the team wallet, forfeiting accrued reward). The live v1
 * locker is immutable, so v2 is a fresh deploy; existing v1 locks mature normally.
 *
 * Required env:
 *   DEPLOYER_PRIVATE_KEY   - 0x-prefixed hex private key with gas on the target chain
 *   LOSERS_TOKEN_ADDRESS   - address of the $LOSERS ERC-20 (fee + reward token)
 *
 * Optional env:
 *   LOCKER_TEAM_WALLET     - team-fee receiver   (default: canonical team wallet)
 *   LOCKER_REWARDS_WALLET  - rewards-fee receiver (default: team wallet)
 *
 * Usage:
 *   pnpm --filter @workspace/contracts run deploy-locker-v2:testnet
 *   pnpm --filter @workspace/contracts run deploy-locker-v2:mainnet
 *
 * After deploy, stand up a NEW locker streamer bound to this v2 address:
 *   LOCKER_ADDRESS=<v2> STREAM_ID=<id> \
 *     pnpm --filter @workspace/contracts run deploy-locker-streamer:mainnet
 * then transfer v2 ownership to that streamer and point its rewardsWallet at it.
 */
async function main() {
  const tokenAddress = process.env.LOSERS_TOKEN_ADDRESS?.trim();
  if (!tokenAddress || !/^0x[0-9a-fA-F]{40}$/.test(tokenAddress)) {
    throw new Error(
      "Set LOSERS_TOKEN_ADDRESS to the deployed $LOSERS token address.",
    );
  }

  const DEFAULT_TEAM = "0x137068Ef43370AcE59dB28acFdf1F6130Ef74396";
  const teamWallet = (process.env.LOCKER_TEAM_WALLET?.trim() ||
    DEFAULT_TEAM) as string;
  const rewardsWallet = (process.env.LOCKER_REWARDS_WALLET?.trim() ||
    teamWallet) as string;
  for (const [name, addr] of [
    ["team", teamWallet],
    ["rewards", rewardsWallet],
  ] as const) {
    if (!/^0x[0-9a-fA-F]{40}$/.test(addr))
      throw new Error(`Invalid ${name} wallet: ${addr}`);
  }

  const [deployer] = await ethers.getSigners();
  if (!deployer)
    throw new Error("No signer — set DEPLOYER_PRIVATE_KEY for this network.");

  const balance = await ethers.provider.getBalance(deployer.address);
  console.log("=".repeat(60));
  console.log(`Network:        ${network.name}`);
  console.log(`Deployer:       ${deployer.address}`);
  console.log(
    `Balance:        ${ethers.formatEther(balance)} ${network.name.includes("monad") ? "MON" : "ETH"}`,
  );
  console.log(`$LOSERS token:  ${tokenAddress}`);
  console.log(`Team wallet:    ${teamWallet}`);
  console.log(`Rewards wallet: ${rewardsWallet}`);
  console.log("=".repeat(60));

  if (balance === 0n)
    throw new Error("Deployer has 0 balance — fund the wallet first.");

  console.log("\nDeploying LosersTokenTimeLockV2...");
  const Factory = await ethers.getContractFactory("LosersTokenTimeLockV2");
  const locker = await Factory.deploy(tokenAddress, teamWallet, rewardsWallet);
  const tx = locker.deploymentTransaction();
  console.log(`  tx hash: ${tx?.hash}`);
  await locker.waitForDeployment();
  const address = await locker.getAddress();

  const penaltyBps = await locker.earlyUnlockPenaltyBps();
  const penaltyShareBps = await locker.penaltyRewardShareBps();

  console.log("\n" + "=".repeat(60));
  console.log("LosersTokenTimeLockV2 deployed");
  console.log("=".repeat(60));
  console.log(`Address:        ${address}`);
  console.log(`Owner:          ${deployer.address}`);
  console.log(
    `Early-unlock:   ${Number(penaltyBps) / 100}% penalty, ${Number(penaltyShareBps) / 100}% of it to rewards (rest to team)`,
  );
  console.log("");
  console.log("Next steps:");
  console.log(`  1. Add to your frontend env:`);
  console.log(`       VITE_LOCKER_ADDRESS=${address}`);
  console.log(`  2. Verify on the explorer:`);
  console.log(
    `       pnpm --filter @workspace/contracts exec hardhat verify --network ${network.name} ${address} ${tokenAddress} ${teamWallet} ${rewardsWallet}`,
  );
  console.log(`  3. Stand up a NEW locker streamer bound to this v2 address:`);
  console.log(
    `       LOCKER_ADDRESS=${address} STREAM_ID=<id> pnpm --filter @workspace/contracts run deploy-locker-streamer:${network.name === "monadMainnet" ? "mainnet" : "testnet"}`,
  );
  console.log(
    `  4. Transfer v2 ownership to the streamer, then point v2.rewardsWallet at it.`,
  );
  console.log("=".repeat(60));

  if (network.name !== "hardhat" && network.name !== "localhost") {
    console.log(
      "\nAttempting auto-verify (may fail silently if the explorer isn't indexed yet)...",
    );
    try {
      await run("verify:verify", {
        address,
        constructorArguments: [tokenAddress, teamWallet, rewardsWallet],
      });
      console.log("Verified.");
    } catch (e) {
      console.log("Auto-verify skipped:", (e as Error).message.split("\n")[0]);
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
