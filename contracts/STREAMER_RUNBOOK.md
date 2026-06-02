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
  **Reality check (verified on-chain):**
  - **Mainnet:** Sablier Flow **v3.0** is live on Monad mainnet at
    `0x95004df5abe86a246664d8f5fb2683f24df768d1` (chainId **143**, listed +
    supported in the Sablier UI; canonical source:
    docs.sablier.com/guides/flow/deployments → Monad). Confirmed on-chain on
    2026-06-02 (`getCode` returns ~44.7KB of bytecode). v3.0 is **fee-bearing**
    (see Gotchas — pre-fund the streamer or set `KEEPER_POKE_VALUE_WEI`).
  - **Testnet:** Sablier's canonical testnet deploy was **Flow v1.1.0**
    (`0xF59b5D34205718Fc18dCA35d7C4Fb9d6F14F077d`), but that address was **wiped by
    a Monad testnet reset** — no code today. The `verify-streamer:testnet` script
    therefore **deploys the genuine Sablier Flow v1.1.0 artifact itself** (vendored
    under `scripts/sablier-artifacts/`) unless `SABLIER_FLOW_ADDRESS` points at a
    live instance.
  - Always `getCode` a Flow address before a run — never assume it has code.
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

- `sender` = your team wallet (keeps the right to pause/top up)
- `recipient` = **the streamer address from step 1**
- `token` = $LOSERS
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

> **UNBLOCKED (2026-06-02):** Sablier Flow **v3.0** is live on Monad mainnet at
> `0x95004df5abe86a246664d8f5fb2683f24df768d1` (chainId 143, confirmed on-chain).
> No self-deploy needed — use this as `SABLIER_FLOW_ADDRESS`. Because v3.0 is
> **fee-bearing**, the keeper must cover the native withdraw fee: pre-fund the
> streamer with native MON or set `KEEPER_POKE_VALUE_WEI` ≥ minFee, otherwise
> `poke()` forwards 0 instead of reverting.

Repeat steps 1–5 with `:mainnet` and the baked-in mainnet defaults, setting
`SABLIER_FLOW_ADDRESS=0x95004df5abe86a246664d8f5fb2683f24df768d1` (override
`STREAM_ID`/`STREAMER_ADMIN` as needed). After step 1 also set the frontend env
(`VITE_STREAMER_ADDRESS`, `VITE_SABLIER_STREAM_ID`; the "view stream" link is built
correct-by-construction from the resolved stream id, so `VITE_SABLIER_STREAM_URL`
is only an optional override). Log the streamer address, stream id, and
ownership-transfer tx below.

> **Gas note (Monad):** Monad reserves `gasLimit × maxFeePerGas` up front. If the
> deploy tx falls back to the block gas limit (200M) the reservation balloons to
> ~40 MON and the node rejects with "Signer had insufficient balance" even on a
> well-funded wallet. `deploy-streamer.ts` now pins an estimate-based `gasLimit`
> (+30%) and explicit fee (override with `GAS_LIMIT` / `MAX_FEE_GWEI`); a real
> deploy reserves ~0.3 MON.

### Mainnet deployment log

| Item                          | Value                                                                     |
| ----------------------------- | ------------------------------------------------------------------------- |
| Streamer address              | `0x07E27785E3F0E9E451f464c0DdF24A008bA99854`                              |
| Deploy tx                     | `0x8a789163343d2b0601411b757c1eda9d236071996b943e1fee5d7b5bd263e7a2`      |
| Deployer / admin              | `0xE9366730Ea892D15034d0791fc8B041f8dA6eDA1` (also current staking owner) |
| Stream id                     | _unset (`0`) — set after the Sablier stream is created_                   |
| Staking-ownership transfer tx | _pending — run step 4 after the stream is wired_                          |
| Date                          | 2026-06-02                                                                |

---

## Locker reward streamer (auto-funding the Losers Locker)

Same trustless pattern as above, but for the **Losers Locker**
(`LosersTokenTimeLock`) reward reserve, on its **own separate Sablier stream**
(Option A — two independent streams; staking is untouched).

The locker is **already deployed and immutable** on mainnet at
`0x44B59e2010d5a8ba435Fac21996dDF014a554Fb7`, and its reserve can only be grown
via the owner-only `fundRewards`. So `LosersLockerStreamer` becomes the locker's
owner and forwards streamed $LOSERS via `fundRewards` (it `forceApprove`s the
locker first, since `fundRewards` pulls via `transferFrom`). The team keeps full
control through `execOnLocker`, and `transferLockerOwnership` is the escape hatch.

