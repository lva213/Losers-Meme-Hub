# Sablier Reward Streamer — Funding Flow Runbook

Operational runbook for the trustless auto-funding path: a Sablier Flow stream →
`LosersRewardStreamer` → `LosersStaking` reward pool, topped up by a permissionless
keeper. **Run the full sequence on Monad testnet first, then repeat on mainnet.**

> Every step below is a **gated owner action** — it spends gas from the deployer
> key and hands real control around. Do NOT automate these; run each one
> deliberately and verify its output before moving on.

---

## Prerequisites (per network)

- `DEPLOYER_PRIVATE_KEY` — owner key with native MON for gas. On **testnet** it must
  also currently own the testnet `LosersStaking` you point at.
- A deployed **staking** contract + **$LOSERS token** for that network
  (`STAKING_ADDRESS`, `LOSERS_TOKEN_ADDRESS`). Mainnet defaults are baked into the
  scripts; for testnet export the testnet addresses.
- A live **Sablier Flow** contract for that network (`SABLIER_FLOW_ADDRESS`).
  **Reality check (verified on-chain, see `STREAMER_TESTNET_VERIFICATION.md`):**
  Sablier's only canonical Monad deployment is **Flow v1.1.0 on testnet**
  (`0xF59b5D34205718Fc18dCA35d7C4Fb9d6F14F077d`), and that address was **wiped by
  a Monad testnet reset** — it has no code today. There is **no Monad mainnet
  Flow** in `sablier-labs/deployments`. The `verify-streamer:testnet` script
  therefore **deploys the genuine Sablier Flow v1.1.0 artifact itself** (vendored
  under `scripts/sablier-artifacts/`) unless `SABLIER_FLOW_ADDRESS` points at a
  live instance. Always confirm a real, code-bearing Flow address before a run.
- For the keeper: `STREAMER_KEEPER_PRIVATE_KEY` (any funded key — it has no
  privileges beyond paying gas for `poke()`).

---

## Sequence (identical for testnet and mainnet — swap `:testnet`/`:mainnet`)

### 1. Deploy the streamer (stream id unset)

```bash
cd contracts
STREAM_ID=0 \
  STAKING_ADDRESS=<staking> LOSERS_TOKEN_ADDRESS=<token> SABLIER_FLOW_ADDRESS=<flow> \
  pnpm run deploy-streamer:testnet
```

Record the printed **streamer address**. (Deploying with `STREAM_ID=0` lets you
create the stream pointing at this address first, then wire it up.)

### 2. Create the Sablier Flow stream

Create a Flow stream on the target network with:
- `sender`    = your team wallet (keeps the right to pause/top up)
- `recipient` = **the streamer address from step 1**
- `token`     = $LOSERS
- a per-second rate = your reward budget ÷ duration

Record the **stream id**.

### 3. Point the streamer at the stream

```bash
STREAMER_ADDRESS=<streamer> STREAM_ID=<id> \
  pnpm run set-stream-id:testnet
```

### 4. Hand staking ownership to the streamer

> The streamer must own staking to call `notifyRewardAmount`. Escape hatch:
> `transferStakingOwnership` (or run this script again with `TO=<wallet>`).

```bash
STREAMER_ADDRESS=<streamer> STAKING_ADDRESS=<staking> \
  pnpm run transfer-staking-ownership:testnet
```

### 5. Run the keeper and observe a top-up

Configure the api-server keeper (env): `STREAMER_ADDRESS=<streamer>`,
`STREAMER_KEEPER_PRIVATE_KEY=<key>`, optionally `KEEPER_POKE_VALUE_WEI=<fee>` if
the stream charges a non-zero withdraw fee, and a short `KEEPER_INTERVAL_MS`
(e.g. `60000`) for the test. The keeper simulates `poke()` first and only sends a
tx when it would forward `> 0`.

Confirm success by watching `LosersStaking.rewardPoolBalance()` increase (and a
`ToppedUp` event from the streamer / `RewardAdded` from staking). You can also
poke manually once to verify before relying on the loop.

---

## Verification before mainnet

- Local mechanical dry-run of this exact sequence is covered by
  `test/StreamerFundingFlow.test.ts` (deploy → set-stream-id → transfer-ownership
  → keeper simulate/poke → pool increases), plus the unit tests in
  `test/LosersRewardStreamer.test.ts`. Run `pnpm --filter @workspace/contracts test`.
- **Real on-chain testnet rehearsal: DONE.** `pnpm --filter @workspace/contracts
  run verify-streamer:testnet` ran the full sequence against a genuine Sablier
  Flow v1.1.0 on Monad testnet; `rewardPoolBalance` rose 200 → 1100 tLOSE. Full
  addresses + tx hashes are in `STREAMER_TESTNET_VERIFICATION.md`.
- On testnet, the **pass criterion is the same**: after step 5, the staking
  reward pool balance went up by the streamed amount and the streamer holds 0
  $LOSERS afterward.

## Gotchas

- **Flow streams are sender-pausable** (not irrevocable). "Auto-funded" ≠
  "irrevocably funded" — disclose to holders.
- **Flow version differs by network.** Monad testnet runs Flow **v1.1.0**, which
  has **no native withdraw fee** (no `calculateMinFeeWei`), `createAndDeposit`
  with no `startTime`, and `withdrawMax` returning two values. The streamer is now
  version-tolerant: it resolves the fee via a low-level staticcall and treats an
  absent function as a zero fee, and declares a single `withdrawMax` return word.
  On a **fee-bearing** Flow version, if the min fee > 0 either pre-fund the
  streamer with native MON or set `KEEPER_POKE_VALUE_WEI`; otherwise the pull
  skips gracefully (forwards 0) instead of reverting.
- **There is no public Sablier Flow on the current Monad testnet OR mainnet.**
  The testnet v1.1.0 was wiped by a chain reset; mainnet has none in the canonical
  repo. The verify script self-deploys the genuine v1.1.0 artifact for testnet.
  Do not assume `SABLIER_FLOW_ADDRESS` points at a live contract — verify code
  exists at the address first.
- The reward token can never be rescued out of the streamer (`rescueERC20` rejects
  it); it can only ever leave via `poke()` → staking pool. Keep it that way.

---

## Mainnet cutover

> **BLOCKER:** there is no Sablier Flow on Monad mainnet in the canonical
> `sablier-labs/deployments` repo. Before cutover you must confirm an official
> Monad-mainnet Flow address **and its version** (fee behavior differs), or
> decide to self-deploy the genuine Flow artifact on mainnet (a separate, gated
> decision). Re-run the verification against the exact mainnet Flow version.

Repeat steps 1–5 with `:mainnet` and the baked-in mainnet defaults (override only
`SABLIER_FLOW_ADDRESS`/`STREAM_ID`/`STREAMER_ADMIN` as needed). After step 1 also
set the frontend env (`VITE_STREAMER_ADDRESS`, `VITE_SABLIER_STREAM_ID`, and
`VITE_SABLIER_STREAM_URL` once the Sablier app URL is confirmed). Log the streamer
address, stream id, and ownership-transfer tx in this file.
