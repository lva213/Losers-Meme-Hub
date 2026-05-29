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
- The leaderboard endpoint reads live `balances`/`totalStaked`/`rewardRate`/`periodFinish` from chain at request time and computes `dailyYield = rewardRate * 86400 * balance / totalStaked` (only while `now < periodFinish`). Denominator is `totalStaked` (matches the contract's `rewardPerToken`).
- `GET /api/leaderboard` is cached in-memory (~15s TTL) with single-flight dedup so concurrent visitors don't each trigger a full chain read.
- Wallet links open to `https://monadexplorer.com/address/{addr}` (user choice).

## Product

- $LOSERS meme token site on Monad: landing page, staking dApp, docs, and a live stakers leaderboard (ranked by staked amount with estimated daily yield, wallets link to MonadExplorer).

## User preferences

_Populate as you build — explicit user instructions worth remembering across sessions._

## Gotchas

- The leaderboard indexer must run as a single always-on instance. Deploy api-server as a Reserved VM (not Autoscale) — Autoscale can run multiple instances (duplicate/competing indexers) and scales to zero (indexer stops).
- On a fresh DB, the indexer backfills from the staking deploy block (`77502304`, ~226k blocks) in 100-block windows; it takes ~90s to catch up before the leaderboard fully populates.
- After editing `lib/api-spec/openapi.yaml`, always run `pnpm --filter @workspace/api-spec run codegen` before relying on generated hooks/schemas.

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
