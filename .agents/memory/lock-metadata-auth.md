---
name: Lock metadata owner-edit auth & upload hardening
description: How owner-editable off-chain lock metadata is authenticated and why the storage upload path is constrained.
---

# Owner-editable lock metadata (gasless signed-message auth)

Off-chain metadata (name/description/image) for `LosersTokenTimeLock` locks is
editable by the lock owner with **no gas**: the frontend builds a canonical
message and the server recovers the signer (viem `recoverMessageAddress`) and
checks it against the on-chain `getLock(lockId).owner`.

**Rule: the signed message must be byte-identical between client and server.**
- Client builder (`EditLockForm` in `locker-app.tsx`) signs **raw, untrimmed**
  `name/description/imagePath` plus a numeric `issuedAt`.
- Server `buildUpdateMessage` (in `routes/locks.ts`) must reconstruct the exact
  same lines/labels/order, using `?? ""` for empty fields.
- **Why:** any divergence (trimming, reordering, label change) makes recovery
  return the wrong address and silently breaks owner auth.

## Replay protection
Freshness window (±10 min) alone is NOT enough — a captured signature could be
replayed within the window. Defense: `lock_metadata.last_issued_at` stores the
`issuedAt` of the last accepted update and each new update must carry a
**strictly greater** `issuedAt` (else 409). `issuedAt` is the owner's clock so
it's monotonic in practice; replays carry an old value and are rejected.
**How to apply:** any new signed-mutation on this table must keep enforcing the
monotonic `issuedAt` check; don't drop the column.

## Image-preserve-on-resave
Stored value is an `objectPath` (`/objects/...`); served URL is
`/api/storage` + objectPath. On re-save the client converts the existing
`imageUrl` back to objectPath by stripping the `/api/storage` prefix, then
re-signs it. Keep this prefix convention in sync on both sides.

## Storage upload hardening (`routes/storage.ts`)
Uploads are anonymous (presigned, direct-to-GCS), so the request-url endpoint is
a potential open file host. Constraints applied:
- `ALLOWED_UPLOAD_TYPES` = jpeg/png/webp/gif only; reject others (400).
- `MAX_UPLOAD_BYTES` = 5 MB declared-size cap (advisory — the direct PUT can't be
  measured server-side, but it blocks casual abuse).
- Both object-serving routes set `X-Content-Type-Options: nosniff` so stored
  bytes can't be MIME-sniffed into active content.
**Why:** architect flagged the unconstrained upload + caller-controlled
content-type as anonymous arbitrary file hosting / DoS. **How to apply:** if
adding non-image uploads later, widen the allowlist deliberately, don't remove it.
