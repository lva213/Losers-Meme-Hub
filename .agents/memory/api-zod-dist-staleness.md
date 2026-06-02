---
name: api-zod dist staleness breaks dependent typechecks
description: Why a stale lib build cache (gitignored dist/.d.ts) makes api-server typecheck fail even when generated source is correct, and how post-merge prevents it.
---

# api-zod / lib dist staleness breaks dependent typechecks

Symptom: `pnpm --filter @workspace/api-server run typecheck` fails with
`Module '"@workspace/api-zod"' has no exported member 'X'` even though the
generated **source** (`lib/api-zod/src/generated/...`) clearly exports `X`.

Root cause: dependent artifacts (composite project references) resolve
`@workspace/api-zod` through the lib's **built** `dist/*.d.ts`, not the source.
Those `dist/` outputs and the `tsconfig.tsbuildinfo` cache are **gitignored**,
so they are never carried across a merge/checkout and can drift stale relative
to the committed generated source. A stale dist hides newly-added exports.

**Why:** the generated source is committed but its compiled `.d.ts` is not, so
nothing rebuilds it after a merge unless the post-merge script does.

**How to apply:**
- To fix a stale-dist typecheck failure locally, rebuild the libs:
  `pnpm --filter @workspace/api-spec run codegen` (its tail runs
  `typecheck:libs` = `tsc --build`) or just `pnpm run typecheck:libs`.
- `scripts/post-merge.sh` runs `codegen` after `pnpm install` so every merge
  regenerates source from the OpenAPI spec AND rebuilds all lib `dist/`,
  keeping dependent artifact typechecks correct. Keep that step.
- If git status shows no tracked diff after "fixing" such a failure, that's
  expected — the only stale thing was the gitignored build cache.
