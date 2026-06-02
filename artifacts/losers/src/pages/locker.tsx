import React from "react";
import { Link } from "wouter";
import {
  Lock,
  ShieldCheck,
  Coins,
  Clock,
  TrendingUp,
  ArrowRight,
  Wallet,
  Gift,
  Users,
  Sparkles,
} from "lucide-react";
import { SiteNav } from "@/components/site-nav";
import { SiteFooter } from "@/components/site-footer";
import { LockerWidget, useLockerLiveStats } from "@/components/locker-app";
import {
  LOCKER_ADDRESS,
  LOCK_DURATIONS,
  LOCK_FEE_BPS,
  LOCK_FEE_REWARDS_BPS,
  LOCK_FEE_TEAM_BPS,
  EARLY_UNLOCK_PENALTY_BPS,
  EARLY_UNLOCK_PENALTY_REWARDS_BPS,
  EARLY_UNLOCK_PENALTY_TEAM_BPS,
} from "@/lib/contracts";

const isLive = !!LOCKER_ADDRESS;

function compact(n: number) {
  if (!Number.isFinite(n)) return "0";
  return n.toLocaleString("en-US", {
    notation: "compact",
    maximumFractionDigits: 1,
  });
}
const feePct = LOCK_FEE_BPS / 100;
const rewardsPct = LOCK_FEE_REWARDS_BPS / 100;
const teamPct = LOCK_FEE_TEAM_BPS / 100;
const earlyPenaltyPct = EARLY_UNLOCK_PENALTY_BPS / 100;
const earlyRewardsPct = EARLY_UNLOCK_PENALTY_REWARDS_BPS / 100;
const earlyTeamPct = EARLY_UNLOCK_PENALTY_TEAM_BPS / 100;
const earlyReturnedPct = 100 - earlyPenaltyPct;

const steps = [
  {
    icon: Coins,
    title: "Pick token & duration",
    body: "Choose any ERC-20 to lock and one of four lock lengths — 30, 90, 180, or 365 days.",
  },
  {
    icon: Wallet,
    title: `Pay a ${feePct}% fee in $LOSERS`,
    body: `The fee equals ${feePct}% of the USD value you're locking, paid in $LOSERS. The app shows you the exact amount before you confirm.`,
  },
  {
    icon: Lock,
    title: "Tokens locked & earning",
    body: "Your tokens are held safely on-chain until the unlock date. You accrue $LOSERS rewards the whole time.",
  },
  {
    icon: Gift,
    title: "Unlock & collect",
    body: "Once the timer hits zero, withdraw your tokens and claim the $LOSERS rewards you earned — in one click.",
  },
];

