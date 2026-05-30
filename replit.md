# [Project name]

_Replace the heading above with the project's name, and this line with one sentence describing what this app does for users._

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 5000)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required env: `DATABASE_URL` — Postgres connection string

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5
- DB: PostgreSQL + Drizzle ORM
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (CJS bundle)

## Where things live

- API contract source of truth: `lib/api-spec/openapi.yaml` (run codegen after edits)
- DB schema: `lib/db/src/schema/` (one table per file, re-exported from `index.ts`)
- Staking leaderboard backend: `artifacts/api-server/src/indexer.ts` (event indexer) + `routes/leaderboard.ts` (serving) + `lib/chain.ts` (viem client, staking address/ABI, deploy block)
- Leaderboard frontend: `artifacts/losers/src/pages/leaderboard.tsx` (route `/leaderboard`)
- On-chain config (token/staking addresses, chains): `artifacts/losers/src/lib/contracts.ts`, `lib/wagmi.ts`

## Architecture decisions

- The staking contract has no on-chain enumeration of stakers, so a background indexer in api-server backfills `Staked` events into a Postgres `stakers` roster and tracks a cursor in `indexer_state` (resumes on restart).
- Monad public RPC caps `eth_getLogs` at ~100 blocks, so the indexer scans in 100-block windows.
- The Monad public RPC also enforces a ~50 requests/second cap and counts each JSON-RPC call individually (HTTP batching does not help). All chain reads (leaderboard balances + indexer `getLogs`) are paced through a shared rate limiter (`withRpcLimit` in `lib/chain.ts`, tunable via `RPC_MAX_RPS`, default 25) so parallel fan-outs never trip the cap.
- The leaderboard endpoint reads live `balances`/`totalStaked`/`rewardRate`/`periodFinish` from chain at request time and computes `dailyYield = rewardRate * 86400 * balance / totalStaked` (only while `now < periodFinish`). Denominator is `totalStaked` (matches the contract's `rewardPerToken`).
- Staker discovery is request-driven: `GET /api/leaderboard` advances the event indexer by a bounded budget on each (cache-missed) request, so it works on Autoscale (which freezes between requests) with no always-on worker. Live balances are always read fresh, so existing stakers are never stale; only brand-new stakers wait for the cursor to reach their block.
- `GET /api/leaderboard` is cached in-memory (~15s TTL) with single-flight dedup so concurrent visitors don't each trigger a full chain read.
- Wallet links open to `https://monadexplorer.com/address/{addr}` (user choice).

## Product

- $LOSERS meme token site on Monad: landing page, staking dApp, docs, and a live stakers leaderboard (ranked by staked amount with estimated daily yield, wallets link to MonadExplorer).

## User preferences

_Populate as you build — explicit user instructions worth remembering across sessions._

## Gotchas

- The leaderboard indexer is request-driven, so api-server runs fine on Autoscale (the default). No always-on worker is required. Concurrent/multi-instance runs are safe (idempotent upserts + cursor; worst case is redundant re-scans, never data loss).
- On a fresh DB (e.g. production's separate database), the indexer backfills from the staking deploy block (`77502304`, ~226k blocks) in 5000-block chunks per cache-missed request — it takes several minutes of site visits to fully populate. Existing stakers still show correct live amounts during this window.
- After editing `lib/api-spec/openapi.yaml`, always run `pnpm --filter @workspace/api-spec run codegen` before relying on generated hooks/schemas.

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
