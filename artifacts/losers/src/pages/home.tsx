import React, { useState } from "react";
import { motion, useScroll, useTransform } from "framer-motion";
import {
  Copy,
  CheckCircle2,
  TrendingDown,
  Skull,
  Flame,
  Coins,
  Activity,
  Lock,
  Boxes,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Card, CardContent } from "@/components/ui/card";
import { SiteNav } from "@/components/site-nav";
import { SiteFooter } from "@/components/site-footer";

import mascotImg from "@/assets/mascot.png";
import sadTraderImg from "@/assets/sad-trader.png";

const CONTRACT_ADDRESS = "0x68f80416af610aa46d92b31f71B61671548a7777";

export default function Home() {
  const { toast } = useToast();
  const [copied, setCopied] = useState(false);
  const { scrollYProgress } = useScroll();

  const copyToClipboard = () => {
    navigator.clipboard.writeText(CONTRACT_ADDRESS);
    setCopied(true);
    toast({
      title: "Address Copied",
      description: "Now go lose some money anon.",
    });
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="min-h-screen relative font-sans selection:bg-primary/30">
      <SiteNav />

      <main className="relative z-10 pt-20">
        {/* HERO */}
        <section
          id="hero"
          className="min-h-[90dvh] px-4 md:px-8 flex flex-col items-center justify-center text-center relative max-w-7xl mx-auto"
        >
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(139,92,246,0.15),transparent_50%)] pointer-events-none" />

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, ease: "easeOut" }}
            className="relative z-10"
          >
            <h1 className="text-5xl sm:text-6xl md:text-7xl lg:text-8xl xl:text-9xl leading-[1.15] font-black uppercase tracking-tighter text-white mb-6 break-words">
              <span className="inline-block py-[0.1em]">WE BOUGHT</span>
              <br />
              <span className="inline-block py-[0.1em] pr-[0.08em] text-primary text-transparent bg-clip-text bg-gradient-to-r from-primary to-primary/70">
                THE TOP
              </span>
            </h1>
          </motion.div>

          <motion.div
            initial={{ y: 20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: 0.2, duration: 0.8 }}
            className="max-w-2xl mx-auto mb-12"
          >
            <p className="text-lg md:text-xl font-mono text-muted-foreground leading-relaxed">
              The official token for everyone who aped the wrong rug, missed the
              airdrop, and still comes back for more. Built blazing fast on{" "}
              <span className="text-primary font-bold">Monad</span> — now with
              staking <em className="not-italic text-primary">and</em> a token
              locker, so you can lose money and earn it back.
            </p>
          </motion.div>

          <div className="relative w-full max-w-md mx-auto aspect-square mb-12">
            <motion.div
              animate={{ y: [0, -15, 0] }}
              transition={{ repeat: Infinity, duration: 6, ease: "easeInOut" }}
              className="w-full h-full relative"
            >
              <img
                src={mascotImg}
                alt="Mascot"
                className="w-full h-full object-contain filter drop-shadow-[0_0_40px_rgba(139,92,246,0.2)]"
              />
            </motion.div>
          </div>

          <div className="flex flex-col sm:flex-row gap-4 w-full max-w-md mx-auto z-20">
            <a
              href="https://nad.fun/tokens/0x68f80416af610aa46d92b31f71B61671548a7777"
              target="_blank"
              rel="noopener noreferrer"
              className="flex-1 bg-primary text-primary-foreground font-bold uppercase py-4 rounded-xl shadow-[0_0_20px_rgba(139,92,246,0.3)] hover:shadow-[0_0_30px_rgba(139,92,246,0.5)] hover:-translate-y-0.5 transition-all text-center"
            >
              Buy $LOSERS
            </a>
            <button
              onClick={copyToClipboard}
              className="flex-1 bg-card text-foreground font-bold uppercase py-4 rounded-xl border border-border hover:bg-muted transition-colors flex items-center justify-center gap-2"
            >
              {copied ? (
                <CheckCircle2 className="w-5 h-5 text-secondary" />
              ) : (
                <Copy className="w-5 h-5 text-muted-foreground" />
              )}
              Copy CA
            </button>
          </div>
        </section>

        {/* WHY WE LOSE */}
        <section
          id="about"
          className="py-24 px-4 md:px-8 max-w-6xl mx-auto relative"
        >
          <div className="text-center mb-16">
            <h2 className="text-4xl md:text-6xl font-black uppercase tracking-tight mb-4">
              Why We Lose
            </h2>
            <p className="text-muted-foreground font-mono text-lg max-w-2xl mx-auto">
              Embracing the permanent underperformance.
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-6">
            <Card className="bg-card/50 border-border backdrop-blur-sm hover:border-primary/50 transition-colors">
              <CardContent className="p-8">
                <div className="w-12 h-12 rounded-lg bg-primary/10 flex items-center justify-center mb-6">
                  <Lock className="w-6 h-6 text-primary" />
                </div>
                <h3 className="text-2xl font-bold mb-3 text-foreground">
                  Stake &amp; Cope
                </h3>
                <p className="font-mono text-muted-foreground leading-relaxed">
                  Stake your bags, earn more bags. Passive income while we wait
                  for the chart to recover (it won't), fed by fees from everyone
                  who panics before you.
                </p>
              </CardContent>
            </Card>

            <Card className="bg-card/50 border-border backdrop-blur-sm hover:border-primary/50 transition-colors">
              <CardContent className="p-8">
                <div className="w-12 h-12 rounded-lg bg-primary/10 flex items-center justify-center mb-6">
                  <Boxes className="w-6 h-6 text-primary" />
                </div>
                <h3 className="text-2xl font-bold mb-3 text-foreground">
                  Lock &amp; Prove
                </h3>
                <p className="font-mono text-muted-foreground leading-relaxed">
                  The $LOSERS Locker time-locks any token on Monad. Pay a flat
                  6% in $LOSERS, earn rewards back, and prove on-chain you're
                  not running — all in a public directory.
                </p>
              </CardContent>
            </Card>

            <Card className="bg-card/50 border-border backdrop-blur-sm hover:border-primary/50 transition-colors">
              <CardContent className="p-8">
                <div className="w-12 h-12 rounded-lg bg-primary/10 flex items-center justify-center mb-6">
                  <Flame className="w-6 h-6 text-primary" />
                </div>
                <h3 className="text-2xl font-bold mb-3 text-foreground">
                  Burn Baby Burn
                </h3>
                <p className="font-mono text-muted-foreground leading-relaxed">
                  Our portfolios are already ash, so we're burning 104M tokens
                  (10.4% of total supply) and renouncing ownership.
                </p>
              </CardContent>
            </Card>
          </div>
        </section>

        {/* MEME GALLERY */}
        <section
          id="gallery"
          className="py-24 px-4 bg-muted/30 border-y border-border/50"
        >
          <div className="max-w-6xl mx-auto">
            <div className="grid md:grid-cols-2 gap-12 items-center">
              <div className="relative p-2 bg-card border border-border rounded-2xl overflow-hidden shadow-2xl">
                <img
                  src={sadTraderImg}
                  alt="Sad Trader"
                  className="w-full h-auto rounded-xl grayscale-[0.2] contrast-125"
                />
              </div>

              <div className="space-y-8 font-mono text-lg p-4">
                <h2 className="text-4xl font-black uppercase tracking-tight text-foreground font-sans">
                  Hall of Shame
                </h2>
                <p className="text-muted-foreground">If you've ever:</p>
                <ul className="space-y-4">
                  <li className="flex items-start gap-3">
                    <TrendingDown className="w-5 h-5 shrink-0 text-destructive mt-1" />
                    <span className="text-foreground/80">
                      Bought an influencer shill 5 minutes before the dump
                    </span>
                  </li>
                  <li className="flex items-start gap-3">
                    <TrendingDown className="w-5 h-5 shrink-0 text-destructive mt-1" />
                    <span className="text-foreground/80">
                      Faded a 1000x because "the website looked ugly"
                    </span>
                  </li>
                  <li className="flex items-start gap-3">
                    <TrendingDown className="w-5 h-5 shrink-0 text-destructive mt-1" />
                    <span className="text-foreground/80">
                      Round-tripped life changing money back to zero
                    </span>
                  </li>
                </ul>
                <div className="pt-4 border-t border-border/50">
                  <p className="text-xl font-bold text-primary font-sans uppercase tracking-widest">
                    You are a $LOSER.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* TOKENOMICS */}
        <section
          id="tokenomics"
          className="py-24 px-4 md:px-8 max-w-5xl mx-auto"
        >
          <div className="text-center mb-16">
            <h2 className="text-4xl md:text-6xl font-black uppercase tracking-tight mb-4">
              Tokenomics
            </h2>
            <p className="font-mono text-muted-foreground text-lg">
              Math is hard. We made it easy.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 max-w-4xl mx-auto mb-12">
            <Card className="bg-card border-border text-center hover:border-primary/50 transition-colors">
              <CardContent className="p-8">
                <Coins className="w-9 h-9 text-primary mx-auto mb-5" />
                <div className="text-5xl font-black text-foreground mb-2">
                  1B
                </div>
                <div className="font-mono font-medium text-muted-foreground uppercase tracking-widest text-sm">
                  Total Supply
                </div>
              </CardContent>
            </Card>
            <Card className="bg-card border-border text-center hover:border-primary/50 transition-colors">
              <CardContent className="p-8">
                <Activity className="w-9 h-9 text-primary mx-auto mb-5" />
                <div className="text-5xl font-black text-foreground mb-2">
                  636M
                </div>
                <div className="font-mono font-medium text-muted-foreground uppercase tracking-widest text-sm">
                  Public Circulating
                </div>
              </CardContent>
            </Card>
            <Card className="bg-card border-border text-center hover:border-primary/50 transition-colors">
              <CardContent className="p-8">
                <Lock className="w-9 h-9 text-primary mx-auto mb-5" />
                <div className="text-5xl font-black text-foreground mb-2">
                  364M
                </div>
                <div className="font-mono font-medium text-muted-foreground uppercase tracking-widest text-sm">
                  Project Bucket (LP)
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="max-w-4xl mx-auto">
            <div className="flex items-baseline justify-between mb-4 px-2">
              <div className="font-mono text-xs uppercase tracking-widest text-primary">
                Project bucket allocation
              </div>
              <div className="font-mono text-xs text-muted-foreground">
                364,000,000 $LOSERS · 36.4% of total supply
              </div>
            </div>
            <div className="space-y-3">
              {[
                {
                  label: "Staking Rewards",
                  amount: "100,000,000",
                  pct: 10.0,
                  note: "Self-funding staking pool",
                  color: "bg-primary",
                },
                {
                  label: "Liquidity Lock",
                  amount: "100,000,000",
                  pct: 10.0,
                  note: "Project LP, locked on-chain",
                  color: "bg-primary/60",
                },
                {
                  label: "Burn",
                  amount: "104,000,000",
                  pct: 10.4,
                  note: "Removed from circulation, forever",
                  color: "bg-secondary",
                },
                {
                  label: "Team Wallet",
                  amount: "60,000,000",
                  pct: 6.0,
                  note: "Long-term aligned, public address",
                  color: "bg-secondary/60",
                },
              ].map((row) => (
                <div
                  key={row.label}
                  className="bg-card border border-border rounded-2xl p-5"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
                    <div className="flex items-baseline gap-3">
                      <span className="text-lg font-bold text-foreground">
                        {row.label}
                      </span>
                      <span className="font-mono text-xs text-muted-foreground">
                        {row.note}
                      </span>
                    </div>
                    <div className="flex items-baseline gap-3">
                      <span className="font-mono text-sm text-muted-foreground">
                        {row.amount}
                      </span>
                      <span className="font-mono text-base font-bold text-primary tabular-nums">
                        {row.pct}%
                      </span>
                    </div>
                  </div>
                  <div className="h-2 w-full bg-muted/60 rounded-full overflow-hidden">
                    <div
                      className={`h-full ${row.color} rounded-full`}
                      style={{ width: `${row.pct}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
            <p className="font-mono text-xs text-muted-foreground/70 text-center mt-6">
              1,000,000,000 total · 636M held by the public · 364M held by the
              project & team · Dev allocation removed · Mint authority
              renounced
            </p>
            <p className="font-mono text-xs text-muted-foreground/50 text-center mt-2">
              2-year reward streams · Staking: 30M (yr 1) + 20M (yr 2) · Locker:
              30M (yr 1) + 20M (yr 2) · 100M total · verifiable on-chain via
              Sablier
            </p>
          </div>
        </section>

        {/* ROADMAP */}
        <section
          id="roadmap"
          className="py-24 px-4 md:px-8 bg-muted/20 border-t border-border/50"
        >
          <div className="max-w-5xl mx-auto">
            <div className="text-center mb-16">
              <h2 className="text-4xl md:text-6xl font-black uppercase tracking-tight mb-4">
                The Plan
              </h2>
              <p className="font-mono text-muted-foreground text-lg">
                Six phases. No metaverse, no AI agent, no DAO vote on the color
                of the logo.
              </p>
            </div>

            <div className="relative">
              {/* spine */}
              <div className="hidden md:block absolute left-[27px] top-2 bottom-2 w-px bg-gradient-to-b from-secondary via-primary to-border" />
              <div className="space-y-6">
                {[
                  {
                    phase: "Phase 0",
                    title: "Launch on Monad",
                    desc: "Mint 1B supply, seed 325M into the project bucket at launch, burn 104M, renounce mint authority. The contract speaks for itself.",
                    status: "done",
                  },
                  {
                    phase: "Phase 1",
                    title: "Staking Goes Live",
                    desc: "Self-funding rewards, 5-day cooldown, 1,000,000 $LOSERS cap per wallet (temporary anti-whale cap through 2026-06-11, then 5M). Sourcify-verified on mainnet.",
                    status: "done",
                  },
                  {
                    phase: "Phase 2",
                    title: "The $LOSERS Locker",
                    desc: "Time-lock any token on Monad for a fixed term, pay a flat 6% fee in $LOSERS, and earn rewards back. Every lock is published in a public directory with owner-editable metadata.",
                    status: "done",
                  },
                  {
                    phase: "Phase 3",
                    title: "Liquidity & Listings",
                    desc: "DEX aggregator integrations, price feeds, a basic on-chain analytics dashboard, and broader wallet support.",
                    status: "in-progress",
                  },
                  {
                    phase: "Phase 4",
                    title: "Community Treasury",
                    desc: "Marketing, partnerships, and content funded by the 0.5% team fee. Proposals from anyone who actually holds bags.",
                    status: "planned",
                  },
                  {
                    phase: "Phase 5",
                    title: "Whatever You Want",
                    desc: "We renounced control. The protocol keeps running. The community decides what comes next, or doesn't.",
                    status: "planned",
                  },
                ].map((item, i) => {
                  const statusStyles = {
                    done: {
                      dot: "bg-secondary border-secondary",
                      pill: "bg-secondary/15 text-secondary border-secondary/30",
                      label: "Shipped",
                    },
                    "in-progress": {
                      dot: "bg-primary border-primary animate-pulse",
                      pill: "bg-primary/15 text-primary border-primary/30",
                      label: "In progress",
                    },
                    planned: {
                      dot: "bg-muted border-border",
                      pill: "bg-muted text-muted-foreground border-border",
                      label: "Planned",
                    },
                  }[item.status]!;
                  return (
                    <div key={i} className="flex gap-5 md:gap-8 items-stretch">
                      <div className="flex flex-col items-center">
                        <div
                          className={`w-14 h-14 rounded-full shrink-0 border-2 ${statusStyles.dot} flex items-center justify-center font-mono font-bold text-background text-xs uppercase tracking-wide shadow-lg`}
                        >
                          {`0${i}`}
                        </div>
                      </div>
                      <div className="bg-card border border-border p-6 rounded-2xl flex-1 hover:border-primary/40 transition-colors">
                        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                          <div className="flex items-center gap-3">
                            <span className="font-mono text-xs uppercase tracking-widest text-muted-foreground">
                              {item.phase}
                            </span>
                            <span
                              className={`font-mono text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full border ${statusStyles.pill}`}
                            >
                              {statusStyles.label}
                            </span>
                          </div>
                        </div>
                        <h3 className="text-xl font-bold text-foreground mb-2">
                          {item.title}
                        </h3>
                        <p className="font-mono text-muted-foreground text-sm leading-relaxed">
                          {item.desc}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        <SiteFooter />
      </main>
    </div>
  );
}
