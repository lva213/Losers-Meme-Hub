---
name: Codegen & Drizzle gotchas
description: Two non-obvious traps — Orval query hooks disable fetching for numeric id 0, and Drizzle wraps pg errors so SQLSTATE codes live on the cause chain.
---

# Orval `enabled: !!(pathParam)` breaks 0-based numeric ids

Orval-generated TanStack Query hooks for endpoints with a path param emit
`enabled: !!(lockId)` in their query options. For a **0-based numeric id** (array
index, e.g. lock #0) this coerces to `false` and the query never runs — the
first/only record silently never loads.

**How to apply:** whenever a generated `useGetX(id, ...)` hook takes a numeric id
that can legitimately be `0`, override `query.enabled` at the call site, e.g.
`enabled: Number.isInteger(id) && id >= 0`. Don't trust the generated default.

# Drizzle wraps pg errors — SQLSTATE is on the `cause` chain

A failed query throws a `_DrizzleQueryError` whose top level has **no** `.code`.
The real pg error (with `.code === "23505"` for a unique violation, etc.) is
nested under `.cause` (sometimes more than one level deep).

**Why:** checking `err.code === "23505"` at the top level always misses, so a
duplicate-key insert falls through to a generic 500 instead of the intended 409.

**How to apply:** walk the `cause` chain (cap the depth) looking for the SQLSTATE,
rather than reading `.code` off the thrown error directly. See `isUniqueViolation`
in `artifacts/api-server/src/routes/locks.ts` for the pattern.
