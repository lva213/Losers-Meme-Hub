import { expect } from "chai";
import { ethers } from "hardhat";
import { time } from "@nomicfoundation/hardhat-network-helpers";
import { LosersStaking, MockERC20 } from "../typechain-types";

const PARSE = (n: string) => ethers.parseEther(n);

describe("LosersStaking", () => {
  let token: MockERC20;
  let staking: LosersStaking;
  let owner: any, alice: any, bob: any;

  beforeEach(async () => {
    [owner, alice, bob] = await ethers.getSigners();

    const Token = await ethers.getContractFactory("MockERC20");
    token = (await Token.deploy("Losers", "LOSE")) as unknown as MockERC20;

    const Staking = await ethers.getContractFactory("LosersStaking");
    staking = (await Staking.deploy(
      await token.getAddress(),
    )) as unknown as LosersStaking;

    for (const u of [owner, alice, bob]) {
      await token.mint(u.address, PARSE("1000000"));
      await token
        .connect(u)
        .approve(await staking.getAddress(), ethers.MaxUint256);
    }
  });

  describe("stake fee + bucket accounting", () => {
    it("charges 2% stake fee and routes it to the reward pool", async () => {
      await staking.connect(alice).stake(PARSE("1000"));

      // 2% fee → 980 staked, 20 fee
      expect(await staking.balances(alice.address)).to.equal(PARSE("980"));
      expect(await staking.totalStaked()).to.equal(PARSE("980"));
      expect(await staking.totalPrincipal()).to.equal(PARSE("980"));
      expect(await staking.rewardPoolBalance()).to.equal(PARSE("20"));
    });

    it("keeps principal and rewardPool buckets segregated", async () => {
      await staking.connect(alice).stake(PARSE("1000"));
      const bal = await token.balanceOf(await staking.getAddress());
      // Contract holds principal + rewardPool exactly.
      expect(bal).to.equal(
        (await staking.totalPrincipal()) + (await staking.rewardPoolBalance()),
      );
    });
  });

  describe("rewards", () => {
    it("streams rewards proportionally and never exceeds reward pool", async () => {
      await staking.connect(alice).stake(PARSE("10000")); // 9800 staked, 200 fee→rewards

      // Owner funds reward pool: 7000 tokens over 7 days
      await staking.connect(owner).notifyRewardAmount(PARSE("7000"));

      const poolBefore = await staking.rewardPoolBalance();
      expect(poolBefore).to.equal(PARSE("7200")); // 200 fee + 7000 notified

      await time.increase(7 * 24 * 60 * 60); // full period

      const earned = await staking.earned(alice.address);
      // Alice should earn ≈ all of the pool (she's the only staker), within rounding.
      expect(earned).to.be.closeTo(poolBefore, PARSE("1"));

      await staking.connect(alice).getReward();
      // rewardPool drained, never went negative.
      expect(await staking.rewardPoolBalance()).to.be.lt(PARSE("1"));
    });

    it("never lets reward payouts touch user principal", async () => {
      await staking.connect(alice).stake(PARSE("10000"));
      // No notifyRewardAmount called — only the 200-token stake fee is in rewards.
      await time.increase(30 * 24 * 60 * 60);

      const principalBefore = await staking.totalPrincipal();
      await staking.connect(alice).getReward();

      // Principal accounting untouched.
      expect(await staking.totalPrincipal()).to.equal(principalBefore);
      // Reward pool emptied but never below zero.
      expect(await staking.rewardPoolBalance()).to.be.lte(PARSE("0.001"));

      // Contract still holds at least the full principal so alice can withdraw 100%.
      const contractBal = await token.balanceOf(await staking.getAddress());
      expect(contractBal).to.be.gte(await staking.totalPrincipal());
    });

    it("rolls unstreamed rewards forward when a period ends with no stakers", async () => {
      // Owner funds rewards — but no one is staked.
      await staking.connect(owner).notifyRewardAmount(PARSE("7000"));
      expect(await staking.unallocatedRewards()).to.equal(PARSE("7000"));

      // Period elapses with nobody staked.
      await time.increase(7 * 24 * 60 * 60 + 10);

      // Unallocated must NOT have decayed — those tokens are still up for grabs.
      // (We force an updateReward by having alice stake.)
      await staking.connect(alice).stake(PARSE("1000")); // adds 20 fee → 7020 unallocated

      // Owner tops up another 1000 → should roll into rate based on full pool.
      const before = await staking.unallocatedRewards();
      await staking.connect(owner).notifyRewardAmount(PARSE("1000"));
      const after = await staking.unallocatedRewards();
      // Within a few seconds of accrual to alice between the two calls.
      expect(after).to.be.closeTo(before + PARSE("1000"), PARSE("0.1"));

      // Run the full new period out — alice should earn nearly the entire pool.
      await time.increase(7 * 24 * 60 * 60);
      const earned = await staking.earned(alice.address);
      expect(earned).to.be.closeTo(after, PARSE("1"));
    });

    it("preserves invariant: contract balance >= principal + rewardPool", async () => {
      await staking.connect(owner).notifyRewardAmount(PARSE("5000"));
      await staking.connect(alice).stake(PARSE("3000"));
      await staking.connect(bob).stake(PARSE("7000"));
      await time.increase(3 * 24 * 60 * 60);
      await staking.connect(alice).getReward();
      await time.increase(2 * 24 * 60 * 60);
      await staking.connect(bob).startCooldown(PARSE("3000"));
      await time.increase(6 * 24 * 60 * 60);
      await staking.connect(bob).withdraw();

      const bal = await token.balanceOf(await staking.getAddress());
      const reserved =
        (await staking.totalPrincipal()) + (await staking.rewardPoolBalance());
      expect(bal).to.be.gte(reserved);
    });

    it("splits rewards proportionally between two stakers", async () => {
      await staking.connect(alice).stake(PARSE("1000")); // 980 staked
      await staking.connect(bob).stake(PARSE("3000")); // 2940 staked
      await staking.connect(owner).notifyRewardAmount(PARSE("7000"));

      await time.increase(7 * 24 * 60 * 60);

      const aliceEarned = await staking.earned(alice.address);
      const bobEarned = await staking.earned(bob.address);

      // Ratio should be ~980 : 2940 = 1 : 3.
      const ratio = (bobEarned * 1000n) / aliceEarned;
      expect(ratio).to.be.closeTo(3000n, 50n); // within 5%
    });
  });

  describe("cooldown + withdrawal fee", () => {
    it("requires cooldown, recycles 3% to rewards and sends 0.5% to team wallet", async () => {
      await staking.connect(alice).stake(PARSE("10000")); // 9800 staked

      await staking.connect(alice).startCooldown(PARSE("9800"));
      await expect(staking.connect(alice).withdraw()).to.be.revertedWith(
        "Cooldown not finished",
      );

      await time.increase(5 * 24 * 60 * 60 + 1);

      const teamWallet = await staking.teamWallet();
      const poolBefore = await staking.rewardPoolBalance();
      const aliceBefore = await token.balanceOf(alice.address);
      const teamBefore = await token.balanceOf(teamWallet);

      await staking.connect(alice).withdraw();

      const aliceAfter = await token.balanceOf(alice.address);
      const teamAfter = await token.balanceOf(teamWallet);

      // 3% reward fee + 0.5% team fee on 9800 = 294 + 49 → user gets 9457
      expect(aliceAfter - aliceBefore).to.equal(PARSE("9457"));
      expect((await staking.rewardPoolBalance()) - poolBefore).to.equal(
        PARSE("294"),
      );
      expect(teamAfter - teamBefore).to.equal(PARSE("49"));
      expect(await staking.totalPrincipal()).to.equal(0);
    });

    it("team wallet defaults to the configured address and is updatable", async () => {
      expect(await staking.teamWallet()).to.equal(
        "0x137068Ef43370AcE59dB28acFdf1F6130Ef74396",
      );
      await staking.connect(owner).setTeamWallet(bob.address);
      expect(await staking.teamWallet()).to.equal(bob.address);
      await expect(
        staking.connect(owner).setTeamWallet(ethers.ZeroAddress),
      ).to.be.revertedWith("Zero wallet");
    });
  });

  describe("admin", () => {
    it("caps stake and withdrawal fees at 10%", async () => {
      await expect(staking.connect(owner).setStakeFee(1001)).to.be.revertedWith(
        "Max 10% fee",
      );
      await expect(
        staking.connect(owner).setWithdrawalFee(1001),
      ).to.be.revertedWith("Max 10% fee");
      await staking.connect(owner).setStakeFee(500);
      expect(await staking.stakeFee()).to.equal(500);
    });

    it("cannot rescue principal or reward tokens", async () => {
      await staking.connect(alice).stake(PARSE("1000"));
      await expect(
        staking
          .connect(owner)
          .recoverERC20(await token.getAddress(), PARSE("1"), owner.address),
      ).to.be.revertedWith("Exceeds unaccounted balance");
    });

    it("can rescue tokens accidentally sent (above reserved amount)", async () => {
      await staking.connect(alice).stake(PARSE("1000"));
      // Someone fat-fingers a transfer:
      await token
        .connect(bob)
        .transfer(await staking.getAddress(), PARSE("50"));
      await staking
        .connect(owner)
        .recoverERC20(await token.getAddress(), PARSE("50"), owner.address);
    });
  });
});
