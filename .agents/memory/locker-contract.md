---
name: Losers Locker contract design
description: Accepted Phase-1 tradeoffs and invariants for LosersTokenTimeLock
---

# LosersTokenTimeLock (Losers Locker)

- **Fee is trusted from the caller.** `createLock(token, amount, durationDays, feeAmount)` takes `feeAmount` (the 6% USD-value fee in $LOSERS) computed by the frontend. The contract does NOT price tokens on-chain (no Monad oracle for arbitrary meme tokens).
  **Why:** keeps it low-gas/oracle-free for Phase 1, per product spec.
  **Implication:** fee economics are unenforceable on-chain — a direct caller could pass a tiny fee. Phase-2 fix = signed backend quote / TWAP / trusted relayer before relying on it for real revenue.

- **Reward payout is capped at the owner-funded `rewardReserve`.** Locker rewards (`feePaid × tierRewardBps`) are paid on unlock only up to what the reserve holds; they NEVER touch locked principal. Underfunded reserve => partial/zero reward (deliberate, safe).

- **Custody invariant:** `lockedByToken[token]` tracks un-withdrawn principal per token; `recoverERC20` may only move balance MINUS (lockedByToken + rewardReserve for $LOSERS). This guard is the only thing preventing owner-drain of locked funds — never weaken it.

- Frontend gates on `LOCKER_ADDRESS` (VITE_LOCKER_ADDRESS); unset => `/locker` shows a "launching soon" preview.

- **Locker (and staking) are immutable** — plain `Ownable`, no proxy. New features = new contract deploy. The locker streamer's `locker` is `immutable` too, so a new locker needs its OWN streamer + Sablier stream.

- **Locker fee "rewards cut" is routed by setting `rewardsWallet` to the locker streamer** (NOT a separate fundRewards call). The reserve only grows via `fundRewards`, which the streamer's `poke()` calls after sweeping its full balance; the streamer can't divert the reward token (non-rescuable), so routed fees can only reach the reserve. Staking fee routing is hardcoded on-chain (5% pool / 0.5% team) and cannot be re-pointed.

- **Live admin wiring is intentional, NOT a misconfig:** the locker's `owner` == `rewardsWallet` == the locker *streamer* contract. A team admin EOA owns the streamer; the streamer owns the locker and forwards every onlyOwner locker call via `execOnLocker`. This is required so the permissionless `poke()` can sweep streamed $LOSERS into `rewardReserve` through the onlyOwner `fundRewards`. Do NOT "fix" owner==streamer.
- **Custody guard makes principal owner-proof:** even the owner cannot pull locked principal or the $LOSERS reward reserve (`recoverERC20` subtracts `lockedByToken[token]` + (for $LOSERS) `rewardReserve`). `unlock` at maturity returns the full snapshot `lock.amount` and is owner-of-lock gated, not contract-owner gated — so a depositor recovers 100% regardless of admin. Early-unlock penalty uses the LIVE `earlyUnlockPenaltyBps` (not snapshotted at lock time).
- **LosersTokenTimeLockV2** adds `earlyUnlock(lockId)` (pre-maturity only): forfeits accrued reward, takes `earlyUnlockPenaltyBps` (default 2000=20%) of principal **in the LOCKED token**, split by `penaltyRewardShareBps` (default 5000 → 10% rewardsWallet / 10% teamWallet). Reserve untouched on early exit. The locker is multi-token, so for non-$LOSERS locks the penalty's "rewards" cut sits at rewardsWallet (recoverable), not auto-converted to reserve. Deploy via `deploy-locker-v2`, then a v2-bound streamer (`LOCKER_ADDRESS` override on `deploy-locker-streamer`).
