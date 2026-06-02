import { ethers, network, run } from "hardhat";

/**
 * Deploys LosersLockerStreamer — the trustless, permissionless top-up forwarder
 * that pulls from a SEPARATE public Sablier Flow stream into the
 * LosersTokenTimeLock ("Losers Locker") reward reserve.
 *
 * This is the locker-funding sibling of deploy-streamer.ts; it leaves the staking
 * reward stream completely untouched (Option A — two independent streams).
 *
 * Required env:
 *   DEPLOYER_PRIVATE_KEY   - 0x-prefixed key with gas on the target chain
 *   LOSERS_TOKEN_ADDRESS   - $LOSERS ERC-20 (defaults to mainnet token)
 *   LOCKER_ADDRESS         - deployed LosersTokenTimeLock (defaults to mainnet locker)
 *   SABLIER_FLOW_ADDRESS   - Sablier Flow contract (defaults to Monad mainnet Flow)
 *   STREAM_ID              - Sablier stream id (recipient = this contract). "0" if
 *                            the stream is created after deploy — set it later with
 *                            set-locker-stream-id.
 *   MIN_TOPUP              - dust threshold in human units (default "100")
 *   STREAMER_ADMIN         - admin/owner of the forwarder (defaults to deployer)
 *
 * Usage:
 *   STREAM_ID=0 pnpm --filter @workspace/contracts run deploy-locker-streamer:mainnet
 */
const DEFAULT_TOKEN_ADDRESS = "0x68f80416af610aa46d92b31f71B61671548a7777";
const DEFAULT_LOCKER_ADDRESS = "0x44B59e2010d5a8ba435Fac21996dDF014a554Fb7";
// Sablier Flow v3.0 on Monad mainnet (release flow-v3.0).
const DEFAULT_FLOW_ADDRESS = "0x95004df5abe86a246664d8f5fb2683f24df768d1";

