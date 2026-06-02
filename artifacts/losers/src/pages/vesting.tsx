import React from "react";
import { Link } from "wouter";
import {
  CalendarClock,
  ShieldCheck,
  Coins,
  Clock,
  ArrowRight,
  Wallet,
  Users,
  Sparkles,
  Lock,
  TrendingDown,
} from "lucide-react";
import { SiteNav } from "@/components/site-nav";
import { SiteFooter } from "@/components/site-footer";
import { VestingWidget, useVestingLiveStats } from "@/components/vesting-app";
import { VESTING_ADDRESS, VESTING_FEE_BPS } from "@/lib/contracts";

const isLive = !!VESTING_ADDRESS;

function compact(n: number) {
  if (!Number.isFinite(n)) return "0";
  return n.toLocaleString("en-US", { notation: "compact", maximumFractionDigits: 1 });
}
const feePct = VESTING_FEE_BPS / 100;

const steps = [
  {
    icon: Coins,
    title: "Pick token & amount",
    body: "Choose any ERC-20 to vest and the total amount you want to release over time.",
  },
  {
    icon: Users,
    title: "Set beneficiary & schedule",
    body: "Pick who receives the tokens, the vesting duration, and an optional cliff before unlocks begin.",
  },
  {
    icon: Wallet,
    title: `Pay a ${feePct}% fee in $LOSERS`,
    body: `The fee equals ${feePct}% of the USD value you're vesting, paid in $LOSERS. You see the exact amount before you confirm.`,
  },
  {
    icon: TrendingDown,
    title: "Tokens vest & release",
    body: "Tokens unlock linearly on the schedule. The beneficiary claims whatever has vested, any time — no clawback, ever.",
  },
];