export default function Locker() {
  const stats = useLockerLiveStats();
  const liveStats = [
    {
      label: "Total Locks",
      value: isLive ? compact(stats.locksCount) : "Soon",
      icon: Lock,
    },
    {
      label: "Active Locks",
      value: isLive ? compact(stats.activeLocks) : "Soon",
      icon: Clock,
    },
    {
      label: "$LOSERS Rewards Paid",
      value: isLive ? compact(stats.totalRewardsPaid) : "Soon",
      icon: Gift,
    },
  ];
  return (
    <div className="min-h-screen bg-background text-foreground font-mono">
      <SiteNav />

      {/* Hero */}
      <header className="pt-32 pb-12 px-4 md:px-8 border-b border-border/50 bg-muted/10">
        <div className="max-w-5xl mx-auto">
          <div className="flex items-center gap-2 text-xs uppercase tracking-widest text-primary mb-4">
            <ShieldCheck className="w-4 h-4" /> Losers Locker
          </div>
          <h1 className="text-4xl md:text-6xl font-black uppercase tracking-tight text-foreground mb-4">
            Lock it. Prove it.
          </h1>
          <p className="text-muted-foreground text-base md:text-lg max-w-2xl">
            The cheapest way for meme projects on Monad to time-lock their
            tokens and prove they're not going anywhere. Lock any token for a
            fixed term, pay a flat {feePct}% fee in $LOSERS, and earn $LOSERS
            rewards for the whole lock.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <a
              href={isLive ? "#create" : undefined}
              aria-disabled={!isLive}
              className={`inline-flex items-center gap-2 bg-primary text-primary-foreground font-bold px-5 py-2.5 rounded-lg transition-colors ${
                isLive
                  ? "hover:bg-primary/90"
                  : "opacity-50 cursor-not-allowed pointer-events-none"
              }`}
            >
              <Lock className="w-4 h-4" />{" "}
              {isLive ? "Create a lock" : "Launching soon"}
            </a>
            <Link
              href="/docs"
              className="inline-flex items-center gap-2 bg-card border border-border text-foreground font-semibold px-5 py-2.5 rounded-lg hover:border-primary/40 transition-colors"
            >
              Read the docs <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          {!isLive && (
            <p className="mt-4 text-xs text-muted-foreground/80 flex items-center gap-2">
              <Sparkles className="w-3.5 h-3.5 text-secondary" />
              The locking contract is being finalized — this page shows exactly
              how it will work.
            </p>
          )}
        </div>
      </header>

      {/* Stats strip (preview until live) */}
      <section className="px-4 md:px-8 py-6 border-b border-border/50">
        <div className="max-w-5xl mx-auto grid grid-cols-1 sm:grid-cols-3 gap-4">
          {liveStats.map((s) => (
            <div
              key={s.label}
              className="bg-card border border-border rounded-lg px-5 py-4"
            >
              <div className="text-xs uppercase tracking-widest text-muted-foreground mb-1 flex items-center gap-2">
                <s.icon className="w-3.5 h-3.5" /> {s.label}
              </div>
              <div className="text-2xl font-black text-foreground">
                {s.value}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Interactive locker */}
      {isLive && (
        <section id="create" className="px-4 md:px-8 py-14 scroll-mt-24">
          <div className="max-w-5xl mx-auto">
            <h2 className="text-2xl md:text-3xl font-black uppercase tracking-tight mb-2">
              Lock your tokens
            </h2>
            <p className="text-muted-foreground mb-8 max-w-2xl">
              Pick a token, an amount, and a duration. We price it live and show
              your exact $LOSERS fee before you confirm.
            </p>
            <LockerWidget />
          </div>
        </section>
      )}

      {/* How it works */}
      <section className="px-4 md:px-8 py-14 border-t border-border/50">
        <div className="max-w-5xl mx-auto">
          <h2 className="text-2xl md:text-3xl font-black uppercase tracking-tight mb-2">
            How it works
          </h2>
          <p className="text-muted-foreground mb-8 max-w-2xl">
            Four steps, no middlemen, fully on-chain.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {steps.map((step, i) => (
              <div
                key={step.title}
                className="bg-card border border-border rounded-xl p-5 relative overflow-hidden"
              >
                <div className="text-5xl font-black text-primary/10 absolute top-2 right-3 select-none">
                  {i + 1}
                </div>
                <step.icon className="w-7 h-7 text-primary mb-3" />
                <h3 className="font-bold text-foreground mb-1.5">
                  {step.title}
                </h3>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  {step.body}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Fee breakdown */}
      <section className="px-4 md:px-8 py-14 border-t border-border/50 bg-muted/10">
        <div className="max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-10 items-center">
          <div>
            <h2 className="text-2xl md:text-3xl font-black uppercase tracking-tight mb-3">
              One flat fee. Split fairly.
            </h2>
            <p className="text-muted-foreground mb-6 leading-relaxed">
              You pay{" "}
              <span className="text-foreground font-bold">{feePct}%</span> of
              the USD value you're locking — and you pay it in $LOSERS. That fee
              is split straight down the middle to keep the ecosystem turning.
            </p>
            <ul className="space-y-3">
              <li className="flex items-start gap-3">
                <span className="mt-0.5 w-8 h-8 shrink-0 rounded-lg bg-secondary/15 border border-secondary/30 flex items-center justify-center">
                  <Gift className="w-4 h-4 text-secondary" />
                </span>
                <div>
                  <div className="font-bold text-foreground">
                    {rewardsPct}% → Rewards
                  </div>
                  <div className="text-sm text-muted-foreground">
                    Recycled to reward $LOSERS holders and lockers.
                  </div>
                </div>
              </li>
              <li className="flex items-start gap-3">
                <span className="mt-0.5 w-8 h-8 shrink-0 rounded-lg bg-primary/15 border border-primary/30 flex items-center justify-center">
                  <Users className="w-4 h-4 text-primary" />
                </span>
                <div>
                  <div className="font-bold text-foreground">
                    {teamPct}% → Team
                  </div>
                  <div className="text-sm text-muted-foreground">
                    Funds development and keeps the lights on.
                  </div>
                </div>
              </li>
            </ul>
          </div>

          {/* Visual split bar + worked example */}
          <div className="bg-card border border-border rounded-2xl p-6">
            <div className="text-xs uppercase tracking-widest text-muted-foreground mb-3">
              Fee on locked value
            </div>
            <div className="text-4xl font-black text-foreground mb-4">
              {feePct}%
            </div>
            <div className="flex h-3 rounded-full overflow-hidden mb-2">
              <div className="bg-secondary w-1/2" />
              <div className="bg-primary w-1/2" />
            </div>
            <div className="flex justify-between text-xs text-muted-foreground mb-6">
              <span className="text-secondary font-semibold">
                {rewardsPct}% rewards
              </span>
              <span className="text-primary font-semibold">
                {teamPct}% team
              </span>
            </div>

            <div className="border-t border-border/60 pt-4">
              <div className="text-xs uppercase tracking-widest text-muted-foreground mb-2">
                Example
              </div>
              <p className="text-sm text-muted-foreground leading-relaxed">
                Lock{" "}
                <span className="text-foreground font-semibold">$10,000</span>{" "}
                of a token →{" "}
                <span className="text-foreground font-semibold">$600</span> fee,
                paid in $LOSERS (<span className="text-secondary">$300</span>{" "}
                rewards + <span className="text-primary">$300</span> team).
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Duration & reward tiers */}
      <section className="px-4 md:px-8 py-14">
        <div className="max-w-5xl mx-auto">
          <h2 className="text-2xl md:text-3xl font-black uppercase tracking-tight mb-2">
            Lock longer, earn more
          </h2>
          <p className="text-muted-foreground mb-8 max-w-2xl">
            Reward is a multiple of the fee you pay — the longer you commit, the
            bigger the multiplier. Rewards are paid in $LOSERS when you unlock.
          </p>

          <div className="overflow-hidden rounded-xl border border-border">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-muted/30 text-muted-foreground uppercase text-xs tracking-widest">
                  <th className="text-left font-semibold px-4 py-3">
                    Lock duration
                  </th>
                  <th className="text-right font-semibold px-4 py-3">
                    Reward multiplier
                  </th>
                  <th className="text-right font-semibold px-4 py-3">
                    Reward on a $600 fee
                  </th>
                </tr>
              </thead>
              <tbody>
                {LOCK_DURATIONS.map((tier) => (
                  <tr
                    key={tier.days}
                    className="border-t border-border/60 hover:bg-muted/20 transition-colors"
                  >
                    <td className="px-4 py-3 font-semibold text-foreground flex items-center gap-2">
                      <Clock className="w-4 h-4 text-primary" /> {tier.label}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-foreground">
                      {tier.rewardLabel}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-secondary font-semibold">
                      <span className="inline-flex items-center gap-1 justify-end">
                        <TrendingUp className="w-3.5 h-3.5" />
                        {(600 * (tier.rewardBps / 10_000)).toLocaleString(
                          "en-US",
                          {
                            maximumFractionDigits: 0,
                          },
                        )}{" "}
                        $LOSERS
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-muted-foreground/70 mt-3">
            Multipliers are set on-chain and may be adjusted. Reward payouts
            depend on the available $LOSERS reward reserve.
          </p>
        </div>
      </section>

      {/* Early unlock */}
      <section className="px-4 md:px-8 py-14 border-t border-border/50 bg-muted/10">
        <div className="max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-10 items-center">
          <div>
            <div className="flex items-center gap-2 text-xs uppercase tracking-widest text-primary mb-4">
              <Sparkles className="w-4 h-4" /> Need out early?
            </div>
            <h2 className="text-2xl md:text-3xl font-black uppercase tracking-tight mb-3">
              Exit any time — for a price
            </h2>
            <p className="text-muted-foreground mb-4 leading-relaxed">
              Locks are meant to be held to term, but you're never trapped. You
              can unlock before the timer ends by paying a{" "}
              <span className="text-foreground font-bold">
                {earlyPenaltyPct}% penalty
              </span>{" "}
              on your locked principal. You get the other{" "}
              <span className="text-foreground font-bold">
                {earlyReturnedPct}%
              </span>{" "}
              back instantly, and the penalty is paid in the locked token
              itself.
            </p>
            <p className="text-muted-foreground leading-relaxed">
              Exiting early also{" "}
              <span className="text-foreground font-bold">
                forfeits the $LOSERS reward
              </span>{" "}
              you'd have earned at full term — the reward is only paid to locks
              that go the distance. Wait for the timer to hit zero and you pay
              no penalty and keep 100% of your tokens plus the full reward.
            </p>
          </div>

          {/* Penalty split visual */}
          <div className="bg-card border border-border rounded-2xl p-6">
            <div className="text-xs uppercase tracking-widest text-muted-foreground mb-3">
              Early-unlock penalty
            </div>
            <div className="text-4xl font-black text-foreground mb-4">
              {earlyPenaltyPct}%
            </div>
            <div className="flex h-3 rounded-full overflow-hidden mb-2">
              <div className="bg-secondary w-1/2" />
              <div className="bg-primary w-1/2" />
            </div>
            <div className="flex justify-between text-xs text-muted-foreground mb-6">
              <span className="text-secondary font-semibold">
                {earlyRewardsPct}% rewards
              </span>
              <span className="text-primary font-semibold">
                {earlyTeamPct}% team
              </span>
            </div>

            <div className="border-t border-border/60 pt-4">
              <div className="text-xs uppercase tracking-widest text-muted-foreground mb-2">
                Example
              </div>
              <p className="text-sm text-muted-foreground leading-relaxed">
                Unlock{" "}
                <span className="text-foreground font-semibold">10,000</span>{" "}
                tokens early → keep{" "}
                <span className="text-foreground font-semibold">
                  {((10_000 * earlyReturnedPct) / 100).toLocaleString("en-US")}
                </span>
                , penalty{" "}
                <span className="text-foreground font-semibold">
                  {((10_000 * earlyPenaltyPct) / 100).toLocaleString("en-US")}
                </span>{" "}
                (<span className="text-secondary">{earlyRewardsPct}%</span> +{" "}
                <span className="text-primary">{earlyTeamPct}%</span>), reward
                forfeited.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="px-4 md:px-8 pb-20">
        <div className="max-w-5xl mx-auto bg-gradient-to-br from-primary/10 to-secondary/10 border border-border rounded-2xl p-8 md:p-12 text-center">
          <h2 className="text-2xl md:text-3xl font-black uppercase tracking-tight mb-3">
            {isLive ? "Ready to lock?" : "Locker is launching soon"}
          </h2>
          <p className="text-muted-foreground max-w-xl mx-auto mb-6">
            {isLive
              ? "Connect your wallet, pick a duration, and lock your tokens in under a minute."
              : "The contract is being finalized and audited. Follow along and be first to lock when it goes live."}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <a
              href={isLive ? "#create" : undefined}
              aria-disabled={!isLive}
              className={`inline-flex items-center gap-2 bg-primary text-primary-foreground font-bold px-6 py-3 rounded-lg transition-colors ${
                isLive
                  ? "hover:bg-primary/90"
                  : "opacity-50 cursor-not-allowed pointer-events-none"
              }`}
            >
              <Lock className="w-4 h-4" />{" "}
              {isLive ? "Create a lock" : "Launching soon"}
            </a>
            <a
              href="https://t.me/+b7t2-IGR8oxjMjFh"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 bg-card border border-border text-foreground font-semibold px-6 py-3 rounded-lg hover:border-primary/40 transition-colors"
            >
              Get notified <ArrowRight className="w-4 h-4" />
            </a>
          </div>
        </div>
      </section>

      <SiteFooter />
    </div>
  );
}
