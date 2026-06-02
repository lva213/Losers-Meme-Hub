---
name: Sablier rewards streaming
description: Trustless auto-funding of the $LOSERS staking reward pool via a Sablier Flow stream + LosersRewardStreamer forwarder + optional keeper.
---

# Sablier-funded rewards streaming

Auto-funds the live staking reward pool without a trusted team wallet.

## Design (durable invariants — do not weaken)
- A `LosersRewardStreamer` becomes **owner of the live LosersStaking contract** and is the **recipient of a public Sablier Flow stream**. Its permissionless payable `poke()` pulls streamed tokens and forwards them via `notifyRewardAmount`. Anyone can call it.
- **No-diversion invariant:** the reward token can ONLY leave the streamer via `poke()` → staking pool. `rescueERC20` must reject the reward token; the keeper key (if any) must have NO privileged calls beyond `poke()`. Both are load-bearing for the "trustless" claim.

**Why:** rewards previously needed a manual owner `notifyRewardAmount`; this makes funding automatic and trustless so holders don't depend on the team being awake.

## Gotchas
- Sablier **Flow** streams are **sender-pausable** (NOT non-cancelable like Sablier Lockup). Disclose to holders — "auto-funded" ≠ "irrevocably funded".
- **Flow version differs by network and the streamer must stay version-tolerant.** Monad **testnet runs Flow v1.1.0**: no `calculateMinFeeWei` (no native withdraw fee), `createAndDeposit` has no `startTime`, `withdrawMax` returns `(withdrawnAmount, protocolFeeAmount)`. The streamer resolves the fee via a **low-level staticcall** (`_minFeeWei`) so an absent function = zero fee instead of a revert, and declares a single `withdrawMax` return word (decodes the first of either arity). On fee-bearing versions (v2.0+/v3.0) `withdrawMax` is payable and needs `msg.value >= minFee`; pre-fund the streamer or send value per poke, else the pull skips gracefully.
- Gated owner steps to NEVER run autonomously: deploy streamer, create the Sablier stream, transfer staking ownership to it, set the keeper key. Escape hatch is `transferStakingOwnership`.
- Frontend stream-id resolution: a **successful** on-chain `streamId` read is authoritative even when it's 0 (= "not set"); only fall back to a build-time env id when the read is unavailable, or a stale env id makes an unset stream look active.
- Sablier app URL for a **Flow** stream (confirmed via docs llms-full.txt): `https://app.sablier.com/payments/stream/{alias}-{chainId}-{streamId}` — Flow uses the **payments** namespace (Lockup/vesting uses `vesting`); legacy `/stream/{id}` just redirects. Alias encodes Flow version: FL=v1.0, FL2=v1.1, FL3=v2.0, FL4=v3.0. Monad **mainnet runs Flow v3.0 ⇒ FL4**, chainId 143 (and Monad **is** listed/supported in the Sablier UI). The link is now built correct-by-construction from the resolved stream id (`sablierStreamUrlFor`), env `VITE_SABLIER_STREAM_URL` still overrides, explorer page is the never-broken fallback when no stream id. Still **unverified against a live stream** (none created yet) — open the built URL once a real stream exists.
- The exact Sablier app Flow-stream URL/alias format on Monad was never confirmed against a live stream; the "view stream" link falls back to the streamer's explorer page until `VITE_SABLIER_STREAM_URL` is set or a real stream id resolves.
- **Sablier Flow IS live on Monad mainnet** (confirmed 2026-06-02, on-chain `getCode` = ~44.7KB bytecode): `SablierFlow` **v3.0** at `0x95004df5abe86a246664d8f5fb2683f24df768d1`, chainId **143**, listed + supported in the Sablier UI (canonical source: docs.sablier.com/guides/flow/deployments → Monad). This **un-blocks mainnet cutover** — no self-deploy needed. v3.0 is **fee-bearing** (`withdrawMax` payable, `calculateMinFeeWei` present), so pre-fund the streamer with native MON or set `KEEPER_POKE_VALUE_WEI` ≥ minFee or `poke()` forwards 0. Monad **testnet** Flow v1.1.0 (`0xF59b5D34205718Fc18dCA35d7C4Fb9d6F14F077d`) was wiped by a testnet reset; the testnet verify script self-deploys the vendored v1.1.0 artifact. Always `getCode` before trusting any `SABLIER_FLOW_ADDRESS`.
- Testnet deployer key lives in secret `TESTNET_DEPLOYER_PRIVATE_KEY` (separate from mainnet `DEPLOYER_PRIVATE_KEY`); `hardhat.config.ts` wires it to the `monadTestnet` network only.
- The funding flow now has three verification layers: unit tests (mock), a local **operational dry-run** (`test/StreamerFundingFlow.test.ts`), and a **real on-chain testnet run** against a genuine Sablier Flow (`verify-streamer:testnet`; evidence in `contracts/STREAMER_TESTNET_VERIFICATION.md`). Pass criterion across all: `rewardPoolBalance` rises by the streamed amount.

## Keeper health / stall alerting
- The keeper (`keeper.ts`) tracks in-memory cycle history (last completed cycle, last forward, consecutive failures, last error) and a separate health-check loop emits a **log-based alert**: `logger.error` when stalled, `logger.warn` on warning. `GET /api/keeper/status` exposes the same `getKeeperHealth()` snapshot for on-demand inspection.
- **Healthy ≠ forwarding.** A cycle that simulates poke and finds 0 to forward still counts as a completed/healthy cycle — stall detection keys off cycle completion, NOT forwarded amount, so an idle stream never false-alarms. "Stalled" = no completed cycle in `KEEPER_INTERVAL_MS * KEEPER_STALE_MULTIPLIER` (default 3, floored 2).
- The distinct **"warning"** state = staking `periodFinish` within `KEEPER_PERIOD_LAPSE_WARNING_MS` (default 24h) **while a fresh poke simulate still returns >0** — funds available but holders about to stop being funded. Requires the keeper account to simulate, so it only fires when configured.
- `getKeeperHealth()` is safe to call when the keeper is disabled (returns status `"disabled"`); on-chain reads are best-effort and degrade to nulls on RPC failure rather than throwing.
