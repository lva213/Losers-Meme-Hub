# $LOSERS Reward Pool — Funding Schedule

Operational playbook for funding `LosersStaking` (`0x47b0Eaa85f13a985098260907dbe4688218d9d2B`)
out of the 80M $LOSERS staking allocation.

> **TL;DR** — Refill the reward pool every Monday with `notifyRewardAmount`. Front-load
> the first 4 weeks to bootstrap TVL, then taper across ~8 months. The contract uses a
> rolling 7-day distribution window; each weekly call resets `periodFinish` to
> `now + 7 days` and recomputes the per-second emission rate.

---

## Allocation overview

- **Total reserved for rewards:** 80,000,000 $LOSERS (8% of supply)
- **Tranche 1 (now):** 40,000,000 — covers ~32 weeks
- **Tranche 2 (later):** 40,000,000 — year-2 fuel, surge campaigns, partner programs

All rewards live in the **deployer wallet** until pushed into the staking contract via
`scripts/notify-reward.ts`. Funds inside `rewardPoolBalance` are **unrecoverable** by the
team — `recoverERC20` cannot touch them.

---

## Funding cadence — Tranche 1 (40M)

| Phase         | Weeks   | Weekly deposit |    Phase total | Days/wk | Notes                                                                    |
| ------------- | ------- | -------------: | -------------: | ------: | ------------------------------------------------------------------------ |
| **Bootstrap** | 1–4     |      3,000,000 |     12,000,000 |       7 | Front-load while TVL is forming. APR will look high — that's the point.  |
| **Steady**    | 5–16    |      1,500,000 |     18,000,000 |       7 | TVL has formed; halve the rate. APR should settle to a defensible range. |
| **Sustain**   | 17–32   |        600,000 |      9,600,000 |       7 | Long tail. Fee recycling (2% stake + 3% withdraw) compounds on top.      |
| **Buffer**    | reserve |              — |        400,000 |       — | Discretionary — campaigns, surges, listing weeks.                        |
| **Total**     |         |                | **40,000,000** |         |                                                                          |

**Week 1 special case:** the very first call should be a smaller **2,000,000** (not 3M)
to give us 48–72h of TVL data before committing to the Bootstrap rate. Make up the
0.4M difference in the Buffer or Week 4.

---

## How the math works

When `notifyRewardAmount(amount)` is called:

1. Contract takes `amount` $LOSERS from the caller (after `approve`).
2. Rolls in any **unstreamed leftover** from the prior period.
3. Sets `rewardRate = (amount + leftover) / 7 days`.
4. Sets `periodFinish = block.timestamp + 7 days`.
5. Streams to stakers at `rewardRate` tokens/sec, distributed proportionally by stake size.

So weekly refills **never waste prior deposits** — leftovers roll forward automatically.

### Projected APR by phase

Assuming the per-wallet cap (5M) doesn't bind and ignoring fee recycling:

| Phase     | Weekly | Annualized | APR @ 1M TVL |    @ 5M | @ 20M | @ 50M |
| --------- | -----: | ---------: | -----------: | ------: | ----: | ----: |
| Bootstrap |   3.0M |       156M |    very high | ~3,120% | ~780% | ~310% |
| Steady    |   1.5M |        78M |    very high | ~1,560% | ~390% | ~155% |
| Sustain   |   0.6M |        31M |    very high |   ~620% | ~155% |  ~62% |

> APR is a function of TVL we don't control. These ranges tell us **what level of
> staked supply is required for APR to look reasonable** — and where to dial emissions
> if we under/overshoot.

---

## Operational rules

### Weekly call (every Monday)

```bash
cd contracts && REWARD_AMOUNT=3000000 pnpm run notify-reward:mainnet
```

> Token and staking addresses are baked in as defaults. To override (e.g. testnet redeploy)
> just export `LOSERS_TOKEN_ADDRESS` and/or `STAKING_ADDRESS` before the call.

The script will:

- check you're the contract owner
- approve only if allowance is insufficient
- print pool balance + period status **before and after**
- fail loudly if anything is off

### When to **increase** the weekly amount

- TVL > 50M and APR has dropped below 30%
- A campaign / listing / partner event in the coming week
- Token price ramping fast (real $-yield falling faster than $LOSERS-yield)

### When to **decrease** the weekly amount

- Withdraws > stakes for 2 consecutive weeks (mercenary exit)
- TVL stuck < 2M after Week 2 (the pool is too rich for the participation)
- Pool runway shrinking faster than planned and we don't want to dip into Tranche 2

### Hard rules

- **Never skip a week silently.** If you can't fund, post about it. The "Monday Boost"
  cadence is part of the trust.
- **Never publicly pre-announce exact future amounts.** "Multi-week bootstrap, ~12M total"
  is the right resolution. Specifics tie our hands.
