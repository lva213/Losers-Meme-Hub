import { ethers, network, run } from "hardhat";

/**
 * Deploys LosersRewardStreamer — the trustless, permissionless top-up forwarder
 * that pulls from a public Sablier Flow stream into the LosersStaking reward pool.
 *
 * Required env:
 *   DEPLOYER_PRIVATE_KEY   - 0x-prefixed key with gas on the target chain
 *   LOSERS_TOKEN_ADDRESS   - $LOSERS ERC-20 (defaults to mainnet token)
 *   STAKING_ADDRESS        - deployed LosersStaking (defaults to mainnet staking)
 *   SABLIER_FLOW_ADDRESS   - Sablier Flow contract (defaults to Monad mainnet Flow)
 *   STREAM_ID              - Sablier stream id (recipient = this contract). "0" if
 *                            the stream is created after deploy — set it later with
 *                            set-stream-id.
 *   MIN_TOPUP              - dust threshold in human units (default "100")
 *   STREAMER_ADMIN         - admin/owner of the forwarder (defaults to deployer)
 *
 * Usage:
 *   STREAM_ID=0 pnpm --filter @workspace/contracts run deploy-streamer:mainnet
 */
const DEFAULT_TOKEN_ADDRESS   = "0x68f80416af610aa46d92b31f71B61671548a7777";
const DEFAULT_STAKING_ADDRESS = "0x47b0Eaa85f13a985098260907dbe4688218d9d2B";
// Sablier Flow v3.0 on Monad mainnet (release flow-v3.0).
const DEFAULT_FLOW_ADDRESS    = "0x95004df5abe86a246664d8f5fb2683f24df768d1";

async function main() {
  const tokenAddress   = resolveAddress("LOSERS_TOKEN_ADDRESS", DEFAULT_TOKEN_ADDRESS);
  const stakingAddress = resolveAddress("STAKING_ADDRESS",      DEFAULT_STAKING_ADDRESS);
  const flowAddress    = resolveAddress("SABLIER_FLOW_ADDRESS", DEFAULT_FLOW_ADDRESS);

  const streamIdRaw = process.env.STREAM_ID?.trim();
  if (streamIdRaw === undefined) {
    throw new Error('Set STREAM_ID to the Sablier stream id (use "0" if the stream is not created yet).');
  }
  const streamId = BigInt(streamIdRaw);

  const minTopUp = ethers.parseUnits(process.env.MIN_TOPUP?.trim() || "100", 18);

  const [deployer] = await ethers.getSigners();
  if (!deployer) throw new Error("No signer — set DEPLOYER_PRIVATE_KEY for this network.");

  const admin = resolveAddress("STREAMER_ADMIN", deployer.address);
  const balance = await ethers.provider.getBalance(deployer.address);

  console.log("=".repeat(64));
  console.log(`Network:        ${network.name}`);
  console.log(`Deployer:       ${deployer.address}`);
  console.log(`Balance:        ${ethers.formatEther(balance)} ${network.name.includes("monad") ? "MON" : "ETH"}`);
  console.log(`Token:          ${tokenAddress}`);
  console.log(`Staking:        ${stakingAddress}`);
  console.log(`Sablier Flow:   ${flowAddress}`);
  console.log(`Stream id:      ${streamId.toString()}${streamId === 0n ? "  (unset — set later)" : ""}`);
  console.log(`Min top-up:     ${ethers.formatUnits(minTopUp, 18)} LOSERS`);
  console.log(`Admin/owner:    ${admin}`);
  console.log("=".repeat(64));

  if (balance === 0n) throw new Error("Deployer has 0 balance — fund the wallet first.");

  console.log("\nDeploying LosersRewardStreamer...");
  const Factory = await ethers.getContractFactory("LosersRewardStreamer");
  const streamer = await Factory.deploy(
    tokenAddress, stakingAddress, flowAddress, streamId, minTopUp, admin,
  );
  console.log(`  tx hash: ${streamer.deploymentTransaction()?.hash}`);
  await streamer.waitForDeployment();
  const address = await streamer.getAddress();

  console.log("\n" + "=".repeat(64));
  console.log("LosersRewardStreamer deployed");
  console.log("=".repeat(64));
  console.log(`Address:        ${address}`);
  console.log("");
  console.log("Next steps (all gated — run them deliberately):");
  console.log(`  1. Create a Sablier Flow stream on Monad:`);
  console.log(`       sender    = your team wallet`);
  console.log(`       recipient = ${address}   (this contract)`);
  console.log(`       token     = ${tokenAddress}`);
  console.log(`       choose a per-second rate (your reward budget / duration)`);
  console.log(`     Then set the id here:`);
  console.log(`       STREAM_ID=<id> STREAMER_ADDRESS=${address} pnpm --filter @workspace/contracts run set-stream-id:${network.name === "monadMainnet" ? "mainnet" : "testnet"}`);
  console.log(`  2. Hand staking ownership to this forwarder:`);
  console.log(`       STREAMER_ADDRESS=${address} pnpm --filter @workspace/contracts run transfer-staking-ownership:${network.name === "monadMainnet" ? "mainnet" : "testnet"}`);
  console.log(`  3. Add to the frontend env:`);
  console.log(`       VITE_STREAMER_ADDRESS=${address}`);
  console.log(`       VITE_SABLIER_STREAM_ID=<id>`);
  console.log(`  4. Run the keeper (api-server) with STREAMER_ADDRESS + STREAMER_KEEPER_PRIVATE_KEY set.`);
  console.log("=".repeat(64));

  if (network.name !== "hardhat" && network.name !== "localhost") {
    console.log("\nAttempting auto-verify...");
    try {
      await run("verify:verify", {
        address,
        constructorArguments: [tokenAddress, stakingAddress, flowAddress, streamId, minTopUp, admin],
      });
      console.log("Verified.");
    } catch (e) {
      console.log("Auto-verify skipped:", (e as Error).message.split("\n")[0]);
    }
  }
}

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
