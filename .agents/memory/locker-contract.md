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

- Frontend gates on `LOCKER_ADDRESS` (VITE_LOCKER_ADDRESS); unset => `/locker` shows a "launching soon" preview. Not deployed yet.
