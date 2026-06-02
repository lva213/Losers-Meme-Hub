import { ethers, network } from "hardhat";
import { readFileSync } from "fs";
import { join } from "path";

/**
 * End-to-end verification of the Sablier -> staking reward funding flow against
 * the REAL Sablier Flow deployment on Monad TESTNET. This is the on-chain
 * rehearsal of the gated mainnet sequence:
 *
 *   deploy test token + staking  ->  deploy LosersRewardStreamer (streamId=0)
 *   ->  create+fund a real Sablier Flow stream (recipient = streamer)
 *   ->  setStreamId  ->  transfer staking ownership to the streamer
 *   ->  poke() (keeper action)  ->  confirm rewardPoolBalance increased
 *
 * SAFETY: hard-refuses to run on anything other than Monad testnet (chainId
 * 10143) so it can never touch mainnet. It deploys a throwaway MockERC20 as the
 * test token (the real $LOSERS is mainnet-only), so no real value is at risk.
 *
 * Run:  pnpm --filter @workspace/contracts run verify-streamer:testnet
 */

// Optional override: point at an already-live Sablier Flow instead of deploying
// one. Sablier's canonical Monad-testnet Flow v1.1.0
// (0xF59b5D34205718Fc18dCA35d7C4Fb9d6F14F077d, from
// sablier-labs/deployments flow/v1.1.0/broadcasts/monad_testnet.json) was wiped
// by a Monad testnet reset and has no code today, so by default we deploy the
// GENUINE Sablier Flow v1.1.0 artifact ourselves (real Sablier bytecode) and
// run the full flow against it.
const FLOW_OVERRIDE = process.env.SABLIER_FLOW_ADDRESS?.trim();
const SABLIER_ARTIFACT_DIR = join(__dirname, "sablier-artifacts");

// Minimal slice of the real Sablier Flow v1.1.0 ABI this script needs.
// v1.1.0 differs from later (v2.0+/v3.0) versions: createAndDeposit has NO
// startTime param, withdrawMax returns (withdrawnAmount, protocolFeeAmount), and
// there is NO calculateMinFeeWei (withdraws are fee-free, no msg.value needed).
const FLOW_ABI = [
  "function nextStreamId() view returns (uint256)",
  "function createAndDeposit(address sender, address recipient, uint128 ratePerSecond, address token, bool transferable, uint128 amount) returns (uint256 streamId)",
  "function withdrawableAmountOf(uint256 streamId) view returns (uint128)",
  "function withdrawMax(uint256 streamId, address to) payable returns (uint128 withdrawnAmount, uint128 protocolFeeAmount)",
];

const PARSE = (n: string) => ethers.parseEther(n);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function loadArtifact(name: string): { abi: any[]; bytecode: string } {
  const j = JSON.parse(
    readFileSync(join(SABLIER_ARTIFACT_DIR, `${name}.json`), "utf8"),
  );
  const bytecode =
    typeof j.bytecode === "string" ? j.bytecode : j.bytecode?.object;
  if (!bytecode) throw new Error(`No bytecode in artifact ${name}.json`);
  return { abi: j.abi, bytecode };
}

/**
 * Resolve a usable Sablier Flow contract address. Uses SABLIER_FLOW_ADDRESS if it
 * is set AND has code on-chain; otherwise deploys the GENUINE Sablier Flow v1.1.0
 * artifact (FlowNFTDescriptor + SablierFlow). admin = deployer so the protocol
 * fee stays 0 (full streamed amount reaches the recipient).
 */
