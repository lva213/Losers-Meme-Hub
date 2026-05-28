import React, { useState } from "react";
import { Link } from "wouter";
import { motion, useScroll, useTransform } from "framer-motion";
import { Copy, CheckCircle2, TrendingDown, Skull, Flame, Coins, Activity, Lock } from "lucide-react";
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
        <section id="hero" className="min-h-[90dvh] px-4 md:px-8 flex flex-col items-center justify-center text-center relative max-w-7xl mx-auto">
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
              <span className="inline-block py-[0.1em] pr-[0.08em] text-primary text-transparent bg-clip-text bg-gradient-to-r from-primary to-primary/70">THE TOP</span>
            </h1>
          </motion.div>

          <motion.div
            initial={{ y: 20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: 0.2, duration: 0.8 }}
            className="max-w-2xl mx-auto mb-12"
          >
            <p className="text-lg md:text-xl font-mono text-muted-foreground leading-relaxed">
              The official token for everyone who aped the wrong rug, missed the airdrop, and still comes back for more. Built blazing fast on <span className="text-primary font-bold">Monad</span> — now with staking, so you can lose money <em className="not-italic text-primary">and</em> earn it back.
            </p>
          </motion.div>

          <div className="relative w-full max-w-md mx-auto aspect-square mb-12">
            <motion.div
              animate={{ y: [0, -15, 0] }}
              transition={{ repeat: Infinity, duration: 6, ease: "easeInOut" }}
              className="w-full h-full relative"
            >
              <img src={mascotImg} alt="Mascot" className="w-full h-full object-contain filter drop-shadow-[0_0_40px_rgba(139,92,246,0.2)]" />
            </motion.div>
          </div>

          <div className="flex flex-col sm:flex-row gap-4 w-full max-w-md mx-auto z-20">
            <button className="flex-1 bg-primary text-primary-foreground font-bold uppercase py-4 rounded-xl shadow-[0_0_20px_rgba(139,92,246,0.3)] hover:shadow-[0_0_30px_rgba(139,92,246,0.5)] hover:-translate-y-0.5 transition-all">
              Buy $LOSERS
            </button>
            <button 
              onClick={copyToClipboard}
              className="flex-1 bg-card text-foreground font-bold uppercase py-4 rounded-xl border border-border hover:bg-muted transition-colors flex items-center justify-center gap-2"
            >
              {copied ? <CheckCircle2 className="w-5 h-5 text-secondary" /> : <Copy className="w-5 h-5 text-muted-foreground" />}
              Copy CA
            </button>
          </div>
        </section>

        {/* WHY WE LOSE */}
        <section id="about" className="py-24 px-4 md:px-8 max-w-6xl mx-auto relative">
          <div className="text-center mb-16">
            <h2 className="text-4xl md:text-6xl font-black uppercase tracking-tight mb-4">
              Why We Lose
            </h2>
            <p className="text-muted-foreground font-mono text-lg max-w-2xl mx-auto">Embracing the permanent underperformance.</p>
          </div>

          <div className="grid md:grid-cols-2 gap-6">
            <Card className="bg-card/50 border-border backdrop-blur-sm hover:border-primary/50 transition-colors">
              <CardContent className="p-8">
                <div className="w-12 h-12 rounded-lg bg-primary/10 flex items-center justify-center mb-6">
                  <Lock className="w-6 h-6 text-primary" />
                </div>
                <h3 className="text-2xl font-bold mb-3 text-foreground">Stake &amp; Cope</h3>
                <p className="font-mono text-muted-foreground leading-relaxed">
                  Stake your bags, earn more bags. The only utility a $LOSER needs — passive income while we wait for the chart to recover (it won't).
                </p>
              </CardContent>
            </Card>

            <Card className="bg-card/50 border-border backdrop-blur-sm hover:border-primary/50 transition-colors">
              <CardContent className="p-8">
                <div className="w-12 h-12 rounded-lg bg-primary/10 flex items-center justify-center mb-6">
                  <Flame className="w-6 h-6 text-primary" />
                </div>
                <h3 className="text-2xl font-bold mb-3 text-foreground">Burn Baby Burn</h3>
                <p className="font-mono text-muted-foreground leading-relaxed">
                  Our portfolios are already ash, so we're burning 100M tokens (37.6% of the project bucket) and renouncing ownership.
                </p>
              </CardContent>
            </Card>
          </div>
        </section>

        {/* MEME GALLERY */}
        <section id="gallery" className="py-24 px-4 bg-muted/30 border-y border-border/50">
          <div className="max-w-6xl mx-auto">
            <div className="grid md:grid-cols-2 gap-12 items-center">
              <div className="relative p-2 bg-card border border-border rounded-2xl overflow-hidden shadow-2xl">
                <img src={sadTraderImg} alt="Sad Trader" className="w-full h-auto rounded-xl grayscale-[0.2] contrast-125" />
              </div>

              <div className="space-y-8 font-mono text-lg p-4">
                <h2 className="text-4xl font-black uppercase tracking-tight text-foreground font-sans">
                  Hall of Shame
                </h2>
                <p className="text-muted-foreground">If you've ever:</p>
                <ul className="space-y-4">
                  <li className="flex items-start gap-3">
                    <TrendingDown className="w-5 h-5 shrink-0 text-destructive mt-1" />
                    <span className="text-foreground/80">Bought an influencer shill 5 minutes before the dump</span>
                  </li>
                  <li className="flex items-start gap-3">
                    <TrendingDown className="w-5 h-5 shrink-0 text-destructive mt-1" />
                    <span className="text-foreground/80">Faded a 1000x because "the website looked ugly"</span>
                  </li>
                  <li className="flex items-start gap-3">
                    <TrendingDown className="w-5 h-5 shrink-0 text-destructive mt-1" />
                    <span className="text-foreground/80">Round-tripped life changing money back to zero</span>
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
        <section id="tokenomics" className="py-24 px-4 md:px-8 max-w-5xl mx-auto">
          <div className="text-center mb-16">
            <h2 className="text-4xl md:text-6xl font-black uppercase tracking-tight mb-4">
              Tokenomics
            </h2>
            <p className="font-mono text-muted-foreground text-lg">Math is hard. We made it easy.</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 max-w-4xl mx-auto mb-12">
            <Card className="bg-card border-border text-center hover:border-primary/50 transition-colors">
              <CardContent className="p-8">
                <Coins className="w-9 h-9 text-primary mx-auto mb-5" />
                <div className="text-5xl font-black text-foreground mb-2">1B</div>
                <div className="font-mono font-medium text-muted-foreground uppercase tracking-widest text-sm">Total Supply</div>
              </CardContent>
            </Card>
            <Card className="bg-card border-border text-center hover:border-primary/50 transition-colors">
              <CardContent className="p-8">
                <Activity className="w-9 h-9 text-primary mx-auto mb-5" />
                <div className="text-5xl font-black text-foreground mb-2">734M</div>
                <div className="font-mono font-medium text-muted-foreground uppercase tracking-widest text-sm">Public Circulating</div>
              </CardContent>
            </Card>
            <Card className="bg-card border-border text-center hover:border-primary/50 transition-colors">
              <CardContent className="p-8">
                <Lock className="w-9 h-9 text-primary mx-auto mb-5" />
                <div className="text-5xl font-black text-foreground mb-2">266M</div>
                <div className="font-mono font-medium text-muted-foreground uppercase tracking-widest text-sm">Project Bucket (LP)</div>
              </CardContent>
            </Card>
          </div>

          <div className="max-w-4xl mx-auto">
            <div className="flex items-baseline justify-between mb-4 px-2">
              <div className="font-mono text-xs uppercase tracking-widest text-primary">Project bucket allocation</div>
              <div className="font-mono text-xs text-muted-foreground">266,000,000 $LOSERS · 26.6% of total supply</div>
            </div>
            <div className="space-y-3">
              {[
                { label: "Staking Rewards", amount: "101,000,000", pct: 38.0, note: "40M now + 61M streamed later",           color: "bg-primary" },
                { label: "Burn",            amount: "100,000,000", pct: 37.6, note: "Removed from circulation, forever",      color: "bg-secondary" },
                { label: "Dev Wallet",      amount: "50,000,000",  pct: 18.8, note: "Development, infrastructure, operations", color: "bg-primary/60" },
                { label: "Team Wallet",     amount: "15,000,000",  pct: 5.6,  note: "Long-term aligned, public address",       color: "bg-secondary/60" },
              ].map((row) => (
                <div key={row.label} className="bg-card border border-border rounded-2xl p-5">
                  <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
                    <div className="flex items-baseline gap-3">
                      <span className="text-lg font-bold text-foreground">{row.label}</span>
                      <span className="font-mono text-xs text-muted-foreground">{row.note}</span>
                    </div>
                    <div className="flex items-baseline gap-3">
                      <span className="font-mono text-sm text-muted-foreground">{row.amount}</span>
                      <span className="font-mono text-base font-bold text-primary tabular-nums">{row.pct}%</span>
                    </div>
                  </div>
                  <div className="h-2 w-full bg-muted/60 rounded-full overflow-hidden">
                    <div className={`h-full ${row.color} rounded-full`} style={{ width: `${row.pct}%` }} />
                  </div>
                </div>
              ))}
            </div>
            <p className="font-mono text-xs text-muted-foreground/70 text-center mt-6">
              1,000,000,000 total · 734M held by the public · 266M held & deployed by the project · Mint authority renounced
            </p>
          </div>
        </section>

        {/* ROADMAP */}
        <section id="roadmap" className="py-24 px-4 md:px-8 bg-muted/20 border-t border-border/50">
          <div className="max-w-5xl mx-auto">
            <div className="text-center mb-16">
              <h2 className="text-4xl md:text-6xl font-black uppercase tracking-tight mb-4">
                The Plan
              </h2>
              <p className="font-mono text-muted-foreground text-lg">
                Five phases. No metaverse, no AI agent, no DAO vote on the color of the logo.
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
                    desc: "Mint 1B supply, seed 266M into the project bucket, burn 100M, renounce mint authority. The contract speaks for itself.",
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
                    title: "Liquidity & Listings",
                    desc: "DEX aggregator integrations, price feeds, a basic on-chain analytics dashboard, and broader wallet support.",
                    status: "in-progress",
                  },
                  {
                    phase: "Phase 3",
                    title: "Community Treasury",
                    desc: "Marketing, partnerships, and content funded by the 0.5% team fee. Proposals from anyone who actually holds bags.",
                    status: "planned",
                  },
                  {
                    phase: "Phase 4",
                    title: "Whatever You Want",
                    desc: "We renounced control. The protocol keeps running. The community decides what comes next, or doesn't.",
                    status: "planned",
                  },
                ].map((item, i) => {
                  const statusStyles = {
                    "done":        { dot: "bg-secondary border-secondary",          pill: "bg-secondary/15 text-secondary border-secondary/30",   label: "Shipped" },
                    "in-progress": { dot: "bg-primary border-primary animate-pulse", pill: "bg-primary/15 text-primary border-primary/30",         label: "In progress" },
                    "planned":     { dot: "bg-muted border-border",                  pill: "bg-muted text-muted-foreground border-border",         label: "Planned" },
                  }[item.status]!;
                  return (
                    <div key={i} className="flex gap-5 md:gap-8 items-stretch">
                      <div className="flex flex-col items-center">
                        <div className={`w-14 h-14 rounded-full shrink-0 border-2 ${statusStyles.dot} flex items-center justify-center font-mono font-bold text-background text-xs uppercase tracking-wide shadow-lg`}>
                          {`0${i}`}
                        </div>
                      </div>
                      <div className="bg-card border border-border p-6 rounded-2xl flex-1 hover:border-primary/40 transition-colors">
                        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                          <div className="flex items-center gap-3">
                            <span className="font-mono text-xs uppercase tracking-widest text-muted-foreground">{item.phase}</span>
                            <span className={`font-mono text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full border ${statusStyles.pill}`}>
                              {statusStyles.label}
                            </span>
                          </div>
                        </div>
                        <h3 className="text-xl font-bold text-foreground mb-2">{item.title}</h3>
                        <p className="font-mono text-muted-foreground text-sm leading-relaxed">{item.desc}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="py-24 px-4 md:px-8 max-w-3xl mx-auto">
          <div className="text-center mb-12">
            <h2 className="text-4xl md:text-6xl font-black uppercase tracking-tight mb-4">FAQ</h2>
            <p className="font-mono text-muted-foreground text-lg">
              The honest answers. For long-form, see the <Link href="/docs" className="text-primary hover:underline">docs</Link>.
            </p>
          </div>

          <div className="space-y-8">
            {[
              {
                category: "The Project",
                items: [
                  { q: "Is this a rug?", a: "100M tokens are burned, 101M are committed to the staking reward pool, and mint authority is renounced. The staking contract is verified on Sourcify and its admin can only adjust fees within a 10% hard cap. The remaining trust assumption is a single owner EOA — disclosed up front, not hidden." },
                  { q: "Why Monad?", a: "Cheap, fast, parallel EVM. Staking, claiming, and unstaking only make sense on a chain where gas isn't the same order of magnitude as the rewards. Monad delivers that and keeps full Solidity compatibility." },
                  { q: "Is there actually utility?", a: "Staking. Lock $LOSERS, earn $LOSERS from every other holder's entries and exits. That's the entire product. No fake metaverse, no AI agent, no gamified governance." },
                ],
              },
              {
                category: "Staking",
                items: [
                  { q: "How are rewards funded?", a: "Every stake pays a 2% fee that goes straight to the reward pool. Every withdrawal pays a 3% fee that does the same. Anyone — team or holder — can also seed extra rewards via notifyRewardAmount." },
                  { q: "What is the cooldown?", a: "When you start unstaking, your tokens move from active stake into a 5-day cooldown bucket. They stop earning rewards. After 5 days you can withdraw them, paying 3.5% total (3% to rewards, 0.5% to the team)." },
                  { q: "Is there a max stake?", a: "Currently 1,000,000 $LOSERS per wallet across active stake + cooldown combined — a temporary anti-whale cap through 2026-06-11, after which it raises to 5,000,000. Enforced on-chain, no bypass via splitting between buckets." },
                  { q: "What is the minimum stake?", a: "1 $LOSERS. Anything smaller reverts." },
                ],
              },
              {
                category: "Trading & Price",
                items: [
                  { q: "Will price go up?", a: "Sir, the token is called $LOSERS. The whitepaper literally tells you most participants in this asset class lose money. Trade accordingly." },
                  { q: "Where can I buy?", a: "Any DEX on Monad that supports custom tokens. The contract address is in the nav bar — copy it, paste it, double-check the last four digits." },
                ],
              },
            ].map((group) => (
              <div key={group.category}>
                <div className="font-mono text-xs uppercase tracking-widest text-primary mb-3 px-2">{group.category}</div>
                <div className="space-y-3">
                  {group.items.map((item) => (
                    <details key={item.q} className="group bg-card border border-border rounded-2xl overflow-hidden">
                      <summary className="cursor-pointer list-none p-5 flex items-center justify-between gap-4 hover:bg-muted/30 transition-colors">
                        <h3 className="text-base md:text-lg font-bold text-foreground">{item.q}</h3>
                        <span className="font-mono text-primary text-xl shrink-0 transition-transform group-open:rotate-45">+</span>
                      </summary>
                      <div className="px-5 pb-5 -mt-1">
                        <p className="font-mono text-muted-foreground text-sm leading-relaxed">{item.a}</p>
                      </div>
                    </details>
                  ))}
                </div>
              </div>
            ))}
          </div>

          <div className="mt-12 text-center font-mono text-xs text-muted-foreground/70">
            More questions? Read the <Link href="/docs" className="text-primary hover:underline">docs</Link> or grab the <a href="/whitepaper.pdf" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">whitepaper (PDF)</a>.
          </div>
        </section>

        <SiteFooter />
      </main>
    </div>
  );
}
