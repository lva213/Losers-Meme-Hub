# $LOSERS

The official site and on-chain backend for **$LOSERS**, a meme token on the [Monad](https://monad.xyz) blockchain. It bundles the marketing site, a staking dApp, a time-lock ("locker") dApp, docs, and a live stakers leaderboard into a single pnpm monorepo.

## What's inside

- **Landing page** — the public $LOSERS site (whataloser.net).
- **Staking dApp** — stake $LOSERS to earn yield, with a reward pool that is topped up trustlessly from a public [Sablier](https://sablier.com) stream (anyone can trigger the top-up — no team wallet required).
- **Locker dApp** — lock tokens for a fixed term.
- **Leaderboard** — a live ranking of stakers by staked amount with an estimated daily yield, backed by a background indexer.
- **Docs** — tokenomics, lore, and how everything works.
- **Smart contracts** — the staking, locker, and reward-streaming contracts (Solidity + Hardhat).

## Tech stack

- **Monorepo:** pnpm workspaces, Node.js 24, TypeScript 5.9
- **Frontend:** React + Vite, Tailwind, wagmi/viem (Monad mainnet, chain id `143`)
- **API:** Express 5
- **Database:** PostgreSQL + Drizzle ORM
- **API contract:** OpenAPI → generated React Query hooks + Zod schemas (Orval)
- **Contracts:** Solidity, Hardhat, Sablier Flow for reward streaming

## Repository layout

```
artifacts/
  losers/        # The $LOSERS website + dApps (React + Vite)
  api-server/    # Express API: leaderboard indexer, keeper, keeper status
  mockup-sandbox/# Internal component preview sandbox
contracts/       # Solidity contracts, tests, and deploy scripts (Hardhat)
lib/
  api-spec/      # OpenAPI source of truth (run codegen after edits)
  api-client-react/ # Generated React Query hooks
  api-zod/       # Generated Zod schemas
  db/            # Drizzle schema + migrations
  object-storage-web/
scripts/         # Shared utility scripts
```

## Getting started

```bash
# install dependencies (from the repo root)
pnpm install

# run the website
pnpm --filter @workspace/losers run dev

# run the API server (port 5000)
pnpm --filter @workspace/api-server run dev

# typecheck everything
pnpm run typecheck

# regenerate API hooks + Zod schemas after editing the OpenAPI spec
pnpm --filter @workspace/api-spec run codegen
```

### Smart contracts

```bash
# from the contracts/ directory
pnpm --filter @workspace/contracts run test     # run the contract test suite
```

## Environment variables

Secrets are **not** stored in this repo. When running outside of Replit, supply them as environment variables:

| Variable                      | Purpose                                    | Required                |
| ----------------------------- | ------------------------------------------ | ----------------------- |
| `DATABASE_URL`                | Postgres connection (leaderboard indexer)  | Yes (API server)        |
| `STREAMER_KEEPER_PRIVATE_KEY` | Gas wallet that pokes the reward streamers | Only to run the keeper  |
| `GIPHY_API_KEY`               | Giphy lookups                              | If that feature is used |
| `KEEPER_ALERT_WEBHOOK_URL`    | Slack/Discord alerts for keeper health     | Optional                |

> ⚠️ Never commit private keys, connection strings, or `.env` files. `STREAMER_KEEPER_PRIVATE_KEY` controls a wallet that pays gas — treat it like a password.

## How the on-chain pieces fit together

- The staking contract has no on-chain list of stakers, so a background indexer in `api-server` backfills `Staked` events into a Postgres roster and tracks its position with a cursor (resumes on restart). The leaderboard reads live balances and yields from chain at request time.
- The reward pool is funded by a public **Sablier** stream. A non-privileged keeper periodically "pokes" the streamer to forward funds into the pool — the call is permissionless and safe to call by anyone, so the rewards keep flowing even if the team goes away.
- On the Stake page, **Payout rate** is how fast rewards are paid out to stakers right now, while **Refill rate** is how fast the Sablier stream tops the pool back up — two different rates by design.

## License

No license is currently specified. All rights reserved unless a license file is added.
