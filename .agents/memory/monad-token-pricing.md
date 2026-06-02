---
name: Monad token USD price sources (nad.fun)
description: How to get USD prices for Monad/nad.fun tokens (esp. $LOSERS) for the Locker fee calc
---

# Getting USD prices for Monad tokens

Need: USD price of an arbitrary locked ERC20 AND of $LOSERS, to compute the Locker's 6% fee (paid in $LOSERS).

## What works / doesn't (verified June 2026)
- **$LOSERS is a nad.fun V2 token** (`market_type: V2_CURVE`, token_info.version "V2"). This breaks the common paths:
  - On-chain **V3 Lens** (`0x7e78A8DE94f21804F7a17F4E8BF9EC2c872187ea`, `getAmountOut`) **reverts** for $LOSERS (`ERR_BONDING_CURVE_LIBRARY_INVALID_INPUTS`) — it only handles V3 tokens. Works fine for V3 tokens (curve or graduated DEX).
  - **DexScreener** (`https://api.dexscreener.com/latest/dex/tokens/{addr}`, keyless, has `priceUsd`) indexes V3/graduated nad.fun tokens (e.g. CHOG) but returns **0 pairs for $LOSERS** (V2).
- **nad.fun REST** mainnet host is `https://api.nadapp.net` (NOT the documented `*-bot-api-server.nad.fun`, which doesn't resolve here). Reachable routes:
  - `/{addr}` and `/token/{addr}` → metadata only, **no price**.
  - `/order/{market_cap|latest_trade|creation_time}?page&limit` → token LISTS; each item has `market_info` with **`price_usd`** (USD/token) and **`native_price`** (= MON/USD). This is the ONLY reachable source carrying $LOSERS's price — found it by scanning `/order/latest_trade` pages.
  - The documented clean per-token `/token/market/{token}` is NOT reachable on api.nadapp.net (404).

## Recommendation
Backend price endpoint in api-server (avoids CORS, lets us cache ~30s + rate-limit): try DexScreener first (broad coverage, graduated/V3), fall back to scanning nad.fun `/order/*` lists for V2/curve tokens like $LOSERS. Tokens with no market anywhere have no price → must reject or require manual USD entry. Frontend computes fee from these prices and passes `feeAmount` into createLock (fee is caller-trusted on-chain — see locker-contract.md).

## DexScreener quirk (verified June 2026)
- DexScreener's pair `priceUsd` is ALWAYS the **baseToken**'s USD price. When fetching by `/tokens/{addr}`, the target may appear as the QUOTE side of some pairs — those pairs' `priceUsd` is a DIFFERENT token's price. Filter to pairs where `baseToken.address === target` before reading `priceUsd`, or you'll charge the wrong fee.