async function resolveFlow(
  deployer: any,
  evidence: Record<string, string>,
): Promise<string> {
  if (FLOW_OVERRIDE) {
    const code = await ethers.provider.getCode(FLOW_OVERRIDE);
    if (code !== "0x") {
      evidence.flowSource = "override (live)";
      evidence.flow = ethers.getAddress(FLOW_OVERRIDE);
      console.log(`      using live Sablier Flow override: ${evidence.flow}`);
      return evidence.flow;
    }
    console.log(
      `      override ${FLOW_OVERRIDE} has no code — deploying genuine v1.1.0 artifact instead`,
    );
  }

  const desc = loadArtifact("FlowNFTDescriptor");
  const descFactory = new ethers.ContractFactory(
    desc.abi,
    desc.bytecode,
    deployer,
  );
  const descContract = await descFactory.deploy();
  await descContract.waitForDeployment();
  const descAddr = await descContract.getAddress();
  console.log(`      FlowNFTDescriptor: ${descAddr}`);

  const flowArt = loadArtifact("SablierFlow");
  const flowFactory = new ethers.ContractFactory(
    flowArt.abi,
    flowArt.bytecode,
    deployer,
  );
  const flowContract = await flowFactory.deploy(deployer.address, descAddr);
  await flowContract.waitForDeployment();
  const flowAddr = await flowContract.getAddress();
  evidence.flowSource =
    "self-deployed genuine Sablier Flow v1.1.0 (public testnet instance wiped by reset)";
  evidence.flowNftDescriptor = descAddr;
  evidence.flowDeployTx = flowContract.deploymentTransaction()?.hash ?? "";
  evidence.flow = flowAddr;
  console.log(`      SablierFlow (genuine v1.1.0): ${flowAddr}`);
  return flowAddr;
}

