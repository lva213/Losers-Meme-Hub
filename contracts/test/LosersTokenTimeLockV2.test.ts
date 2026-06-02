import { expect } from "chai";
import { ethers } from "hardhat";
import {
  LosersTokenTimeLockV2,
  MockERC20,
  MockFeeToken,
} from "../typechain-types";

const PARSE = (n: string) => ethers.parseEther(n);
const DAY = 24 * 60 * 60;

describe("LosersTokenTimeLockV2", () => {
  let losers: MockERC20;
  let locked: MockERC20;
  let lock: LosersTokenTimeLockV2;
  let owner: any, team: any, rewards: any, user: any, outsider: any;

  beforeEach(async () => {
    [owner, team, rewards, user, outsider] = await ethers.getSigners();

    const Token = await ethers.getContractFactory("MockERC20");
    losers = (await Token.deploy("Losers", "LOSE")) as unknown as MockERC20;
    locked = (await Token.deploy("MemeCoin", "MEME")) as unknown as MockERC20;

    const Lock = await ethers.getContractFactory("LosersTokenTimeLockV2");
    lock = (await Lock.deploy(
      await losers.getAddress(),
      team.address,
      rewards.address,
    )) as unknown as LosersTokenTimeLockV2;

    // Fund the user with both fee ($LOSERS) and lockable tokens.
    await losers.mint(user.address, PARSE("1000000"));
    await locked.mint(user.address, PARSE("1000000"));
    await losers
      .connect(user)
      .approve(await lock.getAddress(), ethers.MaxUint256);
    await locked
      .connect(user)
      .approve(await lock.getAddress(), ethers.MaxUint256);

    // Fund the owner so it can seed the reward reserve.
    await losers.mint(owner.address, PARSE("1000000"));
    await losers
      .connect(owner)
      .approve(await lock.getAddress(), ethers.MaxUint256);
  });

  async function createLock(
    amount = PARSE("1000"),
    durationDays = 30,
    fee = PARSE("60"),
  ) {
    const tx = await lock
      .connect(user)
      .createLock(await locked.getAddress(), amount, durationDays, fee);
    await tx.wait();
    return (await lock.locksCount()) - 1n;
  }

  describe("createLock (mirrors v1)", () => {
    it("splits the fee 50/50, custodies the token, and accrues the reward", async () => {
      const id = await createLock(PARSE("1000"), 30, PARSE("60"));

      // Fee split: 50% to rewards, 50% to team.
      expect(await losers.balanceOf(rewards.address)).to.equal(PARSE("30"));
      expect(await losers.balanceOf(team.address)).to.equal(PARSE("30"));

      // Principal custodied.
      expect(await locked.balanceOf(await lock.getAddress())).to.equal(
        PARSE("1000"),
      );
      expect(await lock.lockedByToken(await locked.getAddress())).to.equal(
        PARSE("1000"),
      );

      // Reward accrued at the 30d tier (0.25x of fee).
      const stored = await lock.getLock(id);
      expect(stored.rewardEarned).to.equal(PARSE("15"));
      expect(await lock.activeLocks()).to.equal(1n);
    });
  });

  describe("unlock (matured, mirrors v1)", () => {
    it("returns principal and pays the reward from the reserve", async () => {
      const id = await createLock(PARSE("1000"), 30, PARSE("60"));
      await lock.connect(owner).fundRewards(PARSE("100"));

      await ethers.provider.send("evm_increaseTime", [30 * DAY + 1]);
      await ethers.provider.send("evm_mine", []);

      const before = await locked.balanceOf(user.address);
      const reserveBefore = await lock.rewardReserve();
      await lock.connect(user).unlock(id);

      expect((await locked.balanceOf(user.address)) - before).to.equal(
        PARSE("1000"),
      );
      // Reward of 15 paid out of the reserve.
      expect(reserveBefore - (await lock.rewardReserve())).to.equal(
        PARSE("15"),
      );
      expect(await lock.activeLocks()).to.equal(0n);
    });

    it("rejects unlocking before maturity", async () => {
      const id = await createLock();
      await expect(lock.connect(user).unlock(id)).to.be.revertedWith(
        "Still locked",
      );
    });
  });

  describe("earlyUnlock", () => {
    it("returns 80%, splits the 20% penalty 50/50, and forfeits the reward", async () => {
      const id = await createLock(PARSE("1000"), 30, PARSE("60"));
      await lock.connect(owner).fundRewards(PARSE("100"));

      const userBefore = await locked.balanceOf(user.address);
      const rewardsBefore = await locked.balanceOf(rewards.address);
      const teamBefore = await locked.balanceOf(team.address);
      const reserveBefore = await lock.rewardReserve();
      const loserBefore = await losers.balanceOf(user.address);

      await expect(lock.connect(user).earlyUnlock(id))
        .to.emit(lock, "LockEarlyUnlocked")
        .withArgs(
          id,
          user.address,
          await locked.getAddress(),
          PARSE("1000"),
          PARSE("200"),
          PARSE("800"),
        );

      // Owner gets 80% of principal back (in the locked token).
      expect((await locked.balanceOf(user.address)) - userBefore).to.equal(
        PARSE("800"),
      );
      // Penalty split 10% + 10% of principal, in the LOCKED token.
      expect(
        (await locked.balanceOf(rewards.address)) - rewardsBefore,
      ).to.equal(PARSE("100"));
      expect((await locked.balanceOf(team.address)) - teamBefore).to.equal(
        PARSE("100"),
      );
      // No $LOSERS reward paid; reserve untouched.
      expect(await losers.balanceOf(user.address)).to.equal(loserBefore);
      expect(await lock.rewardReserve()).to.equal(reserveBefore);

      // Bookkeeping.
      expect(await lock.activeLocks()).to.equal(0n);
      expect(await lock.lockedByToken(await locked.getAddress())).to.equal(0n);
      expect(await lock.totalPenaltiesCollected()).to.equal(PARSE("200"));
      expect(await lock.totalRewardsPaid()).to.equal(0n);
    });

    it("earlyUnlockQuote previews the penalty and returned amount", async () => {
      const id = await createLock(PARSE("1000"), 30, PARSE("60"));
      const [penalty, returned] = await lock.earlyUnlockQuote(id);
      expect(penalty).to.equal(PARSE("200"));
      expect(returned).to.equal(PARSE("800"));
    });

    it("reverts once the lock has matured (use unlock instead)", async () => {
      const id = await createLock();
      await ethers.provider.send("evm_increaseTime", [30 * DAY + 1]);
      await ethers.provider.send("evm_mine", []);
      await expect(lock.connect(user).earlyUnlock(id)).to.be.revertedWith(
        "Matured: use unlock",
      );
    });

    it("only the lock owner can early unlock", async () => {
      const id = await createLock();
      await expect(lock.connect(outsider).earlyUnlock(id)).to.be.revertedWith(
        "Not lock owner",
      );
    });

    it("cannot early unlock twice", async () => {
      const id = await createLock();
      await lock.connect(user).earlyUnlock(id);
      await expect(lock.connect(user).earlyUnlock(id)).to.be.revertedWith(
        "Already unlocked",
      );
    });

    it("honors a custom penalty rate and penalty split", async () => {
      // 50% penalty, all of it to the rewards wallet.
      await lock.connect(owner).setEarlyUnlockPenalty(5_000);
      await lock.connect(owner).setPenaltyRewardShare(10_000);

      const id = await createLock(PARSE("1000"), 30, PARSE("60"));
      const userBefore = await locked.balanceOf(user.address);
      const rewardsBefore = await locked.balanceOf(rewards.address);
      const teamBefore = await locked.balanceOf(team.address);

      await lock.connect(user).earlyUnlock(id);

      expect((await locked.balanceOf(user.address)) - userBefore).to.equal(
        PARSE("500"),
      );
      expect(
        (await locked.balanceOf(rewards.address)) - rewardsBefore,
      ).to.equal(PARSE("500"));
      expect((await locked.balanceOf(team.address)) - teamBefore).to.equal(0n);
    });

    it("supports a zero penalty (full principal returned)", async () => {
      await lock.connect(owner).setEarlyUnlockPenalty(0);
      const id = await createLock(PARSE("1000"), 30, PARSE("60"));
      const userBefore = await locked.balanceOf(user.address);
      await lock.connect(user).earlyUnlock(id);
      expect((await locked.balanceOf(user.address)) - userBefore).to.equal(
        PARSE("1000"),
      );
      expect(await lock.totalPenaltiesCollected()).to.equal(0n);
    });
  });

  describe("owner config", () => {
    it("rejects a penalty over 100%", async () => {
      await expect(
        lock.connect(owner).setEarlyUnlockPenalty(10_001),
      ).to.be.revertedWith("Over 100%");
    });

    it("rejects a penalty share over 100%", async () => {
      await expect(
        lock.connect(owner).setPenaltyRewardShare(10_001),
      ).to.be.revertedWith("Over 100%");
    });

    it("blocks non-owners from changing penalty config", async () => {
      await expect(lock.connect(outsider).setEarlyUnlockPenalty(1000)).to.be
        .reverted;
      await expect(lock.connect(outsider).setPenaltyRewardShare(1000)).to.be
        .reverted;
    });

    it("emits events on penalty config changes", async () => {
      await expect(lock.connect(owner).setEarlyUnlockPenalty(1_500))
        .to.emit(lock, "EarlyUnlockPenaltyUpdated")
        .withArgs(1_500);
      await expect(lock.connect(owner).setPenaltyRewardShare(2_500))
        .to.emit(lock, "PenaltyRewardShareUpdated")
        .withArgs(2_500);
    });
  });

  describe("edge cases", () => {
    it("reverts earlyUnlock at exactly the maturity timestamp (use unlock)", async () => {
      const id = await createLock(PARSE("1000"), 30, PARSE("60"));
      const stored = await lock.getLock(id);
      await ethers.provider.send("evm_setNextBlockTimestamp", [
        Number(stored.unlockTime),
      ]);
      await expect(lock.connect(user).earlyUnlock(id)).to.be.revertedWith(
        "Matured: use unlock",
      );
    });

    it("keeps reserve/custody separate when $LOSERS itself is the locked token", async () => {
      await lock.connect(owner).fundRewards(PARSE("100"));
      const tx = await lock
        .connect(user)
        .createLock(await losers.getAddress(), PARSE("1000"), 30, PARSE("60"));
      await tx.wait();
      const id = (await lock.locksCount()) - 1n;

      // Contract holds reserve (100) + locked principal (1000) in $LOSERS.
      expect(await lock.lockedByToken(await losers.getAddress())).to.equal(
        PARSE("1000"),
      );
      expect(await losers.balanceOf(await lock.getAddress())).to.equal(
        PARSE("1100"),
      );
      // Nothing is "free" — recoverERC20 cannot touch reserve or principal.
      await expect(
        lock
          .connect(owner)
          .recoverERC20(await losers.getAddress(), 1n, owner.address),
      ).to.be.revertedWith("Exceeds free balance");

      const rewardsBefore = await losers.balanceOf(rewards.address);
      const teamBefore = await losers.balanceOf(team.address);
      await lock.connect(user).earlyUnlock(id);

      // Penalty (in $LOSERS) routed 10%/10%; reserve untouched.
      expect(
        (await losers.balanceOf(rewards.address)) - rewardsBefore,
      ).to.equal(PARSE("100"));
      expect((await losers.balanceOf(team.address)) - teamBefore).to.equal(
        PARSE("100"),
      );
      expect(await lock.rewardReserve()).to.equal(PARSE("100"));
      expect(await lock.lockedByToken(await losers.getAddress())).to.equal(0n);
      // Only the reserve remains on the contract.
      expect(await losers.balanceOf(await lock.getAddress())).to.equal(
        PARSE("100"),
      );
    });

    it("handles a fee-on-transfer locked token through create + earlyUnlock", async () => {
      const FoT = await ethers.getContractFactory("MockFeeToken");
      const fot = (await FoT.deploy(
        "FeeMeme",
        "FMEME",
        1_000,
      )) as unknown as MockFeeToken; // 10% transfer tax
      await fot.mint(user.address, PARSE("100000"));
      await fot
        .connect(user)
        .approve(await lock.getAddress(), ethers.MaxUint256);

      // Lock 1000; 10% inbound tax => 900 actually custodied.
      const tx = await lock
        .connect(user)
        .createLock(await fot.getAddress(), PARSE("1000"), 30, PARSE("60"));
      await tx.wait();
      const id = (await lock.locksCount()) - 1n;
      expect(await lock.lockedByToken(await fot.getAddress())).to.equal(
        PARSE("900"),
      );

      const userBefore = await fot.balanceOf(user.address);
      const rewardsBefore = await fot.balanceOf(rewards.address);
      const teamBefore = await fot.balanceOf(team.address);
      await lock.connect(user).earlyUnlock(id);

      // Penalty = 20% of 900 = 180 (rewards 90 / team 90); returned 720.
      // Each outbound transfer is taxed another 10% on the way out.
      expect((await fot.balanceOf(user.address)) - userBefore).to.equal(
        PARSE("648"),
      ); // 720 * 0.9
      expect((await fot.balanceOf(rewards.address)) - rewardsBefore).to.equal(
        PARSE("81"),
      ); // 90 * 0.9
      expect((await fot.balanceOf(team.address)) - teamBefore).to.equal(
        PARSE("81"),
      );
      // Contract fully drained of the locked token; bookkeeping cleared.
      expect(await fot.balanceOf(await lock.getAddress())).to.equal(0n);
      expect(await lock.lockedByToken(await fot.getAddress())).to.equal(0n);
      expect(await lock.activeLocks()).to.equal(0n);
    });
  });

  describe("recoverERC20 never touches locked principal or reserve", () => {
    it("blocks recovering locked principal", async () => {
      await createLock(PARSE("1000"), 30, PARSE("60"));
      // Contract holds exactly 1000 locked MEME; nothing free.
      await expect(
        lock
          .connect(owner)
          .recoverERC20(await locked.getAddress(), 1n, owner.address),
      ).to.be.revertedWith("Exceeds free balance");
    });

    it("lets the owner recover a true surplus", async () => {
      await createLock(PARSE("1000"), 30, PARSE("60"));
      // Send stray MEME on top of the locked principal.
      await locked.connect(user).transfer(await lock.getAddress(), PARSE("5"));
      await lock
        .connect(owner)
        .recoverERC20(await locked.getAddress(), PARSE("5"), owner.address);
      expect(await locked.balanceOf(owner.address)).to.equal(PARSE("5"));
    });
  });
});
