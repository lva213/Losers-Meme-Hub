---
name: Locker fee looks like 3% in MetaMask but is 6% on-chain
description: Why a $LOSERS lock shows a "3M" line in MetaMask when the fee is actually 6% — it's the fee split, not an undercharge
---

# "MetaMask only charged 3M" on a 100M $LOSERS lock is NOT a bug

The locker's 6% fee (`LOCK_FEE_BPS=600`) is split 3% + 3% inside `createLock`:
`LOCK_FEE_REWARDS_BPS=300` (→ rewards pool) and `LOCK_FEE_TEAM_BPS=300` (→ team wallet).
So a 100M lock pays 6M total fee = 3M to rewards + 3M to team. MetaMask's tx
simulation shows the two transfers as separate legs, and a user reading one leg
sees "3M" and concludes they were undercharged.

**Ground truth is always on-chain `getLock(id).feePaid`.** For the first real
100M lock it recorded `feePaid = 6,000,000` (6%) and `rewardEarned = 18,000,000`
(= 6M × 3 for the 365-day tier), confirming the 6M basis. Verified via
`GET /api/locks` (api-server reads the locker on-chain).

**Why:** a long detour assumed a stale cached frontend bundle was charging 3%.
It was not — the deployed bundle computes `feeWei = amountWei*600/10000n` (6%)
for $LOSERS via the `isLosersToken` direct path (no price round-trip), and the
chain confirms 6M. The 3M was only ever one leg of the split.

**How to apply:** if a user reports a wrong locker fee, read on-chain `feePaid`
FIRST (`/api/locks` or `getLock`) before touching code. Display vs MetaMask
"discrepancy" for the same token in one render is impossible in the current code —
`feeLosers` (display) and `feeWei` (tx) are computed together from the same inputs.
