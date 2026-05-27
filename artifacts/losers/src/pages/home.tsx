import React, { useState } from "react";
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
                  Our portfolios are already ash, so we're burning 72.5% of the LP and renouncing ownership.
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

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-3xl mx-auto">
            <Card className="bg-card border-border text-center hover:border-primary/50 transition-colors">
              <CardContent className="p-10">
                <Coins className="w-10 h-10 text-primary mx-auto mb-6" />
                <div className="text-5xl font-black text-foreground mb-2">868M</div>
                <div className="font-mono font-medium text-muted-foreground uppercase tracking-widest text-sm">Total Supply</div>
              </CardContent>
            </Card>
            <Card className="bg-card border-border text-center hover:border-primary/50 transition-colors">
              <CardContent className="p-10">
                <Flame className="w-10 h-10 text-primary mx-auto mb-6" />
                <div className="text-5xl font-black text-foreground mb-2">72.5%</div>
                <div className="font-mono font-medium text-muted-foreground uppercase tracking-widest text-sm">LP Burned</div>
              </CardContent>
            </Card>
          </div>
        </section>

        {/* ROADMAP */}
        <section id="roadmap" className="py-24 px-4 md:px-8 bg-muted/20 border-t border-border/50">
          <div className="max-w-4xl mx-auto">
            <h2 className="text-4xl md:text-6xl font-black uppercase tracking-tight mb-16 text-center">
              The Plan
            </h2>

            <div className="space-y-6">
              {[
                { step: "01", title: "Launch on Monad", desc: "Deploy contract, burn LP, renounce ownership. Create Twitter, hype it up, buy the top." },
                { step: "02", title: "Lose Money", desc: "Watch the chart go red. Post memes about the red chart. Cope in Telegram voice chat." },
                { step: "03", title: "Staking Goes Live", desc: "Lock your bags, earn rewards, and pretend you're a long-term holder while everyone else paper-hands." },
                { step: "04", title: "???", desc: "A miracle happens? Influencer tweets about us by accident? Market cap hits $1B? (Probably not).", muted: true }
              ].map((item, i) => (
                <div key={i} className={`flex gap-6 items-start ${item.muted ? 'opacity-50' : ''}`}>
                  <div className="w-12 h-12 rounded-full shrink-0 bg-primary/10 text-primary flex items-center justify-center font-bold text-lg border border-primary/20">
                    {item.step}
                  </div>
                  <div className="bg-card border border-border p-6 rounded-2xl flex-1">
                    <h3 className="text-xl font-bold text-foreground mb-2">{item.title}</h3>
                    <p className="font-mono text-muted-foreground">{item.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="py-24 px-4 md:px-8 max-w-3xl mx-auto">
          <h2 className="text-4xl md:text-6xl font-black uppercase tracking-tight mb-12 text-center">
            FAQ
          </h2>

          <div className="space-y-4">
            <div className="bg-card border border-border p-6 rounded-2xl">
              <h3 className="text-lg font-bold text-foreground mb-2">Is this a rug?</h3>
              <p className="font-mono text-muted-foreground">Probably not. We're planning on burning 72.5% of LP and renouncing ownership. Have some faith.</p>
            </div>
            <div className="bg-card border border-border p-6 rounded-2xl">
              <h3 className="text-lg font-bold text-foreground mb-2">Why Monad?</h3>
              <p className="font-mono text-muted-foreground">Because losing money in parallel at 10,000 TPS is way more efficient than doing it on Ethereum.</p>
            </div>
            <div className="bg-card border border-border p-6 rounded-2xl">
              <h3 className="text-lg font-bold text-foreground mb-2">Will price go up?</h3>
              <p className="font-mono text-muted-foreground">Sir, the token is called $LOSERS. What do you think?</p>
            </div>
            <div className="bg-card border border-border p-6 rounded-2xl">
              <h3 className="text-lg font-bold text-foreground mb-2">Is there actually utility?</h3>
              <p className="font-mono text-muted-foreground">Yeah — staking. Lock your $LOSERS, earn more $LOSERS. That's it. No fake metaverse, no AI agent, no gamified DAO. Just stake and cope.</p>
            </div>
          </div>
        </section>

        <SiteFooter />
      </main>
    </div>
  );
}