Status: **built + unit-tested, NOT yet deployed.** Deploy only when you want to
start auto-funding locker rewards.

### Steps (all `:mainnet`; use `:testnet` to rehearse)

1. **Deploy the locker streamer** (defaults: mainnet token/locker/Flow baked in):

   ```
   STREAM_ID=0 pnpm --filter @workspace/contracts run deploy-locker-streamer:mainnet
   ```

   Same Monad gas handling as `deploy-streamer.ts` (`GAS_LIMIT` / `MAX_FEE_GWEI`
   overrides). Write down the printed **locker-streamer address**.

2. **Create a SEPARATE Sablier Flow stream** whose **recipient = the locker-streamer
   address**, paid by the team wallet in $LOSERS, at your chosen locker-reward rate.
   Note the **stream id**.

3. **Point the streamer at the stream:**

   ```
   STREAMER_ADDRESS=<locker-streamer> STREAM_ID=<id> \
     pnpm --filter @workspace/contracts run set-locker-stream-id:mainnet
   ```

4. **Hand locker ownership to the streamer** (the one sensitive step):

   ```
   STREAMER_ADDRESS=<locker-streamer> \
     pnpm --filter @workspace/contracts run transfer-locker-ownership:mainnet
   ```

   Undo anytime via the forwarder's `transferLockerOwnership` (escape hatch).

5. **Fund it** — anyone can `poke()` permissionlessly. The api-server keeper pokes
   this forwarder automatically once you set `LOCKER_STREAMER_ADDRESS=<locker-streamer>`
   (it covers the v3.0 native withdraw fee the same way: pre-funded native MON on the
   streamer or `KEEPER_POKE_VALUE_WEI`). Until then `poke()` can be called manually.

**Pass criterion:** after a poke, the locker's `rewardReserve` rises by the
streamed amount and the locker streamer holds 0 $LOSERS.

> The keeper pokes BOTH forwarders each cycle: staking via `STREAMER_ADDRESS` and the
> locker via `LOCKER_STREAMER_ADDRESS`. Each is independent — one being unset or
> failing never blocks the other — and `GET /api/keeper/status` reports per-target
> health under `targets[]` plus `lockerStreamerAddress`.

### Locker streamer deployment log

| Item                         | Value                                                                          |
| ---------------------------- | ------------------------------------------------------------------------------ |
| Locker streamer address      | `0x46700E2FD855957A30eDb79AC99736EEE4a6308A`                                   |
| Deploy tx                    | `0xbc95c88201a37f03b0fd9e145d7f9e9afd540fbf455d8d9a7d8b495eadf996c6`           |
| Locker (owned target)        | `0x44B59e2010d5a8ba435Fac21996dDF014a554Fb7`                                   |
| Stream id                    | _not set yet — create the Sablier stream, then `set-locker-stream-id:mainnet`_ |
| Locker-ownership transfer tx | `0x90ed37229f9bce3be485fcdef56b03818107f24a57456f89f248fb55d8119eeb`           |
| rewardsWallet → streamer tx  | `0xbff8021dad43c3e3ff0b4acc47cf080c3127367ba61d01fd0b075b9217208f2d`           |
| Min top-up                   | `100` $LOSERS                                                                  |
| Admin/owner                  | `0xE9366730Ea892D15034d0791fc8B041f8dA6eDA1` (deployer)                        |

> **Locker fee routing (live):** the locker's `rewardsWallet` is now the locker
> streamer, so the fee's 3% reward cut accrues in the streamer and is swept into
> the locker reward reserve on each `poke()`. The 3% team cut still goes to the
> team wallet (`feeRewardShareBps = 5000`). Re-point anytime via
> `set-locker-rewards-wallet:mainnet` (uses `execOnLocker`).

## Locker v2 (early unlock) — deployment flow

`LosersTokenTimeLockV2` is the same fee/tier/reward model as v1 plus an
`earlyUnlock(lockId)` path: exiting before maturity forfeits the accrued reward
and pays an `earlyUnlockPenaltyBps` penalty (default **20%**) on the principal,
taken **in the locked token** and split by `penaltyRewardShareBps` (default
**50/50** → 10% to `rewardsWallet`, 10% to `teamWallet`). For $LOSERS locks the
rewards cut flows to the locker streamer and compounds into the reserve via
`poke()`; for other tokens it accrues at `rewardsWallet` (recoverable). The
reward reserve is never touched by an early exit. The live v1 locker is
immutable, so v2 is a fresh deploy — existing v1 locks mature on v1 unchanged.

