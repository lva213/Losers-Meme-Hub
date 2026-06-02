import { ethers, network, run } from "hardhat";

/**
 * Deploys LosersVesting (the "Losers Vesting" service) and prints the address +
 * verification command.
 *
 * Required env:
 *   DEPLOYER_PRIVATE_KEY   - 0x-prefixed hex private key with gas on the target chain
 *   LOSERS_TOKEN_ADDRESS   - address of the $LOSERS ERC-20 (fee token)
 *
 * Optional env:
 *   VESTING_TEAM_WALLET    - team-fee receiver    (default: canonical team wallet)
 *   VESTING_REWARDS_WALLET - rewards-fee receiver (default: team wallet)
 *
 * Usage:
 *   pnpm --filter @workspace/contracts run deploy-vesting:testnet
 *   pnpm --filter @workspace/contracts run deploy-vesting:mainnet
 */
async function main() {
  const tokenAddress = process.env.LOSERS_TOKEN_ADDRESS?.trim();
  if (!tokenAddress || !/^0x[0-9a-fA-F]{40}$/.test(tokenAddress)) {
    throw new Error("Set LOSERS_TOKEN_ADDRESS to the deployed $LOSERS token address.");
  }

  const DEFAULT_TEAM = "0x137068Ef43370AcE59dB28acFdf1F6130Ef74396";
  const teamWallet = (process.env.VESTING_TEAM_WALLET?.trim() || DEFAULT_TEAM) as string;
  const rewardsWallet = (process.env.VESTING_REWARDS_WALLET?.trim() || teamWallet) as string;
  for (const [name, addr] of [["team", teamWallet], ["rewards", rewardsWallet]] as const) {
    if (!/^0x[0-9a-fA-F]{40}$/.test(addr)) throw new Error(`Invalid ${name} wallet: ${addr}`);
  }

  const [deployer] = await ethers.getSigners();
  if (!deployer) throw new Error("No signer — set DEPLOYER_PRIVATE_KEY for this network.");

  const balance = await ethers.provider.getBalance(deployer.address);
  console.log("=".repeat(60));
  console.log(`Network:        ${network.name}`);
  console.log(`Deployer:       ${deployer.address}`);
  console.log(`Balance:        ${ethers.formatEther(balance)} ${network.name.includes("monad") ? "MON" : "ETH"}`);
  console.log(`$LOSERS token:  ${tokenAddress}`);
  console.log(`Team wallet:    ${teamWallet}`);
  console.log(`Rewards wallet: ${rewardsWallet}`);
  console.log("=".repeat(60));

  if (balance === 0n) throw new Error("Deployer has 0 balance — fund the wallet first.");

  console.log("\nDeploying LosersVesting...");
  const Factory = await ethers.getContractFactory("LosersVesting");
  const vesting = await Factory.deploy(tokenAddress, teamWallet, rewardsWallet);
  const tx = vesting.deploymentTransaction();
  console.log(`  tx hash: ${tx?.hash}`);
  await vesting.waitForDeployment();
  const address = await vesting.getAddress();

  console.log("\n" + "=".repeat(60));
  console.log("LosersVesting deployed");
  console.log("=".repeat(60));
  console.log(`Address:        ${address}`);
  console.log(`Owner:          ${deployer.address}`);
  console.log("");
  console.log("Next steps:");
  console.log(`  1. Add to your frontend env:`);
  console.log(`       VITE_VESTING_ADDRESS=${address}`);
  console.log(`  2. Verify on the explorer:`);
  console.log(
    `       pnpm --filter @workspace/contracts exec hardhat verify --network ${network.name} ${address} ${tokenAddress} ${teamWallet} ${rewardsWallet}`
  );
  console.log("=".repeat(60));

  if (network.name !== "hardhat" && network.name !== "localhost") {
    console.log("\nAttempting auto-verify (may fail silently if the explorer isn't indexed yet)...");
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
