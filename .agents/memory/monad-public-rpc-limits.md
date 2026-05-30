---
name: Monad public RPC limits
description: Constraints of the public Monad RPC (rpc.monad.xyz) that shape how api-server reads chain data
---

# Monad public RPC limits

The public Monad RPC (`https://rpc.monad.xyz`, QuickNode-backed) imposes two
hard limits that any server-side chain reading must respect:

1. **`eth_getLogs` span cap (~100 blocks)** — scan in ≤100-block windows.
2. **~50 requests/second rate cap, counted per JSON-RPC call.** HTTP/JSON-RPC
   batching does NOT help — each call inside a batch still counts. Exceeding it
   returns a `ContractFunctionExecutionError` / `RpcRequestError` with
   "50/second request limit reached".

**Why:** the leaderboard fired parallel `Promise.all` bursts — one balance read
per staker plus the indexer's getLogs fan-out (up to 50 windows at once) — which
instantly exceeded 50/sec and caused intermittent failed/empty leaderboard
builds in production (dev rarely tripped it because the dev DB has few stakers).

**How to apply:** pace the *start* of every RPC call through the shared
`withRpcLimit` limiter in `artifacts/api-server/src/lib/chain.ts` (tunable via
`RPC_MAX_RPS`, default 25). It is safe to await inside `Promise.all` — each entry
just queues for its slot, so concurrency stays unbounded but launch rate is
capped. Do not rely on viem's `batch` transport option to stay under the cap.
Retries (`retryCount`) bypass the limiter, so keep the base rate well under 50
to leave headroom for retry bursts.