async function main() {
  const tokenAddress = resolveAddress(
    "LOSERS_TOKEN_ADDRESS",
    DEFAULT_TOKEN_ADDRESS,
  );
  const lockerAddress = resolveAddress(
    "LOCKER_ADDRESS",
    DEFAULT_LOCKER_ADDRESS,
  );
  const flowAddress = resolveAddress(
    "SABLIER_FLOW_ADDRESS",
    DEFAULT_FLOW_ADDRESS,
  );

  const streamIdRaw = process.env.STREAM_ID?.trim();
  if (streamIdRaw === undefined) {
    throw new Error(
      'Set STREAM_ID to the Sablier stream id (use "0" if the stream is not created yet).',
    );
  }
  const streamId = BigInt(streamIdRaw);

  const minTopUp = ethers.parseUnits(
    process.env.MIN_TOPUP?.trim() || "100",
    18,
  );

  const [deployer] = await ethers.getSigners();
  if (!deployer)
    throw new Error("No signer — set DEPLOYER_PRIVATE_KEY for this network.");

  const admin = resolveAddress("STREAMER_ADMIN", deployer.address);
  const balance = await ethers.provider.getBalance(deployer.address);

  console.log("=".repeat(64));
  console.log(`Network:        ${network.name}`);
  console.log(`Deployer:       ${deployer.address}`);
  console.log(
    `Balance:        ${ethers.formatEther(balance)} ${network.name.includes("monad") ? "MON" : "ETH"}`,
  );
  console.log(`Token:          ${tokenAddress}`);
  console.log(`Locker:         ${lockerAddress}`);
  console.log(`Sablier Flow:   ${flowAddress}`);
  console.log(
    `Stream id:      ${streamId.toString()}${streamId === 0n ? "  (unset — set later)" : ""}`,
  );
  console.log(`Min top-up:     ${ethers.formatUnits(minTopUp, 18)} LOSERS`);
  console.log(`Admin/owner:    ${admin}`);
  console.log("=".repeat(64));

  if (balance === 0n)
    throw new Error("Deployer has 0 balance — fund the wallet first.");

  console.log("\nDeploying LosersLockerStreamer...");
  const Factory = await ethers.getContractFactory("LosersLockerStreamer");
  const ctorArgs = [
    tokenAddress,
    lockerAddress,
    flowAddress,
    streamId,
    minTopUp,
    admin,
  ] as const;

  // Monad reserves gasLimit * maxFeePerGas up front; if we let ethers fall back to
  // the block gas limit (200M) the reservation balloons past the wallet balance and
  // the node rejects with "Signer had insufficient balance". Pin an explicit,
  // estimate-based gas limit and fee so the reservation is realistic.
  const deployTx = await Factory.getDeployTransaction(...ctorArgs);
  const estimated = await ethers.provider.estimateGas({
    ...deployTx,
    from: deployer.address,
  });
  const gasLimit = process.env.GAS_LIMIT?.trim()
    ? BigInt(process.env.GAS_LIMIT.trim())
    : (estimated * 130n) / 100n; // +30% headroom
  const feeData = await ethers.provider.getFeeData();
  const overrideMaxFee = process.env.MAX_FEE_GWEI?.trim()
    ? ethers.parseUnits(process.env.MAX_FEE_GWEI.trim(), "gwei")
    : undefined;

  // Branch on the fee model. Monad is EIP-1559 (blocks carry baseFeePerGas), but
  // support legacy providers too. The reservation Monad checks is gasLimit * (the
  // effective per-gas cap), so compute that for the preflight balance guard.
  let feeOverrides: {
    maxFeePerGas?: bigint;
    maxPriorityFeePerGas?: bigint;
    gasPrice?: bigint;
  };
  let effectiveCap: bigint;
  if (overrideMaxFee !== undefined || feeData.maxFeePerGas != null) {
    const maxFeePerGas =
      overrideMaxFee ??
      feeData.maxFeePerGas ??
      ethers.parseUnits("250", "gwei");
    // Priority fee can never exceed the max fee, even with a low MAX_FEE_GWEI.
    let maxPriorityFeePerGas =
      feeData.maxPriorityFeePerGas ?? ethers.parseUnits("2", "gwei");
    if (maxPriorityFeePerGas > maxFeePerGas)
      maxPriorityFeePerGas = maxFeePerGas;
    feeOverrides = { maxFeePerGas, maxPriorityFeePerGas };
    effectiveCap = maxFeePerGas;
  } else {
    const gasPrice = feeData.gasPrice ?? ethers.parseUnits("250", "gwei");
    feeOverrides = { gasPrice };
    effectiveCap = gasPrice;
  }
  const reserve = gasLimit * effectiveCap;
  console.log(
    `  gasLimit: ${gasLimit} (est ${estimated}), maxFee/gasPrice: ${ethers.formatUnits(effectiveCap, "gwei")} gwei, ` +
      `reserves ~${ethers.formatEther(reserve)} MON`,
  );
  if (reserve > balance) {
    throw new Error(
      `Gas reservation (${ethers.formatEther(reserve)} MON) exceeds balance ` +
        `(${ethers.formatEther(balance)} MON). Fund the deployer or lower MAX_FEE_GWEI.`,
    );
  }

  const streamer = await Factory.deploy(...ctorArgs, {
    gasLimit,
    ...feeOverrides,
  });
  console.log(`  tx hash: ${streamer.deploymentTransaction()?.hash}`);
  await streamer.waitForDeployment();
  const address = await streamer.getAddress();

  const net = network.name === "monadMainnet" ? "mainnet" : "testnet";
  console.log("\n" + "=".repeat(64));
  console.log("LosersLockerStreamer deployed");
  console.log("=".repeat(64));
  console.log(`Address:        ${address}`);
  console.log("");
  console.log("Next steps (all gated — run them deliberately):");
  console.log(
    `  1. Create a SEPARATE Sablier Flow stream on Monad (independent of staking):`,
  );
  console.log(`       sender    = your team wallet`);
  console.log(`       recipient = ${address}   (this contract)`);
  console.log(`       token     = ${tokenAddress}`);
  console.log(
    `       choose a per-second rate (your locker reward budget / duration)`,
  );
  console.log(`     Then set the id here:`);
  console.log(
    `       STREAM_ID=<id> STREAMER_ADDRESS=${address} pnpm --filter @workspace/contracts run set-locker-stream-id:${net}`,
  );
  console.log(`  2. Hand locker ownership to this forwarder:`);
  console.log(
    `       STREAMER_ADDRESS=${address} pnpm --filter @workspace/contracts run transfer-locker-ownership:${net}`,
  );
  console.log(
    `  3. Point the keeper at this forwarder too (LOCKER_STREAMER_ADDRESS).`,
  );
  console.log("=".repeat(64));

  if (network.name !== "hardhat" && network.name !== "localhost") {
    console.log("\nAttempting auto-verify...");
    try {
      await run("verify:verify", {
        address,
        constructorArguments: [
          tokenAddress,
          lockerAddress,
          flowAddress,
          streamId,
          minTopUp,
          admin,
        ],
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
