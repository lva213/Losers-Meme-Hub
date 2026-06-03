---
name: Locker $LOSERS fee must not round-trip through the price feed
description: Why the locker fee for a $LOSERS lock is computed directly from principal wei, not via two price queries
---

# Locker fee pricing rule

For a **$LOSERS-denominated lock**, the fee is definitionally `principal * LOCK_FEE_BPS / 10_000` (6%) in the same token. Compute `feeWei` with **exact integer math off `amountWei`** — never `amountNum * tokenPrice * FEE_RATE / losersPrice`.

**Why:** The fee used to be `usdValue(tokenPrice) * FEE_RATE / losersPrice`, where `tokenPrice = useTokenPrice(confirmedAddress)` and `losersPrice = useTokenPrice(TOKEN_ADDRESS)` are **two independent React Query subscriptions**. For a $LOSERS lock they should be identical and cancel, but any momentary divergence (stale cache, mid-flight refetch during a price move — the token was volatile near launch) makes `tokenPrice != losersPrice`. A user locking 100M hit `tokenPrice ≈ 0.5 × losersPrice`, so the fee came out to exactly 3M instead of 6M (MetaMask showed pulling 103M, not 106M).

**How to apply:** Keep the price round-trip only for *non-$LOSERS* tokens (where converting the locked token's USD value into $LOSERS genuinely needs prices). The fee feeds `needLosersApproval`, balance checks, the approve amount, and the `createLock` arg — all derive from `feeWei`, so fixing `feeWei` fixes them all. The contract trusts the caller-supplied `feeAmount` (off-chain priced, only `require(feeAmount > 0)`), so frontend fee correctness is the only guard — get it exact.
