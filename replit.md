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
- Staker discovery runs two ways: (1) a background loop (`startIndexerLoop` in `indexer.ts`, started at server boot, every `INDEXER_INTERVAL_MS` ms, default 2000) that keeps advancing the cursor whenever the process is awake, and (2) a request-driven advance on each cache-missed `GET /api/leaderboard`. The background loop is what keeps the roster current — the request-driven advance alone (≤ once per 15s cache TTL, only when traffic exists) drifts far behind Monad's fast blocks on a low-traffic site, hiding newly-staked wallets. Live balances are always read fresh, so existing stakers are never stale; only brand-new stakers wait for the cursor to reach their block.
- `GET /api/leaderboard` is cached in-memory (~15s TTL) with single-flight dedup so concurrent visitors don't each trigger a full chain read.
- Wallet links open to `https://monadexplorer.com/address/{addr}` (user choice).
- The reward-funding keeper (`artifacts/api-server/src/keeper.ts`) pokes TWO independent Sablier forwarders each cycle: the staking streamer (`STREAMER_ADDRESS`, label `staking`) and the locker streamer (`LOCKER_STREAMER_ADDRESS`, label `locker`). Either can be unset; a missing/failing target never blocks the other (per-target state + try/catch), and the same keeper key pays gas for both. It tracks per-target in-memory cycle history and runs a health-check loop that emits a log-based alert (`logger.error` when stalled, `logger.warn` when a reward period is about to lapse while the stream still has funds to forward). The same snapshot is served at `GET /api/keeper/status` — top-level fields mirror the staking target for backward compat, with `lockerStreamerAddress` and a per-target `targets[]` array for the full picture. The period-lapse warning is staking-only (the locker reserve has no on-chain period). Overall status is the worst-of all targets. Tunables: `KEEPER_STALE_MULTIPLIER` (default 3), `KEEPER_PERIOD_LAPSE_WARNING_MS` (default 24h).
- The health-check loop also pushes alerts to an optional chat webhook (`KEEPER_ALERT_WEBHOOK_URL`, a Slack/Discord incoming webhook URL) on status _transitions_ only — it fires once when the keeper enters `warning`/`stalled` and once on recovery back to `ok`/`disabled`, deduped via an in-memory `lastNotifiedStatus` so each health tick doesn't re-spam. The payload includes both `text` (Slack) and `content` (Discord) so one URL works for either. Unset = log-only (no-op with a clear log). Posts are best-effort (10s timeout, failures logged and swallowed) so a flaky webhook never breaks the health loop.
- On top of the one-shot transition alerts, the keeper re-sends a reminder ping to the same webhook while it stays in an alerting state (`warning`/`stalled`), so a stall that persists for hours doesn't vanish after a single scrolled-past message. The reminder fires at most once per `KEEPER_REALERT_INTERVAL_MS` (default 3h) and reports how long the keeper has been continuously unhealthy. `unhealthySince` is anchored at the first entry from a healthy state (so a `warning`→`stalled` escalation reports total duration, not just time since the escalation) and both it and `lastAlertSentAt` reset on recovery. Reminders can only land on a health-check tick, so the effective floor is `HEALTH_CHECK_INTERVAL_MS`.

## Product

- $LOSERS meme token site on Monad: landing page, staking dApp, docs, and a live stakers leaderboard (ranked by staked amount with estimated daily yield, wallets link to MonadExplorer).

## User preferences

_Populate as you build — explicit user instructions worth remembering across sessions._

## Gotchas

- The leaderboard indexer advances via a background loop while the process is awake, plus a request-driven nudge. Concurrent/multi-instance runs are safe (idempotent upserts + cursor; worst case is redundant re-scans, never data loss). On an always-on (Reserved VM) deployment the cursor stays at the chain head. On Autoscale, the loop only runs while an instance is serving and freezes between requests, so on a very low-traffic site the cursor can still drift behind and miss brand-new stakers until the next visit — if the leaderboard must always be current, deploy api-server as a Reserved VM. (Symptom of a lagging cursor: the sum of displayed staked amounts is less than on-chain `totalStaked`.)
- On a fresh DB (e.g. production's separate database), the indexer backfills from the staking deploy block (`77502304`) in 5000-block chunks driven by the background loop (and cache-missed requests) — full backfill is bounded by the ~25 req/s RPC cap, so it takes a few minutes of uptime to fully populate (≈5 min per ~780k blocks of gap). The leaderboard's displayed amounts only equal on-chain `totalStaked` once the cursor has caught up.
- After editing `lib/api-spec/openapi.yaml`, always run `pnpm --filter @workspace/api-spec run codegen` before relying on generated hooks/schemas.

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