export default function Vesting() {
  const stats = useVestingLiveStats();
  const liveStats = [
    { label: "Total Schedules", value: isLive ? compact(stats.schedulesCount) : "Soon", icon: CalendarClock },
    { label: "Active Schedules", value: isLive ? compact(stats.activeSchedules) : "Soon", icon: Clock },
    { label: "$LOSERS Fees Collected", value: isLive ? compact(stats.totalFeesCollected) : "Soon", icon: Coins },
  ];

  return (
    <div className="min-h-screen bg-background text-foreground font-mono">
      <SiteNav />

      {/* Hero */}
      <header className="pt-32 pb-12 px-4 md:px-8 border-b border-border/50 bg-muted/10">
        <div className="max-w-5xl mx-auto">
          <div className="flex items-center gap-2 text-xs uppercase tracking-widest text-primary mb-4">
            <ShieldCheck className="w-4 h-4" /> Losers Vesting
          </div>
          <h1 className="text-4xl md:text-6xl font-black uppercase tracking-tight text-foreground mb-4">
            Vest it. Mean it.
          </h1>
          <p className="text-muted-foreground text-base md:text-lg max-w-2xl">
            Irrevocable, on-chain token vesting for teams and contributors on Monad.
            Release any token linearly over time, with an optional cliff, and prove the
            tokens are locked to a schedule. Pay a flat {feePct}% fee in $LOSERS — once.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <a
              href={isLive ? "#create" : undefined}
              aria-disabled={!isLive}
              className={`inline-flex items-center gap-2 bg-primary text-primary-foreground font-bold px-5 py-2.5 rounded-lg transition-colors ${
                isLive ? "hover:bg-primary/90" : "opacity-50 cursor-not-allowed pointer-events-none"
              }`}
            >
              <CalendarClock className="w-4 h-4" /> {isLive ? "Create a schedule" : "Launching soon"}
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
              The vesting contract is being finalized — this page shows exactly how it will work.
            </p>
          )}
        </div>
      </header>

      {/* Stats strip */}
      <section className="px-4 md:px-8 py-6 border-b border-border/50">
        <div className="max-w-5xl mx-auto grid grid-cols-1 sm:grid-cols-3 gap-4">
          {liveStats.map((s) => (
            <div key={s.label} className="bg-card border border-border rounded-lg px-5 py-4">
              <div className="text-xs uppercase tracking-widest text-muted-foreground mb-1 flex items-center gap-2">
                <s.icon className="w-3.5 h-3.5" /> {s.label}
              </div>
              <div className="text-2xl font-black text-foreground">{s.value}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Interactive vesting */}
      {isLive && (
        <section id="create" className="px-4 md:px-8 py-14 scroll-mt-24">
          <div className="max-w-5xl mx-auto">
            <h2 className="text-2xl md:text-3xl font-black uppercase tracking-tight mb-2">
              Vest your tokens
            </h2>
            <p className="text-muted-foreground mb-8 max-w-2xl">
              Set a token, an amount, a beneficiary, and a schedule. We price it live and show
              your exact $LOSERS fee before you confirm.
            </p>
            <VestingWidget />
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
                <h3 className="font-bold text-foreground mb-1.5">{step.title}</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">{step.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Why irrevocable */}
      <section className="px-4 md:px-8 py-14 border-t border-border/50 bg-muted/10">
        <div className="max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-10 items-center">
          <div>
            <h2 className="text-2xl md:text-3xl font-black uppercase tracking-tight mb-3">
              Irrevocable by design
            </h2>
            <p className="text-muted-foreground mb-6 leading-relaxed">
              Once a schedule is created, the tokens belong to the beneficiary and vest on the
              agreed curve. Neither the creator nor the contract owner can claw them back. That's
              the whole point — a vesting promise you can actually verify.
            </p>
            <ul className="space-y-3">
              <li className="flex items-start gap-3">
                <span className="mt-0.5 w-8 h-8 shrink-0 rounded-lg bg-secondary/15 border border-secondary/30 flex items-center justify-center">
                  <Lock className="w-4 h-4 text-secondary" />
                </span>
                <div>
                  <div className="font-bold text-foreground">No clawback</div>
                  <div className="text-sm text-muted-foreground">
                    Custodied principal can never be withdrawn except by vesting to the beneficiary.
                  </div>
                </div>
              </li>
              <li className="flex items-start gap-3">
                <span className="mt-0.5 w-8 h-8 shrink-0 rounded-lg bg-primary/15 border border-primary/30 flex items-center justify-center">
                  <TrendingDown className="w-4 h-4 text-primary" />
                </span>
                <div>
                  <div className="font-bold text-foreground">Linear with optional cliff</div>
                  <div className="text-sm text-muted-foreground">
                    Nothing unlocks until the cliff; after that, tokens stream linearly to the end date.
                  </div>
                </div>
              </li>
            </ul>
          </div>

          <div className="bg-card border border-border rounded-2xl p-6">
            <div className="text-xs uppercase tracking-widest text-muted-foreground mb-3">
              One flat fee
            </div>
            <div className="text-4xl font-black text-foreground mb-2">{feePct}%</div>
            <p className="text-sm text-muted-foreground leading-relaxed mb-4">
              Charged once, on the USD value you're vesting, paid in $LOSERS. Split 50/50 between
              the rewards reserve and the team — same model as the Locker. There are no further
              fees: the beneficiary receives 100% of the vested tokens.
            </p>
            <div className="border-t border-border/60 pt-4">
              <div className="text-xs uppercase tracking-widest text-muted-foreground mb-2">Example</div>
              <p className="text-sm text-muted-foreground leading-relaxed">
                Vest <span className="text-foreground font-semibold">$10,000</span> of a token over
                12 months → a one-time{" "}
                <span className="text-foreground font-semibold">$600</span> fee, paid in $LOSERS.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="px-4 md:px-8 py-20">
        <div className="max-w-5xl mx-auto bg-gradient-to-br from-primary/10 to-secondary/10 border border-border rounded-2xl p-8 md:p-12 text-center">
          <h2 className="text-2xl md:text-3xl font-black uppercase tracking-tight mb-3">
            {isLive ? "Ready to vest?" : "Vesting is launching soon"}
          </h2>
          <p className="text-muted-foreground max-w-xl mx-auto mb-6">
            {isLive
              ? "Connect your wallet, set a schedule, and create irrevocable vesting in under a minute."
              : "The contract is being finalized. Follow along and be first to vest when it goes live."}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <a
              href={isLive ? "#create" : undefined}
              aria-disabled={!isLive}
              className={`inline-flex items-center gap-2 bg-primary text-primary-foreground font-bold px-6 py-3 rounded-lg transition-colors ${
                isLive ? "hover:bg-primary/90" : "opacity-50 cursor-not-allowed pointer-events-none"
              }`}
            >
              <CalendarClock className="w-4 h-4" /> {isLive ? "Create a schedule" : "Launching soon"}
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