async function main() {
  const net = await ethers.provider.getNetwork();
  if (Number(net.chainId) !== 10143) {
    throw new Error(
      `Refusing to run: this is a TESTNET-only verification (need chainId 10143, got ${net.chainId}). ` +
        `Use --network monadTestnet.`,
    );
  }

  const [deployer] = await ethers.getSigners();
  if (!deployer) throw new Error("No signer — set DEPLOYER_PRIVATE_KEY.");
  const bal = await ethers.provider.getBalance(deployer.address);
  console.log("=".repeat(70));
  console.log(`Network:   ${network.name} (chainId ${net.chainId})`);
  console.log(`Deployer:  ${deployer.address}`);
  console.log(`Balance:   ${ethers.formatEther(bal)} MON`);
  console.log("=".repeat(70));
  if (bal === 0n) {
    throw new Error(
      `Deployer has 0 testnet MON. Fund ${deployer.address} from a Monad testnet faucet first.`,
    );
  }

  const evidence: Record<string, string> = {};

  // 1. Throwaway test token + staking (stand-ins for the live token/staking).
  console.log("\n[1/7] Deploying MockERC20 test token...");
  const Token = await ethers.getContractFactory("MockERC20");
  const token = await Token.deploy("Test Losers", "tLOSE");
  await token.waitForDeployment();
  const tokenAddr = await token.getAddress();
  evidence.token = tokenAddr;
  console.log(`      token: ${tokenAddr}`);
  await (await token.mint(deployer.address, PARSE("10000000"))).wait();

  console.log("[2/7] Deploying LosersStaking...");
  const Staking = await ethers.getContractFactory("LosersStaking");
  const staking = await Staking.deploy(tokenAddr);
  await staking.waitForDeployment();
  const stakingAddr = await staking.getAddress();
  evidence.staking = stakingAddr;
  console.log(`      staking: ${stakingAddr}`);

  // 3. Resolve a real Sablier Flow (deploy the genuine v1.1.0 artifact unless a
  //    live override is supplied), then deploy the streamer pointed at it.
  console.log(
    "[3/7] Resolving real Sablier Flow + deploying LosersRewardStreamer...",
  );
  const flowAddr = await resolveFlow(deployer, evidence);
  const Streamer = await ethers.getContractFactory("LosersRewardStreamer");
  const streamer = await Streamer.deploy(
    tokenAddr,
    stakingAddr,
    flowAddr,
    0n,
    PARSE("1"),
    deployer.address,
  );
  await streamer.waitForDeployment();
  const streamerAddr = await streamer.getAddress();
  evidence.streamer = streamerAddr;
  console.log(`      streamer: ${streamerAddr}`);

  // Stake so rewards have a recipient.
  await (await token.approve(stakingAddr, ethers.MaxUint256)).wait();
  await (await staking.stake(PARSE("10000"))).wait();
  console.log(`      staked 10,000 tLOSE as deployer`);

  // 4. Create + fund a REAL Sablier Flow stream with recipient = streamer.
  console.log("[4/7] Creating + funding a real Sablier Flow stream...");
  const flow = new ethers.Contract(flowAddr, FLOW_ABI, deployer);
  await (await token.approve(flowAddr, ethers.MaxUint256)).wait();
  // nextStreamId() is the id createAndDeposit will assign in this same tx.
  const streamId: bigint = await flow.nextStreamId();
  const ratePerSecond = PARSE("100"); // 100 tLOSE/sec (UD21x18 == uint128)
  const depositAmount = PARSE("1000000");
  const createTx = await flow.createAndDeposit(
    deployer.address,
    streamerAddr,
    ratePerSecond,
    tokenAddr,
    true,
    depositAmount,
  );
  await createTx.wait();
  evidence.createStreamTx = createTx.hash;
  evidence.streamId = streamId.toString();
  console.log(`      stream id: ${streamId}  (tx ${createTx.hash})`);

  // Let the stream accrue some withdrawable balance.
  console.log("[5/7] Waiting for the stream to accrue withdrawable balance...");
  let withdrawable = 0n;
  for (let i = 0; i < 18; i++) {
    await sleep(5000);
    withdrawable = await flow.withdrawableAmountOf(streamId);
    console.log(
      `      withdrawable: ${ethers.formatEther(withdrawable)} tLOSE`,
    );
    if (withdrawable >= PARSE("100")) break;
  }
  if (withdrawable === 0n)
    throw new Error("Stream never accrued withdrawable balance — investigate.");

  // 6. Point streamer at the stream + hand it staking ownership (the two ops scripts).
  console.log("[6/7] setStreamId + transfer staking ownership...");
  const setTx = await streamer.setStreamId(streamId);
  await setTx.wait();
  evidence.setStreamIdTx = setTx.hash;
  const transferTx = await staking.transferOwnership(streamerAddr);
  await transferTx.wait();
  evidence.transferOwnershipTx = transferTx.hash;
  console.log(`      setStreamId tx:        ${setTx.hash}`);
  console.log(`      transferOwnership tx:  ${transferTx.hash}`);
  console.log(`      staking.owner() = ${await staking.owner()}`);

  // 7. Keeper action: poke() and confirm the reward pool actually increases.
  // Flow v1.1.0 has no native withdraw fee, so no msg.value is required; the
  // streamer resolves the fee internally (and tolerates the missing function).
  console.log(
    "[7/7] poke() — forwarding streamed tokens into the reward pool...",
  );
  const fee = 0n;
  const poolBefore: bigint = await staking.rewardPoolBalance();
  const forwarded: bigint = await streamer.poke.staticCall({ value: fee });
  if (forwarded === 0n)
    throw new Error(
      `poke() would forward 0 (fee=${fee}). Investigate before relying on it.`,
    );
  const pokeTx = await streamer.poke({ value: fee });
  await pokeTx.wait();
  const poolAfter: bigint = await staking.rewardPoolBalance();
  evidence.pokeTx = pokeTx.hash;
  evidence.minFeeWei = fee.toString();
  evidence.rewardPoolBefore = ethers.formatEther(poolBefore);
  evidence.rewardPoolAfter = ethers.formatEther(poolAfter);
  evidence.forwarded = ethers.formatEther(forwarded);

  console.log("\n" + "=".repeat(70));
  console.log("VERIFICATION RESULT");
  console.log("=".repeat(70));
  console.log(
    `reward pool: ${evidence.rewardPoolBefore} -> ${evidence.rewardPoolAfter} tLOSE`,
  );
  console.log(
    `forwarded by poke(): ${evidence.forwarded} tLOSE  (min fee ${fee} wei)`,
  );
  const delta = poolAfter - poolBefore;
  if (delta <= 0n)
    throw new Error("Reward pool did NOT increase — flow verification FAILED.");
  console.log(
    `PASS: reward pool increased by ${ethers.formatEther(delta)} tLOSE.`,
  );
  console.log("\nEVIDENCE (copy into STREAMER_TESTNET_VERIFICATION.md):");
  console.log(JSON.stringify(evidence, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
