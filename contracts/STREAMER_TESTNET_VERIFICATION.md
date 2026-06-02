# Streamer Funding Flow — Monad Testnet Verification (on-chain evidence)

Real on-chain rehearsal of the trustless reward-funding path on **Monad testnet
(chainId 10143)**, run via `pnpm --filter @workspace/contracts run verify-streamer:testnet`
(`scripts/verify-streamer-testnet.ts`).

The flow exercised end to end against a **genuine Sablier Flow contract**:

```
deploy test token + staking
  -> deploy genuine Sablier Flow v1.1.0 (FlowNFTDescriptor + SablierFlow)
  -> deploy LosersRewardStreamer (streamId = 0)
  -> createAndDeposit a real Sablier Flow stream (recipient = streamer)
  -> setStreamId -> transfer staking ownership to the streamer
  -> keeper poke() -> rewardPoolBalance increases
```

**Result: PASS** — `poke()` pulled streamed tokens out of a real Sablier Flow
stream and forwarded them into the staking reward pool; `rewardPoolBalance` rose
from **200.0 → 1100.0 tLOSE**.

## Why the Flow is self-deployed (important)

Sablier's only canonical Monad deployment is **Flow v1.1.0** on **testnet**
(`0xF59b5D34205718Fc18dCA35d7C4Fb9d6F14F077d`, from
`sablier-labs/deployments` → `flow/v1.1.0/broadcasts/monad_testnet.json`, deployed
Feb 2025). **Monad testnet has since been reset**, so that address (and its NFT
descriptor) have **no code today**. Sablier has **not** redeployed, and there is
**no Monad _mainnet_ Flow** in the canonical deployments repo at all.

To verify against real Sablier code, the script deploys the **genuine Sablier
Flow v1.1.0 artifact** (real Sablier bytecode + ABI, vendored under
`scripts/sablier-artifacts/`) itself, with `admin = deployer` so the protocol fee
stays 0. Set `SABLIER_FLOW_ADDRESS` to reuse a live Flow instead.

## On-chain evidence

| Item                             | Value                                                                |
| -------------------------------- | -------------------------------------------------------------------- |
| Network                          | Monad testnet (chainId 10143)                                        |
| Deployer / sender                | `0x137068Ef43370AcE59dB28acFdf1F6130Ef74396`                         |
| Test token (tLOSE)               | `0x5BdC5a585cDE36E3aD6BB072d4AF1436786BEbC3`                         |
| LosersStaking                    | `0x26921Ac3EC29268F546Ad98E2f64953fA16481b7`                         |
| FlowNFTDescriptor                | `0xcAadf473aC389585cFa8c955c496D00AF93E5e65`                         |
| SablierFlow (genuine v1.1.0)     | `0x8A3De8a3B60509dA32C44feaa2f52905c2d08fF5`                         |
| Flow deploy tx                   | `0x5a62e5847e0eedc7a9b45bccc57e3ba3ed32872fe4188810c3c06a941ee70b3d` |
| LosersRewardStreamer             | `0xb7Be4D8c0ec89F83a517fdDD173Aa9ca887262f2`                         |
| Create+deposit stream tx         | `0xfb426fab4779f8d7825c2f9bc515386a1a57f248843525b60e1099cd004eb4af` |
| Stream id                        | `1`                                                                  |
| setStreamId tx                   | `0xf7bcf6a6811b75ea7d41e93feb9229d7ee405a0edc34861b6a90b99d988e3be8` |
| transferOwnership tx             | `0xdc7f81b32e5b8dedbb3a2ad007162a294ef176258614feffc3ecad29cdbb6df3` |
| poke() tx                        | `0xa39b2e0420ded78d2a6e9f1ab6e007c5efc19176be11aa0afb385b2a1ead1955` |
| Withdraw min fee (v1.1.0)        | `0` wei                                                              |
| rewardPoolBalance before → after | `200.0` → `1100.0` tLOSE                                             |
| Forwarded by poke() (simulated)  | `800.0` tLOSE                                                        |

Block explorer: https://testnet.monadexplorer.com/tx/<hash>

## Flow version note (affects mainnet)

The deployed streamer was originally written against a newer (v2.0+/v3.0) Flow
interface. v1.1.0 differs:

- **No `calculateMinFeeWei`** (no native withdraw fee). The streamer now resolves
  the fee via a low-level staticcall (`_minFeeWei`) and treats an absent function
  as a zero fee, so `poke()` works on v1.1.0 **and** any future fee-bearing Flow.
- `createAndDeposit` has **no `startTime`** parameter.
- `withdrawMax` returns `(withdrawnAmount, protocolFeeAmount)`; the streamer
  declares a single return and decodes only the first word (valid for both arities).

**Mainnet is blocked on Flow availability:** there is no Sablier Flow on Monad
mainnet in the canonical deployments repo today. Before the mainnet cutover,
confirm an official Monad-mainnet Flow address (and its version), or decide to
self-deploy the genuine artifact. Re-verify against the exact mainnet version,
since fee behavior differs by version.
