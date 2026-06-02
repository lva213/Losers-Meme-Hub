---
name: Frontend read hooks must pin chainId to mainnet
description: Why losers on-chain read hooks showed all zeros to disconnected/wrong-network visitors
---

# Losers frontend: pin on-chain reads to mainnet

All $LOSERS contracts (token/staking/locker) live ONLY on **Monad mainnet (chain id 143)** — the mainnet addresses have no bytecode on testnet.

**Rule:** every wagmi read hook in the frontend must target mainnet, two ways that must both hold:
- `monadMainnet` must be the FIRST entry in the wagmi `chains` array (that's the default chain disconnected reads use).
- Each read must also explicitly pin `chainId: MAINNET_CHAIN_ID` so a wallet connected to another chain still reads mainnet. `useReadContract` (single) takes a top-level `chainId`; `useReadContracts` (multi) does NOT — it must go per-contract entry.

**Why:** if reads fall back to testnet, they hit an address with no contract and silently return empty, so the UI renders all zeros (TVL/APR/stakers = 0) while still labeled "on-chain" (the hooks report live = true regardless). Server-side reads were never affected because the api-server builds a mainnet viem client explicitly — so the bug was invisible to curl and only showed in the browser for disconnected visitors (i.e. almost everyone).

**How to detect:** UI shows zeros while a direct mainnet `readContract` returns real values. Confirm per-chain contract presence with `getBytecode` (mainnet has code, testnet returns `0x`).
