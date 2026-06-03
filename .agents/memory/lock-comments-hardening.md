---
name: Lock comments — GIF/emoji/link hardening
description: Security/integrity rules for the $LOSERS lock-comment feature (signed message, GIF allowlist, link blocking, USD stat).
---

# Lock comments hardening

The Lock Directory comment thread (wallet-signed, gasless) supports text +
emoji + one GIF. Rules that must hold:

- **Signed message binds body AND gifUrl.** `buildCommentMessage` includes a
  `GIF: ${gifUrl}` line (empty string when no GIF). The client message and the
  server `recoverMessageAddress` message must stay **byte-identical** (raw,
  un-trimmed body; `\n` joins). Adding any field to a comment = add it to BOTH
  message builders or signatures break.
  **Why:** the signature is the only proof of authorship; drift = silent auth failure.

- **GIFs are GIPHY-only, proxied.** Search goes through `GET /api/gifs/search`
  (api-server) so `GIPHY_API_KEY` never reaches the client; 503 when the key is
  unset (feature degrades gracefully — text+emoji still work). Stored/served
  `gifUrl` is host-allowlisted to `giphy.com` / `*.giphy.com` over https, on
  BOTH the POST path and the search-results mapping (defense in depth).
  **Why:** the GIF field is otherwise an open image-embed / tracking-pixel / spam vector.

- **Link blocking is a GENERAL `host.tld` detector, not a curated TLD list.**
  A curated list silently lets novel TLDs (.ai, .org.uk, …) through — that was
  an architect FAIL. Pattern: scheme | `www.` | `label(.label)*.tld` where TLD
  is `[a-z]{2,24}`. The 2-letter alphabetic-TLD minimum is what keeps hex
  addresses (`0x…`, no dots), decimals (`1.5`, `100.000`), and abbreviations
  (`U.S.`, `a.m.`, `e.g.`) from being flagged. Enforced server-side (400);
  mirrored on the client (toast) purely for UX — **server is authoritative**,
  so the two regexes are duplicated-with-a-MUST-mirror-comment (same convention
  as `buildCommentMessage`), not centralized.

- A comment is valid when trimmed body is non-empty **OR** a GIF is attached
  (empty-body + GIF is allowed; empty + no GIF is rejected).

- Emojis are a static built-in array in the composer — no extra dependency.

- "Total Locked in USD" stat card = sum of `amount` over non-withdrawn locks
  whose `token === TOKEN_ADDRESS` (the $LOSERS token), × live price from
  `useTokenPrice(TOKEN_ADDRESS)`; null-safe ("—" when price unavailable). The
  $LOSERS token amount is shown small underneath.
