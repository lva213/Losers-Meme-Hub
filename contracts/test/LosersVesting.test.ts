import { expect } from "chai";
import { ethers } from "hardhat";
import { time } from "@nomicfoundation/hardhat-network-helpers";
import { LosersVesting, MockERC20, MockFeeToken } from "../typechain-types";

const PARSE = (n: string) => ethers.parseEther(n);
const DAY = 24 * 60 * 60;

describe("LosersVesting", () => {
  let losers: MockERC20; // fee token
  let token: MockERC20; // token being vested
  let vesting: LosersVesting;
  let owner: any, creator: any, beneficiary: any, team: any, rewards: any, stranger: any;

  beforeEach(async () => {
    [owner, creator, beneficiary, team, rewards, stranger] = await ethers.getSigners();

    const Token = await ethers.getContractFactory("MockERC20");
    losers = (await Token.deploy("Losers", "LOSE")) as unknown as MockERC20;
    token = (await Token.deploy("Project", "PRJ")) as unknown as MockERC20;

    const Vesting = await ethers.getContractFactory("LosersVesting");
    vesting = (await Vesting.deploy(
      await losers.getAddress(),
      team.address,
      rewards.address,
    )) as unknown as LosersVesting;

    // Fund the creator with both the fee token and the vesting token.
    await losers.mint(creator.address, PARSE("1000000"));
    await token.mint(creator.address, PARSE("1000000"));
    await losers.connect(creator).approve(await vesting.getAddress(), ethers.MaxUint256);
    await token.connect(creator).approve(await vesting.getAddress(), ethers.MaxUint256);
  });

  async function createDefault(opts?: {
    total?: string;
    cliffDays?: number;
    durationDays?: number;
    fee?: string;
    start?: number;
  }) {
    const total = PARSE(opts?.total ?? "1000");
    const cliff = (opts?.cliffDays ?? 0) * DAY;
    const duration = (opts?.durationDays ?? 100) * DAY;
    const fee = PARSE(opts?.fee ?? "100");
    const start = opts?.start ?? 0;
    await vesting
      .connect(creator)
      .createVesting(await token.getAddress(), beneficiary.address, total, start, cliff, duration, fee);
  }

  describe("fee collection + split", () => {
    it("splits the $LOSERS fee 50/50 to rewards and team by default", async () => {
      await createDefault({ fee: "100" });
      expect(await losers.balanceOf(rewards.address)).to.equal(PARSE("50"));
      expect(await losers.balanceOf(team.address)).to.equal(PARSE("50"));
      expect(await vesting.totalFeesCollected()).to.equal(PARSE("100"));
    });

    it("honors a custom reward share", async () => {
      await vesting.connect(owner).setFeeRewardShare(7_000); // 70% rewards
      await createDefault({ fee: "100" });
      expect(await losers.balanceOf(rewards.address)).to.equal(PARSE("70"));
      expect(await losers.balanceOf(team.address)).to.equal(PARSE("30"));
    });

    it("rejects a zero fee", async () => {
      await expect(
        vesting
          .connect(creator)
          .createVesting(await token.getAddress(), beneficiary.address, PARSE("1000"), 0, 0, 100 * DAY, 0),
      ).to.be.revertedWith("Zero fee");
    });
  });

  describe("custody + schedule bookkeeping", () => {
    it("custodies the full vesting amount and tracks it as locked", async () => {
      await createDefault({ total: "1000" });
      expect(await token.balanceOf(await vesting.getAddress())).to.equal(PARSE("1000"));
      expect(await vesting.lockedByToken(await token.getAddress())).to.equal(PARSE("1000"));
      expect(await vesting.activeSchedules()).to.equal(1);
      expect(await vesting.schedulesCount()).to.equal(1);

      const ids = await vesting.beneficiaryScheduleIds(beneficiary.address);
      expect(ids.map((i) => Number(i))).to.deep.equal([0]);
      const cids = await vesting.creatorScheduleIds(creator.address);
      expect(cids.map((i) => Number(i))).to.deep.equal([0]);
    });

    it("validates inputs", async () => {
      const t = await token.getAddress();
      await expect(
        vesting.connect(creator).createVesting(ethers.ZeroAddress, beneficiary.address, PARSE("1"), 0, 0, DAY, PARSE("1")),
      ).to.be.revertedWith("Zero token");
      await expect(
        vesting.connect(creator).createVesting(t, ethers.ZeroAddress, PARSE("1"), 0, 0, DAY, PARSE("1")),
      ).to.be.revertedWith("Zero beneficiary");
      await expect(
        vesting.connect(creator).createVesting(t, beneficiary.address, 0, 0, 0, DAY, PARSE("1")),
      ).to.be.revertedWith("Zero amount");
      await expect(
        vesting.connect(creator).createVesting(t, beneficiary.address, PARSE("1"), 0, 0, 0, PARSE("1")),
      ).to.be.revertedWith("Zero duration");
      await expect(
        vesting.connect(creator).createVesting(t, beneficiary.address, PARSE("1"), 0, 2 * DAY, DAY, PARSE("1")),
      ).to.be.revertedWith("Cliff over duration");
    });
  });

  describe("cliff gating", () => {
    it("releases nothing before the cliff", async () => {
      await createDefault({ total: "1000", cliffDays: 30, durationDays: 100 });
      await time.increase(20 * DAY);
      expect(await vesting.releasable(0)).to.equal(0);
      await expect(vesting.connect(beneficiary).release(0)).to.be.revertedWith("Nothing to release");
    });

    it("releases the accrued amount once the cliff passes", async () => {
      await createDefault({ total: "1000", cliffDays: 30, durationDays: 100 });
      await time.increase(50 * DAY);
      // ~50% vested after 50/100 days (cliff only gates timing, not the curve).
      const releasable = await vesting.releasable(0);
      expect(releasable).to.be.closeTo(PARSE("500"), PARSE("1"));
    });
  });

  describe("linear vesting + releases", () => {
    it("vests linearly with no cliff", async () => {
      await createDefault({ total: "1000", cliffDays: 0, durationDays: 100 });
      await time.increase(25 * DAY);
      expect(await vesting.vestedAmount(0)).to.be.closeTo(PARSE("250"), PARSE("1"));
    });

    it("supports multiple partial releases", async () => {
      await createDefault({ total: "1000", cliffDays: 0, durationDays: 100 });

      await time.increase(25 * DAY);
      await vesting.connect(beneficiary).release(0);
      const after1 = await token.balanceOf(beneficiary.address);
      expect(after1).to.be.closeTo(PARSE("250"), PARSE("1"));

      await time.increase(25 * DAY);
      await vesting.connect(beneficiary).release(0);
      const after2 = await token.balanceOf(beneficiary.address);
      expect(after2).to.be.closeTo(PARSE("500"), PARSE("2"));

      // lockedByToken shrinks as principal is released.
      expect(await vesting.lockedByToken(await token.getAddress())).to.be.closeTo(PARSE("500"), PARSE("2"));
    });

    it("releases the full amount after the duration and closes the schedule", async () => {
      await createDefault({ total: "1000", cliffDays: 10, durationDays: 100 });
      await time.increase(200 * DAY);

      expect(await vesting.vestedAmount(0)).to.equal(PARSE("1000"));
      await vesting.connect(stranger).release(0); // anyone may trigger; goes to beneficiary
      expect(await token.balanceOf(beneficiary.address)).to.equal(PARSE("1000"));
      expect(await vesting.activeSchedules()).to.equal(0);
      expect(await vesting.totalReleased()).to.equal(1);
      expect(await vesting.lockedByToken(await token.getAddress())).to.equal(0);

      await expect(vesting.connect(beneficiary).release(0)).to.be.revertedWith("Nothing to release");
    });

    it("does not vest before a future start time", async () => {
      const now = await time.latest();
      const futureStart = now + 50 * DAY;
      await createDefault({ total: "1000", durationDays: 100, start: futureStart });
      // Even though some real time passes, nothing vests until start.
      await time.increase(10 * DAY);
      expect(await vesting.releasable(0)).to.equal(0);
    });
  });

  describe("irrevocability + principal protection", () => {
    it("has no way for the owner to claw back vesting principal", async () => {
      await createDefault({ total: "1000" });
      // recoverERC20 can never touch reserved principal.
      await expect(
        vesting.connect(owner).recoverERC20(await token.getAddress(), PARSE("1"), owner.address),
      ).to.be.revertedWith("Exceeds free balance");
    });

    it("lets the owner sweep only surplus (non-principal) tokens", async () => {
      await createDefault({ total: "1000" });
      // Someone accidentally sends 5 extra tokens to the contract.
      await token.mint(await vesting.getAddress(), PARSE("5"));
      await expect(
        vesting.connect(owner).recoverERC20(await token.getAddress(), PARSE("6"), owner.address),
      ).to.be.revertedWith("Exceeds free balance");
      await vesting.connect(owner).recoverERC20(await token.getAddress(), PARSE("5"), owner.address);
      expect(await token.balanceOf(owner.address)).to.equal(PARSE("5"));
      // Principal still fully intact.
      expect(await token.balanceOf(await vesting.getAddress())).to.equal(PARSE("1000"));
    });
  });

  describe("fee-on-transfer safety", () => {
    it("custodies and vests the actually-received amount", async () => {
      const Fot = await ethers.getContractFactory("MockFeeToken");
      const fot = (await Fot.deploy("Fee", "FEE", 100)) as unknown as MockFeeToken; // 1% transfer fee
      await fot.mint(creator.address, PARSE("1000000"));
      await fot.connect(creator).approve(await vesting.getAddress(), ethers.MaxUint256);

      await vesting
        .connect(creator)
        .createVesting(await fot.getAddress(), beneficiary.address, PARSE("1000"), 0, 0, 100 * DAY, PARSE("100"));

      // 1% burned in transit → contract received 990.
      const sched = await vesting.getSchedule(0);
      expect(sched.total).to.equal(PARSE("990"));
      expect(await fot.balanceOf(await vesting.getAddress())).to.equal(PARSE("990"));

      await time.increase(200 * DAY);
      await vesting.connect(beneficiary).release(0);
      // Beneficiary receives 990 minus the 1% transfer fee on the way out.
      expect(await fot.balanceOf(beneficiary.address)).to.equal(PARSE("980.1"));
    });
  });

  describe("owner setters", () => {
    it("updates wallets and bounds the reward share", async () => {
      await vesting.connect(owner).setTeamWallet(stranger.address);
      expect(await vesting.teamWallet()).to.equal(stranger.address);
      await vesting.connect(owner).setRewardsWallet(stranger.address);
      expect(await vesting.rewardsWallet()).to.equal(stranger.address);
      await expect(vesting.connect(owner).setFeeRewardShare(10_001)).to.be.revertedWith("Over 100%");
      await expect(vesting.connect(stranger).setTeamWallet(stranger.address)).to.be.reverted;
    });
  });
});