- **Track every deposit in a public ledger** (this file, or a tweet thread). The contract
  state is on-chain anyway, but giving people the human summary helps.

---

## What to monitor each week

Before sending the next `notifyRewardAmount`:

1. **TVL** — `totalPrincipal()` (also on the `/stake` page).
2. **Stakers** — `stakerCount()`.
3. **Pool balance** — `rewardPoolBalance()`. Includes recycled fees that will roll into
   the next period.
4. **Stake / withdraw fee flow** — eyeball recent events. Net inflow = healthy; net
   outflow = adjust.
5. **Wallet concentration** — how many wallets are near the 5M cap. High = broad
   participation; low + high TVL = a few whales own the yield.

---

## Tranche 2 (the other 40M)

Don't touch until Tranche 1 is mostly streamed. Triggers for unlocking it:

- Sustained TVL above some healthy threshold (e.g. 30M+) — we have a real product to keep paying for.
- A specific marketing push or partnership (e.g. CEX listing emission boost).
- Year-2 base layer once Sustain phase wraps and we want continuity.

Tranche 2 should be governed by **the same playbook**, not dumped in one shot.

---

## Quick reference

- **Contract:** `0x47b0Eaa85f13a985098260907dbe4688218d9d2B`
- **Token:** `0x68f80416af610aa46d92b31f71B61671548a7777`
- **Period:** `7 days` (`rewardsDuration` constant)
- **Funding script:** `contracts/scripts/notify-reward.ts`
- **Run mainnet:** `REWARD_AMOUNT=<tokens> pnpm run notify-reward:mainnet`
- **Run testnet:** `REWARD_AMOUNT=<tokens> pnpm run notify-reward:testnet`

---

## Deposit log

Track every real-money funding event here.

| Date (UTC)           | Amount ($LOSERS) | Tx hash                                                              | Phase               | Notes                                                                                                                                                                   |
| -------------------- | ---------------: | -------------------------------------------------------------------- | ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-05-28 07:46 UTC |        3,000,000 | `0xb79202c2a284b48d8d57c3da0bbfe4e6dc7b7c15f28a9f086bfb3a30fd70b48c` | Bootstrap W1        | First live funding. Period ends 2026-06-04 07:46 UTC. Emission ≈ 428,571 $LOSERS/day.                                                                                   |
| 2026-05-28 08:27 UTC |              250 | `0x83cc6fb722da7aad10f3164622735150b105c9e3811de8bbf69872db5a240e6d` | Bootstrap W1 top-up | Small top-up to round pool back to ~3M after first ~40min of streaming. Period reset to 7 days from this block (ends 2026-06-04 08:27 UTC). Rate ≈ 428,593 $LOSERS/day. |

---

## Admin action log

Non-funding owner calls (cap changes, fee changes, etc).

| Date (UTC) | Action                                         | Tx hash                                                              | Notes                                                                                                                                                                                                                                          |
| ---------- | ---------------------------------------------- | -------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-05-28 | `setMaxStakePerWallet(1,000,000)`              | `0xa246537d17c0a1d7e956bb424f3c23bd1b575b57d40dfc3c4d5dc0d80ca2e204` | Temporary anti-whale cap (was 5,000,000). **REVERT to 5,000,000 on 2026-06-11** by running: `MAX_STAKE=5000000 pnpm run set-max-stake:mainnet`                                                                                                 |
| 2026-05-28 | `setMaxStakePerWallet(1 wei)` — staking PAUSED | `0xc7da0a968c8df37051bc1131e5da71db4c6572227b03ecf3980ea756075d13d5` | Effectively disables new stakes (1 wei < MIN_STAKE of 1 LOSERS). Existing stakers unaffected — they can still unstake/claim/withdraw. Site auto-shows a launch-countdown banner while cap < 1 LOSERS. **GO-LIVE: see scheduled launch below.** |

### Scheduled staking go-live

- **Launch time:** **2026-05-29 07:00 UTC** = **12:00am PT (Fri May 29)**.
- The site `/stake` page shows a live countdown to this moment (`LAUNCH_AT_MS` in `artifacts/losers/src/pages/stake.tsx` = `1780038000000`). The banner is driven by the on-chain cap, so it disappears automatically once the cap is restored.
- **At launch, run BOTH (in order, from the `contracts/` directory):**
  1. Re-open staking (restore the 1M anti-whale cap):
     `cd contracts && MAX_STAKE=1000000 pnpm run set-max-stake:mainnet`
  2. Reset the reward timer so the 7-day emission window starts at launch:
     `cd contracts && REWARD_AMOUNT=250 pnpm run notify-reward:mainnet`
     (any small amount works; `notifyRewardAmount` resets `periodFinish` to launch + 7 days)
- If the launch time changes, update `LAUNCH_AT_MS` + `LAUNCH_LABEL` in `stake.tsx` to match.
