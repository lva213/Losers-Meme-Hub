import { expect } from "chai";
import { ethers } from "hardhat";
import {
  LosersLockerStreamer,
  LosersTokenTimeLock,
  MockERC20,
  MockSablierFlow,
} from "../typechain-types";

const PARSE = (n: string) => ethers.parseEther(n);
const STREAM_ID = 42n;

describe("LosersLockerStreamer", () => {
  let token: MockERC20;
  let locker: LosersTokenTimeLock;
  let flow: MockSablierFlow;
  let streamer: LosersLockerStreamer;
  let admin: any, team: any, keeper: any, outsider: any;

  const MIN_TOPUP = PARSE("100");

  beforeEach(async () => {
    [admin, team, keeper, outsider] = await ethers.getSigners();

    const Token = await ethers.getContractFactory("MockERC20");
    token = (await Token.deploy("Losers", "LOSE")) as unknown as MockERC20;

    // Locker constructor: (losers, teamWallet, rewardsWallet). Owner = deployer (admin).
    const Locker = await ethers.getContractFactory("LosersTokenTimeLock");
    locker = (await Locker.deploy(
      await token.getAddress(),
      team.address,
      team.address,
    )) as unknown as LosersTokenTimeLock;

    const Flow = await ethers.getContractFactory("MockSablierFlow");
    flow = (await Flow.deploy(
      await token.getAddress(),
    )) as unknown as MockSablierFlow;

    const Streamer = await ethers.getContractFactory("LosersLockerStreamer");
    streamer = (await Streamer.deploy(
      await token.getAddress(),
      await locker.getAddress(),
      await flow.getAddress(),
      STREAM_ID,
      MIN_TOPUP,
      admin.address,
    )) as unknown as LosersLockerStreamer;

    // The streamer must own the locker to call fundRewards.
    await locker.connect(admin).transferOwnership(await streamer.getAddress());

    // Seed the mock Flow with tokens it can stream out.
    await token.mint(team.address, PARSE("10000000"));
    await token
      .connect(team)
      .approve(await flow.getAddress(), ethers.MaxUint256);
  });

  async function loadStream(amount: bigint) {
    await flow.connect(team).fund(amount);
    await flow.setWithdrawable(STREAM_ID, amount);
  }

  describe("poke (permissionless top-up)", () => {
    it("pulls the full stream balance and forwards it to the locker reserve", async () => {
      await loadStream(PARSE("5000"));
      const reserveBefore = await locker.rewardReserve();

      // Anyone (a random keeper) can trigger it.
      await streamer.connect(keeper).poke();

      const reserveAfter = await locker.rewardReserve();
      expect(reserveAfter - reserveBefore).to.equal(PARSE("5000"));
      // Streamer keeps no $LOSERS — everything is forwarded.
      expect(await token.balanceOf(await streamer.getAddress())).to.equal(0n);
    });

    it("skips funding when the available amount is below the dust threshold", async () => {
      await loadStream(PARSE("50")); // below MIN_TOPUP of 100
      const reserveBefore = await locker.rewardReserve();

      const forwarded = await streamer.connect(keeper).poke.staticCall();
      await streamer.connect(keeper).poke();

      expect(forwarded).to.equal(0n);
      // Reserve unchanged; the dust stays parked on the streamer for a later top-up.
      expect(await locker.rewardReserve()).to.equal(reserveBefore);
      expect(await token.balanceOf(await streamer.getAddress())).to.equal(
        PARSE("50"),
      );
    });

    it("tolerates an empty stream without reverting", async () => {
      const forwarded = await streamer.connect(keeper).poke.staticCall();
      await expect(streamer.connect(keeper).poke()).to.not.be.reverted;
      expect(forwarded).to.equal(0n);
    });

    it("tolerates a reverting (paused) stream and still forwards parked balance", async () => {
      // Park some tokens directly on the streamer (e.g. a manual transfer).
      await token
        .connect(team)
        .transfer(await streamer.getAddress(), PARSE("300"));
      await flow.setRevertOnWithdraw(true);
      await loadStream(PARSE("5000"));

      const reserveBefore = await locker.rewardReserve();
      await expect(streamer.connect(keeper).poke()).to.not.be.reverted;
      // Stream withdraw failed, but the parked 300 was still forwarded.
      expect((await locker.rewardReserve()) - reserveBefore).to.equal(
        PARSE("300"),
      );
    });

    it("forwards a manual deposit when no stream is configured", async () => {
      await streamer.connect(admin).setStreamId(0);
      await token
        .connect(team)
        .transfer(await streamer.getAddress(), PARSE("1000"));

      const reserveBefore = await locker.rewardReserve();
      await streamer.connect(keeper).poke();
      expect((await locker.rewardReserve()) - reserveBefore).to.equal(
        PARSE("1000"),
      );
    });

    it("pays the Sablier withdraw fee from msg.value", async () => {
      await flow.setMinFeeWei(PARSE("0.01"));
      await loadStream(PARSE("5000"));

      // Without value it should skip the pull (insufficient native) → no funding.
      const noValue = await streamer.connect(keeper).poke.staticCall();
      expect(noValue).to.equal(0n);

      // With value covering the fee, the pull + forward succeeds.
      const reserveBefore = await locker.rewardReserve();
      await streamer.connect(keeper).poke({ value: PARSE("0.01") });
      expect((await locker.rewardReserve()) - reserveBefore).to.equal(
        PARSE("5000"),
      );
    });
  });

  describe("admin passthrough & escape hatch", () => {
    it("forwards owner-only locker calls via execOnLocker", async () => {
      const data = locker.interface.encodeFunctionData(
        "setFeeRewardShare",
        [6000],
      );
      await streamer.connect(admin).execOnLocker(data);
      expect(await locker.feeRewardShareBps()).to.equal(6000);
    });

    it("bubbles up locker revert reasons through execOnLocker", async () => {
      // setFeeRewardShare reverts above 100% (10000 bps).
      const data = locker.interface.encodeFunctionData(
        "setFeeRewardShare",
        [10001],
      );
      await expect(
        streamer.connect(admin).execOnLocker(data),
      ).to.be.revertedWith("Over 100%");
    });

    it("hands locker ownership back to a normal wallet (escape hatch)", async () => {
      await streamer.connect(admin).transferLockerOwnership(team.address);
      expect(await locker.owner()).to.equal(team.address);
    });

    it("lets the admin update stream id and dust threshold", async () => {
      await streamer.connect(admin).setStreamId(99);
      expect(await streamer.streamId()).to.equal(99n);
      await streamer.connect(admin).setMinTopUp(PARSE("1"));
      expect(await streamer.minTopUp()).to.equal(PARSE("1"));
    });
  });

  describe("access control", () => {
    it("blocks non-admins from managing the forwarder", async () => {
      await expect(streamer.connect(outsider).setStreamId(1)).to.be.reverted;
      await expect(streamer.connect(outsider).setMinTopUp(1)).to.be.reverted;
      await expect(
        streamer.connect(outsider).transferLockerOwnership(outsider.address),
      ).to.be.reverted;
      const data = locker.interface.encodeFunctionData(
        "setFeeRewardShare",
        [0],
      );
      await expect(streamer.connect(outsider).execOnLocker(data)).to.be
        .reverted;
    });

    it("lets the admin rescue stray (non-reward) ERC-20 tokens", async () => {
      const Stray = await ethers.getContractFactory("MockERC20");
      const stray = (await Stray.deploy(
        "Stray",
        "STRY",
      )) as unknown as MockERC20;
      await stray.mint(await streamer.getAddress(), PARSE("10"));

      await streamer
        .connect(admin)
        .rescueERC20(await stray.getAddress(), team.address, PARSE("10"));
      expect(await stray.balanceOf(team.address)).to.equal(PARSE("10"));
    });

    it("forbids rescuing the reward token, so funds can't be diverted", async () => {
      // Park reward tokens on the streamer (as a stream withdrawal or manual send would).
      await token
        .connect(team)
        .transfer(await streamer.getAddress(), PARSE("500"));

      // Admin cannot pull the reward token out — it can only leave via poke().
      await expect(
        streamer
          .connect(admin)
          .rescueERC20(await token.getAddress(), admin.address, PARSE("500")),
      ).to.be.revertedWith("Cannot rescue reward token");

      // The parked balance can still only flow into the locker reward reserve.
      await streamer.connect(admin).setStreamId(0); // isolate the parked balance
      const reserveBefore = await locker.rewardReserve();
      await streamer.connect(keeper).poke();
      expect((await locker.rewardReserve()) - reserveBefore).to.equal(
        PARSE("500"),
      );
    });
  });
});
