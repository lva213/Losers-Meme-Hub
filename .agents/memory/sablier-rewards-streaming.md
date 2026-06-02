---
name: Sablier rewards streaming
description: Trustless auto-funding of the $LOSERS staking reward pool via a Sablier Flow stream + LosersRewardStreamer forwarder + optional keeper.
---

# Sablier-funded rewards streaming

Auto-funds the live staking reward pool without a trusted team wallet.

## Design
- `LosersRewardStreamer` becomes **owner of the live LosersStaking contract**. It exposes a permissionless payable `poke()` that pulls withdrawable tokens from a public Sablier **Flow** stream (recipient = streamer) and forwards them into `notifyRewardAmount`. Anyone can call `poke()`.
- The api-server keeper (`artifacts/api-server/src/keeper.ts`) just pays gas to call `poke()` on a cadence. **The keeper key has NO special authority** — `poke()` can only move stream funds into the reward pool, never divert them. Keep it that way; never give the keeper privileged calls.
- Keeper simulates `poke()` first and skips the tx when it would forward 0 (no-op-safe). Off entirely unless both `STREAMER_ADDRESS` and `STREAMER_KEEPER_PRIVATE_KEY` are set.

**Why:** rewards previously needed a manual owner `notifyRewardAmount`; this makes funding automatic and trustless so holders don't depend on the team being awake.

## Gotchas
- Sablier **Flow** streams are **sender-pausable** (NOT non-cancelable like Sablier Lockup). Disclose this to holders — "auto-funded" does not mean "irrevocably funded".
- `withdrawMax(uint256,address)` on Flow v3.0 is **payable** and requires `msg.value >= calculateMinFeeWei`. If the stream's min fee is non-zero, pre-fund the streamer with native MON or set `KEEPER_POKE_VALUE_WEI`; otherwise the pull skips gracefully rather than reverting.
- Gated owner steps that must NEVER be run autonomously: deploy streamer, create the Sablier stream, transfer staking ownership to streamer, set the keeper key. The escape hatch is `streamer.transferStakingOwnership(...)`.
- Frontend link (`sablierStreamUrl` in `artifacts/losers/src/lib/contracts.ts`) falls back to the streamer's MonadExplorer page when `VITE_SABLIER_STREAM_URL` is unset, because the exact Sablier app Flow-stream URL/alias format was not confirmed. Set the override env once known.
