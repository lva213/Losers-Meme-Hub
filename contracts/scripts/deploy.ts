import { ethers, network, run } from "hardhat";

/**
 * Deploys LosersStaking and prints the address + verification command.
 *
 * Required env:
 *   DEPLOYER_PRIVATE_KEY   - 0x-prefixed hex private key with gas on the target chain
 *   LOSERS_TOKEN_ADDRESS   - address of the $LOSERS ERC-20 on the target chain
 *
 * Usage:
 *   pnpm --filter @workspace/contracts run deploy:testnet
 *   pnpm --filter @workspace/contracts run deploy:mainnet
 */
async function main() {
  const tokenAddress = process.env.LOSERS_TOKEN_ADDRESS?.trim();
  if (!tokenAddress || !/^0x[0-9a-fA-F]{40}$/.test(tokenAddress)) {
    throw new Error(
      "Set LOSERS_TOKEN_ADDRESS to the deployed $LOSERS token address.",
    );
  }

  const [deployer] = await ethers.getSigners();
  if (!deployer) {
    throw new Error("No signer — set DEPLOYER_PRIVATE_KEY for this network.");
  }

  const balance = await ethers.provider.getBalance(deployer.address);
  console.log("=".repeat(60));
  console.log(`Network:        ${network.name}`);
  console.log(`Deployer:       ${deployer.address}`);
  console.log(
    `Balance:        ${ethers.formatEther(balance)} ${network.name.includes("monad") ? "MON" : "ETH"}`,
  );
  console.log(`Token address:  ${tokenAddress}`);
  console.log("=".repeat(60));

  if (balance === 0n) {
    throw new Error("Deployer has 0 balance — fund the wallet first.");
  }

  console.log("\nDeploying LosersStaking...");
  const Factory = await ethers.getContractFactory("LosersStaking");
  const staking = await Factory.deploy(tokenAddress);
  const tx = staking.deploymentTransaction();
  console.log(`  tx hash: ${tx?.hash}`);
  await staking.waitForDeployment();
  const address = await staking.getAddress();

  console.log("\n" + "=".repeat(60));
  console.log("LosersStaking deployed");
  console.log("=".repeat(60));
  console.log(`Address:        ${address}`);
  console.log(`Owner:          ${deployer.address}`);
  console.log(`Staking token:  ${tokenAddress}`);
  console.log("");
  console.log("Next steps:");
  console.log(`  1. Add to your frontend env:`);
  console.log(`       VITE_STAKING_ADDRESS=${address}`);
  console.log(`  2. Verify on the explorer:`);
  console.log(
    `       pnpm --filter @workspace/contracts exec hardhat verify --network ${network.name} ${address} ${tokenAddress}`,
  );
  console.log(
    `  3. Fund the reward pool: approve(staking, amount) on the token,`,
  );
  console.log(
    `       then call notifyRewardAmount(amount) on the staking contract.`,
  );
  console.log("=".repeat(60));

  // Best-effort auto-verify; safe to ignore failures.
  if (network.name !== "hardhat" && network.name !== "localhost") {
    console.log(
      "\nAttempting auto-verify (this may fail silently if the explorer isn't indexed yet)...",
    );
    try {
      await run("verify:verify", {
        address,
        constructorArguments: [tokenAddress],
      });
      console.log("Verified.");
    } catch (e) {
      console.log("Auto-verify skipped:", (e as Error).message.split("\n")[0]);
      console.log(
        "Run the verify command above manually after the explorer indexes the contract.",
      );
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
