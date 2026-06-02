---
name: Tokenomics figures live in many places
description: Every file that must change in lockstep when $LOSERS tokenomics/supply numbers are edited
---

# $LOSERS tokenomics: keep these in sync

When any supply/allocation/fee/cap number changes, update ALL of these or pages will contradict each other:

- `artifacts/losers/src/pages/home.tsx` — bucket allocation array + the two stat cards + footer summary line + roadmap Phase 0 desc + burn feature card.
- `artifacts/losers/src/pages/docs.tsx` — Token KeyValue rows, "Project bucket allocation" H3 + intro + rows, Fees & Cooldown section, Locker fee/tier rows.
- `artifacts/losers/src/pages/lore.tsx` — narrative numbers (burn amount, "X into rewards", wallet cap, fee covenant card). Lore is mythologized but must not internally contradict (e.g. "every sat to reward pool" vs the 0.5% team fee).
- `artifacts/losers/src/pages/stake.tsx` — burn amount referenced in the pre-launch notice.
- `scripts/src/generate-whitepaper.ts` — the PDF source. **After editing, run `pnpm --filter @workspace/scripts run whitepaper` to regenerate `artifacts/losers/public/whitepaper.pdf`, then verify with `pdftotext`.** The PDF is the easiest to forget and was historically the most stale.

**Why:** these figures are hardcoded copy in 5+ places (not a single source of truth), so a partial edit silently leaves contradictions. The whitepaper.pdf is a built binary — editing the generator alone does nothing until regenerated.

## Known orphaned/stale doc
- `artifacts/losers/public/reward-funding.html` is a standalone operational doc served statically but NOT linked anywhere in the site nav. It carries its own staking-reward tranche schedule (e.g. "80M reserved", 40M+40M tranches) that can drift from the canonical staking-rewards allocation. Updating its headline alone desyncs it from its internal tranche math — rework the whole schedule or leave it and flag to the user.

## Source-of-truth for on-chain constants (not the copy above)
- `artifacts/losers/src/lib/contracts.ts` — locker fee bps (600 = 6%, split 300/300), tier multipliers (30d 0.25× / 90d 0.75× / 180d 1.5× / 365d 3×), and staking ABI. Mirror these into copy; don't invent values.
