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
- **Official nad.fun v2 API** (per their public integration repos `Naddotfun/api-intergration` + `Naddotfun/nadfun-v2-intergration`): mainnet base `https://api.nad.fun` (testnet `https://dev-api.nadapp.net`). The clean per-token lookup IS reachable here:
  - `GET /trade/market/{token}` → `{ market_info: { token_id, price_usd, price_native, reserve_*, ... } }`. Single deterministic call, works for both `V2_CURVE` and graduated DEX. Verified live for $LOSERS (returns its `price_usd`).
  - `GET /token/{token}` → token_info (symbol/name/is_graduated) — no price.
  - Rate limit without API key from an external origin/server is **10 req/min** (100/min with a `nadfun_` key from `POST /api-key`). Our 60s cache + single-flight keeps us well under it.
  - On-chain alternative (most authoritative, no rate limit): `BondingCurve.getCurve(token)` @ mainnet `0x9f3832732923252A21044F21eE6bd87F09514ae4` gives virtual reserves → spot price in MON; needs a MON/USD source to get USD. Not currently used (the API price suffices).
- **Old approach (superseded June 2026):** we used to scan `https://api.nadapp.net/order/{market_cap|latest_trade}` LISTS and grep `market_info.price_usd`. That scan could return drifting snapshots between calls (a root cause of fee mispricing) — replaced by the single `/trade/market/{token}` call above.

## Recommendation
Backend price endpoint in api-server (avoids CORS, lets us cache ~60s + single-flight): try DexScreener first (broad coverage, graduated/V3), fall back to the official `GET https://api.nad.fun/trade/market/{token}` for V2/curve tokens like $LOSERS. Tokens with no market anywhere have no price → must reject or require manual USD entry. Frontend computes fee from these prices and passes `feeAmount` into createLock (fee is caller-trusted on-chain — see locker-contract.md).

## DexScreener quirk (verified June 2026)
- DexScreener's pair `priceUsd` is ALWAYS the **baseToken**'s USD price. When fetching by `/tokens/{addr}`, the target may appear as the QUOTE side of some pairs — those pairs' `priceUsd` is a DIFFERENT token's price. Filter to pairs where `baseToken.address === target` before reading `priceUsd`, or you'll charge the wrong fee.
