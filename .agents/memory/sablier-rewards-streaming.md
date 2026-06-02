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
- Flow's `withdrawMax` is **payable** and requires `msg.value >= calculateMinFeeWei`. If the min fee is non-zero, pre-fund the streamer with native MON (or send value per poke); otherwise the pull skips gracefully rather than reverting.
- Gated owner steps to NEVER run autonomously: deploy streamer, create the Sablier stream, transfer staking ownership to it, set the keeper key. Escape hatch is `transferStakingOwnership`.
- Frontend stream-id resolution: a **successful** on-chain `streamId` read is authoritative even when it's 0 (= "not set"); only fall back to a build-time env id when the read is unavailable, or a stale env id makes an unset stream look active.
- Sablier app URL for a **Flow** stream (confirmed via docs llms-full.txt): `https://app.sablier.com/payments/stream/{alias}-{chainId}-{streamId}` — Flow uses the **payments** namespace (Lockup/vesting uses `vesting`); legacy `/stream/{id}` just redirects. Alias encodes Flow version: FL=v1.0, FL2=v1.1, FL3=v2.0, FL4=v3.0. Monad runs Flow **v2.0 ⇒ FL3**, chainId 143. The link is now built correct-by-construction from the resolved stream id (`sablierStreamUrlFor`), env `VITE_SABLIER_STREAM_URL` still overrides, explorer page is the never-broken fallback when no stream id. Still **unverified against a live stream** (none created yet) and the Sablier *Interface* may not list Monad in its UI even though the protocol is deployed — open the built URL once a real stream exists.
