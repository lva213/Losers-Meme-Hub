import { expect } from "chai";
import { ethers } from "hardhat";
import {
  LosersRewardStreamer,
  LosersStaking,
  MockERC20,
  MockSablierFlow,
} from "../typechain-types";

/**
 * End-to-end operational dry-run of the Sablier -> staking reward-pool funding
 * flow. This mirrors, in order, the exact gated sequence the deploy/ops scripts
 * and the api-server keeper perform on a real chain — so the operational path is
 * exercised mechanically before it is ever run against Monad testnet/mainnet:
 *
 *   1. deploy-streamer.ts        -> deploy LosersRewardStreamer with STREAM_ID=0
 *   2. (create Sablier stream)   -> fund a Flow stream whose recipient is the streamer
 *   3. set-stream-id.ts          -> streamer.setStreamId(id)
 *   4. transfer-staking-ownership.ts -> staking.transferOwnership(streamer)
 *   5. keeper.ts pokeOnce()      -> simulate (staticCall) -> skip if 0 -> poke() -> confirm
 *
 * The MockERC20 / LosersStaking / MockSablierFlow here stand in for the live
 * $LOSERS token, the deployed staking contract, and the real Sablier Flow
 * deployment respectively. The real testnet/mainnet run swaps those addresses in
 * but executes the identical call sequence.
 */
const PARSE = (n: string) => ethers.parseEther(n);
const STREAM_ID = 7n;
const MIN_TOPUP = PARSE("100");

describe("Streamer funding flow (operational dry-run)", () => {
  let token: MockERC20;
  let staking: LosersStaking;
  let flow: MockSablierFlow;
  let streamer: LosersRewardStreamer;
  let admin: any, team: any, keeper: any, alice: any;

  beforeEach(async () => {
    [admin, team, keeper, alice] = await ethers.getSigners();

    // --- Pre-existing on-chain state (token + live staking already deployed) ---
    const Token = await ethers.getContractFactory("MockERC20");
    token = (await Token.deploy("Losers", "LOSE")) as unknown as MockERC20;

    const Staking = await ethers.getContractFactory("LosersStaking");
    staking = (await Staking.deploy(
      await token.getAddress(),
    )) as unknown as LosersStaking;

    const Flow = await ethers.getContractFactory("MockSablierFlow");
    flow = (await Flow.deploy(
      await token.getAddress(),
    )) as unknown as MockSablierFlow;

    // A real staker exists so rewards have somewhere to stream.
    await token.mint(team.address, PARSE("10000000"));
    await token
      .connect(team)
      .approve(await flow.getAddress(), ethers.MaxUint256);
    await token.connect(team).transfer(alice.address, PARSE("100000"));
    await token
      .connect(alice)
      .approve(await staking.getAddress(), ethers.MaxUint256);
    await staking.connect(alice).stake(PARSE("10000"));
  });

  /** Mirrors keeper.ts pokeOnce(): simulate, skip-on-zero, otherwise send. */
  async function keeperPokeOnce(valueWei: bigint = 0n): Promise<bigint> {
    const forwarded: bigint = await streamer
      .connect(keeper)
      .poke.staticCall({ value: valueWei });
    if (forwarded === 0n) {
      // Keeper would log "poke would forward 0 — skipping tx" and send nothing.
      return 0n;
    }
    await streamer.connect(keeper).poke({ value: valueWei });
    return forwarded;
  }

  it("runs deploy -> set-stream-id -> transfer-ownership -> keeper poke end to end", async () => {
    // 1. deploy-streamer.ts with STREAM_ID=0 (stream not created yet).
    const Streamer = await ethers.getContractFactory("LosersRewardStreamer");
    streamer = (await Streamer.deploy(
      await token.getAddress(),
      await staking.getAddress(),
      await flow.getAddress(),
      0n, // STREAM_ID unset at deploy time
      MIN_TOPUP,
      admin.address,
    )) as unknown as LosersRewardStreamer;
    expect(await streamer.streamId()).to.equal(0n);

    // 2. Create + fund a Sablier Flow stream whose recipient is the streamer.
    await flow.connect(team).fund(PARSE("5000"));
    await flow.setWithdrawable(STREAM_ID, PARSE("5000"));

    // 3. set-stream-id.ts — only the streamer admin may do this.
    await streamer.connect(admin).setStreamId(STREAM_ID);
    expect(await streamer.streamId()).to.equal(STREAM_ID);

    // 4. transfer-staking-ownership.ts — hand staking ownership to the forwarder.
    await staking.connect(admin).transferOwnership(await streamer.getAddress());
    expect(await staking.owner()).to.equal(await streamer.getAddress());

    // 5. keeper.ts cycle — confirm reward pool actually increases.
    const poolBefore = await staking.rewardPoolBalance();
    const forwarded = await keeperPokeOnce();

    expect(forwarded).to.equal(PARSE("5000"));
    expect((await staking.rewardPoolBalance()) - poolBefore).to.equal(
      PARSE("5000"),
    );
    // Streamer keeps no reward token — everything was forwarded.
    expect(await token.balanceOf(await streamer.getAddress())).to.equal(0n);
    // Distribution window is now live.
    expect(await staking.periodFinish()).to.be.gt(0n);

    // A follow-up keeper cycle with nothing newly streamed is a safe no-op
    // (matches the keeper's skip-tx-on-zero behaviour — no wasted gas).
    const poolAfter = await staking.rewardPoolBalance();
    expect(await keeperPokeOnce()).to.equal(0n);
    expect(await staking.rewardPoolBalance()).to.equal(poolAfter);
  });

  it("covers the KEEPER_POKE_VALUE_WEI fee path when the stream charges a withdraw fee", async () => {
    const Streamer = await ethers.getContractFactory("LosersRewardStreamer");
    streamer = (await Streamer.deploy(
      await token.getAddress(),
      await staking.getAddress(),
      await flow.getAddress(),
      STREAM_ID,
      MIN_TOPUP,
      admin.address,
    )) as unknown as LosersRewardStreamer;
    await staking.connect(admin).transferOwnership(await streamer.getAddress());

    // Stream charges a non-zero native withdraw fee.
    await flow.setMinFeeWei(PARSE("0.01"));
    await flow.connect(team).fund(PARSE("5000"));
    await flow.setWithdrawable(STREAM_ID, PARSE("5000"));

    // Keeper with KEEPER_POKE_VALUE_WEI=0 cannot pay the fee -> pull skipped -> 0 forwarded.
    expect(await keeperPokeOnce(0n)).to.equal(0n);

    // Keeper with KEEPER_POKE_VALUE_WEI covering the fee succeeds.
    const poolBefore = await staking.rewardPoolBalance();
    const forwarded = await keeperPokeOnce(PARSE("0.01"));
    expect(forwarded).to.equal(PARSE("5000"));
    expect((await staking.rewardPoolBalance()) - poolBefore).to.equal(
      PARSE("5000"),
    );
  });
});
