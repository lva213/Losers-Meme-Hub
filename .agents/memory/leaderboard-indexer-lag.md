---
name: Leaderboard indexer lag / staker count correctness
description: Why the stakers leaderboard can show too few wallets, how to detect it, and the background-loop fix.
---

# Leaderboard shows too few stakers → the event indexer cursor is behind

The `stakers` roster is built by scanning `Staked` events; live balances are read
fresh per request. If the cursor (`indexer_state.last_block`) hasn't reached a
wallet's stake block, that wallet is invisible on the leaderboard even though its
stake is real on-chain.

**Detection (definitive):** compare the sum of displayed `amountStaked` against
on-chain `totalStaked()`. If the sum is LESS than `totalStaked`, the cursor is
lagging and stakers are missing. (Wallets whose balance is 0 — they unstaked —
correctly drop off; that's not a bug.)

**Root cause of drift:** the original design advanced the cursor only on
cache-missed `GET /api/leaderboard` requests (≤ once per 15s cache TTL, and only
when traffic exists). Monad blocks are fast and the site is low-traffic, so the
cursor fell ~780k blocks behind the head and missed recently-staked wallets.

**Fix:** a background loop (`startIndexerLoop` in `indexer.ts`, started at server
boot, every `INDEXER_INTERVAL_MS` ms, default 2000) keeps advancing the cursor
whenever the process is awake, independent of traffic. Request-driven advance is
kept as a complement.

**Backfill speed is RPC-bound, not CPU-bound:** the hard floor is the ~25 req/s
shared rate limiter (`withRpcLimit`) × one `getLogs` per 100-block window. Closing
a ~780k-block gap = ~7.8k windows ≈ 5 min of uptime. Raising `WINDOWS_PER_CALL`
doesn't help — the rate limiter is the bottleneck. Raising `RPC_MAX_RPS` above ~50
risks tripping the public-RPC cap.

**Deployment implication:** on Autoscale the loop freezes between requests, so a
near-zero-traffic site can still drift. For an always-current leaderboard, deploy
api-server as a Reserved VM (always-on). **Why:** correctness of the staker count
depends on the cursor staying near head, which only a continuously-awake process
guarantees.