Because the current locker streamer's `locker` is immutable (bound to the v1
address), v2 needs its **own** streamer + Sablier stream. Sequence:

1. **Deploy v2:**

   ```
   LOSERS_TOKEN_ADDRESS=<losers> \
     pnpm --filter @workspace/contracts run deploy-locker-v2:mainnet
   ```

2. **Deploy a v2-bound streamer** (note `LOCKER_ADDRESS` override):

   ```
   LOCKER_ADDRESS=<v2-locker> STREAM_ID=<id-or-0> \
     pnpm --filter @workspace/contracts run deploy-locker-streamer:mainnet
   ```

3. **Create a Sablier Flow stream** (recipient = the v2 streamer), then
   `STREAMER_ADDRESS=<v2-streamer> STREAM_ID=<id> ... set-locker-stream-id:mainnet`.
4. **Transfer v2 ownership to its streamer** (`transfer-locker-ownership:mainnet`
   with `LOCKER_ADDRESS=<v2>`), then **route the v2 fee** to the streamer
   (`set-locker-rewards-wallet:mainnet` with `STREAMER_ADDRESS=<v2-streamer>`).
5. **Point the keeper** at the v2 streamer (`LOCKER_STREAMER_ADDRESS=<v2-streamer>`)
   and **point the frontend** `VITE_LOCKER_ADDRESS` at the v2 locker. Also set
   `VITE_LOCKER_V1_ADDRESS=<v1-locker>` (so wallet holders can still unlock their
   v1 locks), `LOCKER_ADDRESS=<v2-locker>` (server directory), and
   `LOCKER_STREAMER_ADDRESS_V1=<v1-streamer>` (keeper keeps poking the v1 streamer
   during the migration). New locks go to v2; v1 stays read-only for its remaining
   locks until they all mature.
6. **Migrate the production `lock_metadata` table** (separate prod DB). Lock ids
   are not unique across locker deployments, so metadata is now namespaced by
   `(locker_address, lock_id)`. The prod table predates this column and holds v1
   rows keyed by `lock_id` only — backfill them to the v1 locker address before
   the new schema's composite PK is applied, or v1 metadata will collide with
   fresh v2 lock ids. Run against prod **before/with** the deploy (see the
   `database` skill for prod access):

   ```sql
   ALTER TABLE lock_metadata ADD COLUMN locker_address text;
   UPDATE lock_metadata SET locker_address = '<v1-locker-checksummed>'
     WHERE locker_address IS NULL;
   ALTER TABLE lock_metadata ALTER COLUMN locker_address SET NOT NULL;
   ALTER TABLE lock_metadata DROP CONSTRAINT lock_metadata_pkey;
   ALTER TABLE lock_metadata
     ADD CONSTRAINT lock_metadata_pkey PRIMARY KEY (locker_address, lock_id);
   ```

   (The dev DB's `lock_metadata` was empty and was recreated by `db push`, so dev
   needs no backfill.)

### Locker v2 deployment log

| Item         | Value                                                       |
| ------------ | ----------------------------------------------------------- |
| v2 locker    | `0x8A5d55D083d9eEe5B594Bbd2002c72994f8c37Ea`                |
| v2 streamer  | `0x1e0567E5Cd0f8CFaD6241a625Ac1e98f8ED88c25` (STREAM_ID=0)  |
| v1 locker    | `0x44B59e2010d5a8ba435Fac21996dDF014a554Fb7` (legacy)       |
| v1 streamer  | `0x46700E2FD855957A30eDb79AC99736EEE4a6308A` (legacy)       |
| Penalty      | `2000` bps (20%), split `5000` bps (10% rewards / 10% team) |
| Owner/deploy | `0xE9366730Ea892D15034d0791fc8B041f8dA6eDA1`                |

> **Still gated (user must do):** create + fund the v2 Sablier Flow stream
> (recipient = v2 streamer, token = $LOSERS), then run
> `STREAMER_ADDRESS=0x1e0567E5Cd0f8CFaD6241a625Ac1e98f8ED88c25 STREAM_ID=<id> … set-locker-stream-id:mainnet`.
> Until then the v2 streamer has no stream and `poke()` is a safe no-op.
