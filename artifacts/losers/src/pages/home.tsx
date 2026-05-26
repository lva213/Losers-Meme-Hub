import React, { useState, useEffect } from "react";
import { motion, useScroll, useTransform } from "framer-motion";
import { Copy, CheckCircle2, TrendingDown, Skull, Flame, Coins, ExternalLink, Activity } from "lucide-react";
import { FaTwitter, FaTelegramPlane } from "react-icons/fa";
import { SiFantom } from "react-icons/si"; // using fantom icon as placeholder for monad if needed
import { useToast } from "@/hooks/use-toast";

// Use generated assets
import mascotImg from "@/assets/mascot.png";
import sadTraderImg from "@/assets/sad-trader.png";
import textureImg from "@/assets/texture.png";
import logoImg from "@/assets/logo.png";
import { Card, CardContent } from "@/components/ui/card";

const CONTRACT_ADDRESS = "0x68f80416af610aa46d92b31f71B61671548a7777";
const CONTRACT_ADDRESS_SHORT = `${CONTRACT_ADDRESS.slice(0, 6)}...${CONTRACT_ADDRESS.slice(-4)}`;

export default function Home() {
  const { toast } = useToast();
  const [copied, setCopied] = useState(false);
  const { scrollYProgress } = useScroll();
  const y = useTransform(scrollYProgress, [0, 1], ["0%", "50%"]);

  const copyToClipboard = () => {
    navigator.clipboard.writeText(CONTRACT_ADDRESS);
    setCopied(true);
    toast({
      title: "ADDRESS COPIED",
      description: "Now go lose some money anon.",
      variant: "default",
    });
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="min-h-screen relative overflow-hidden font-sans">
      {/* Chaotic background texture */}
      <div 
        className="fixed inset-0 z-0 opacity-10 pointer-events-none mix-blend-screen"
        style={{ backgroundImage: `url(${textureImg})`, backgroundSize: 'cover', backgroundPosition: 'center' }}
      />
      
      {/* Noise overlay */}
      <div className="fixed inset-0 z-0 opacity-[0.03] pointer-events-none bg-[url('https://grainy-gradients.vercel.app/noise.svg')]" />

      <main className="relative z-10">
        {/* NAV */}
        <nav className="fixed top-0 w-full p-4 md:p-6 flex justify-between items-center z-50 backdrop-blur-md border-b-2 border-border/50">
          <a href="#top" className="flex items-center gap-2 group">
            <img src={logoImg} alt="$LOSERS logo" className="w-10 h-10 md:w-12 md:h-12 drop-shadow-[2px_2px_0px_#000] group-hover:rotate-[-8deg] transition-transform" />
            <span className="text-2xl md:text-3xl font-black uppercase tracking-tighter italic text-primary drop-shadow-[2px_2px_0px_#000]">
              $LOSERS
            </span>
          </a>
          <div className="flex gap-4">
            <button 
              onClick={copyToClipboard}
              className="hidden md:flex items-center gap-2 bg-secondary text-secondary-foreground font-mono font-bold px-4 py-2 border-2 border-secondary-foreground hover:-translate-y-1 hover:shadow-monad transition-all uppercase text-sm"
            >
              {copied ? <CheckCircle2 className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              {CONTRACT_ADDRESS_SHORT}
            </button>
            <a href="https://x.com/whataloser__" target="_blank" rel="noopener noreferrer" aria-label="Follow $LOSERS on X" className="hidden sm:flex items-center justify-center w-10 h-10 md:w-11 md:h-11 bg-card border-2 border-foreground text-foreground hover:bg-foreground hover:text-background transition-all hover:-translate-y-1">
              <FaTwitter className="w-5 h-5" />
            </a>
            <a href="#buy" className="bg-primary text-primary-foreground font-black px-6 py-2 border-2 border-primary-foreground hover:-translate-y-1 hover:shadow-sm transition-all uppercase tracking-tight">
              Buy Now
            </a>
          </div>
        </nav>

        {/* HERO */}
        <section className="min-h-[100dvh] pt-32 pb-20 px-4 md:px-8 flex flex-col items-center justify-center text-center relative">
          <motion.div 
            initial={{ scale: 0.8, opacity: 0, rotate: -10 }}
            animate={{ scale: 1, opacity: 1, rotate: 0 }}
            transition={{ type: "spring", bounce: 0.5, duration: 0.8 }}
            className="relative z-10"
          >
            <h1 className="text-7xl md:text-[12rem] leading-none font-black uppercase tracking-tighter text-primary drop-shadow-[8px_8px_0px_hsl(var(--secondary))] italic mix-blend-lighten">
              WE BOUGHT
              <br />
              <span className="text-destructive drop-shadow-[8px_8px_0px_hsl(var(--foreground))]">THE TOP</span>
            </h1>
          </motion.div>

          <motion.div
            initial={{ y: 50, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: 0.3 }}
            className="mt-8 mb-12 max-w-2xl mx-auto"
          >
            <p className="text-xl md:text-3xl font-mono text-muted-foreground uppercase font-bold leading-tight">
              The official token for everyone who aped the wrong rug, missed the airdrop, and still comes back for more. 
              <br/><br/>
              <span className="text-secondary bg-secondary/10 px-2 py-1 inline-block border border-secondary/30 mt-2">
                Built blazing fast on MONAD to lose money quicker.
              </span>
            </p>
          </motion.div>

          <div className="relative w-full max-w-lg mx-auto aspect-square mb-12">
            <motion.div
              animate={{ 
                y: [0, -20, 0],
                rotate: [0, 5, -5, 0]
              }}
              transition={{ repeat: Infinity, duration: 4, ease: "easeInOut" }}
              className="w-full h-full relative"
            >
              <img src={mascotImg} alt="Mascot" className="w-full h-full object-contain filter drop-shadow-[0_0_30px_rgba(205,255,0,0.3)]" />
              
              <div className="absolute top-10 -right-10 bg-destructive text-destructive-foreground font-black text-2xl p-4 border-4 border-black rotate-12 shadow-sm uppercase">
                -99.9%
              </div>
            </motion.div>
          </div>

          <div className="flex flex-col sm:flex-row gap-6 w-full max-w-xl mx-auto z-20">
            <button 
              className="flex-1 bg-primary text-primary-foreground text-2xl font-black uppercase py-6 border-4 border-transparent shadow-sm hover:translate-y-1 hover:shadow-none transition-all"
            >
              APE IN $LOSERS
            </button>
            <button 
              onClick={copyToClipboard}
              className="flex-1 bg-card text-foreground text-2xl font-black uppercase py-6 border-4 border-primary hover:bg-primary/10 transition-colors flex items-center justify-center gap-2"
            >
              {copied ? <CheckCircle2 className="w-6 h-6 text-primary" /> : <Copy className="w-6 h-6 text-primary" />}
              COPY CA
            </button>
          </div>
        </section>

        {/* MARQUEE */}
        <div className="bg-destructive text-destructive-foreground overflow-hidden py-4 border-y-4 border-black rotate-1 scale-105 my-12">
          <motion.div 
            animate={{ x: ["0%", "-50%"] }}
            transition={{ repeat: Infinity, ease: "linear", duration: 10 }}
            className="flex whitespace-nowrap text-3xl font-black uppercase tracking-widest gap-8"
          >
            <span>🚨 RED CANDLES ONLY</span>
            <TrendingDown className="inline w-8 h-8" />
            <span>SELL THE BOTTOM</span>
            <TrendingDown className="inline w-8 h-8" />
            <span>LIQUIDATION IS A LIFESTYLE</span>
            <TrendingDown className="inline w-8 h-8" />
            <span>🚨 RED CANDLES ONLY</span>
            <TrendingDown className="inline w-8 h-8" />
            <span>SELL THE BOTTOM</span>
            <TrendingDown className="inline w-8 h-8" />
            <span>LIQUIDATION IS A LIFESTYLE</span>
            <TrendingDown className="inline w-8 h-8" />
          </motion.div>
        </div>

        {/* WHY WE LOSE */}
        <section className="py-24 px-4 md:px-8 max-w-6xl mx-auto relative">
          <div className="absolute -left-20 top-20 text-[20rem] opacity-5 text-secondary font-black pointer-events-none rotate-[-15deg]">L</div>
          
          <h2 className="text-5xl md:text-8xl font-black uppercase tracking-tighter mb-16 text-center text-stroke-primary text-transparent drop-shadow-[4px_4px_0px_hsl(var(--primary))]">
            WHY WE LOSE
          </h2>

          <div className="grid md:grid-cols-2 gap-8">
            <Card className="bg-card border-4 border-secondary shadow-monad rounded-none transform transition-transform hover:-rotate-2">
              <CardContent className="p-8">
                <Skull className="w-16 h-16 text-secondary mb-6" />
                <h3 className="text-3xl font-black uppercase mb-4 text-foreground">Zero Utility</h3>
                <p className="text-xl font-mono text-muted-foreground">
                  No staking, no farming, no fake metaverse game that will never launch. Just pure, unadulterated degenerate energy. We promise nothing and deliver less.
                </p>
              </CardContent>
            </Card>

            <Card className="bg-card border-4 border-primary shadow-sm rounded-none transform transition-transform hover:rotate-2 mt-8 md:mt-16">
              <CardContent className="p-8">
                <Flame className="w-16 h-16 text-primary mb-6" />
                <h3 className="text-3xl font-black uppercase mb-4 text-foreground">Burn Baby Burn</h3>
                <p className="text-xl font-mono text-muted-foreground">
                  Our portfolios are already ash, so we decided to burn the LP too. Liquidity locked forever in the depths of Monad. No rug pulls, we're already rugged.
                </p>
              </CardContent>
            </Card>
          </div>
        </section>

        {/* MEME GALLERY */}
        <section className="py-24 px-4 overflow-hidden bg-primary text-primary-foreground border-y-8 border-background clip-path-slant my-20">
          <div className="max-w-6xl mx-auto py-16">
            <h2 className="text-5xl md:text-7xl font-black uppercase tracking-tighter mb-16 text-center italic">
              HALL OF SHAME
            </h2>
            
            <div className="grid md:grid-cols-2 gap-12 items-center">
              <div className="relative p-4 bg-background border-4 border-foreground shadow-[16px_16px_0px_0px_hsl(var(--foreground))] rotate-2 hover:rotate-0 transition-transform">
                <img src={sadTraderImg} alt="Sad Trader" className="w-full h-auto border-2 border-muted" />
                <div className="absolute -bottom-6 -right-6 bg-destructive text-destructive-foreground px-6 py-2 font-black text-2xl uppercase border-4 border-black -rotate-6">
                  Me staring at 1m candles
                </div>
              </div>

              <div className="space-y-8 font-mono text-2xl font-bold p-8">
                <p>If you've ever:</p>
                <ul className="space-y-6">
                  <li className="flex items-start gap-4">
                    <CheckCircle2 className="w-8 h-8 shrink-0 text-foreground" />
                    <span>Bought an influencer shill 5 minutes before the dump</span>
                  </li>
                  <li className="flex items-start gap-4">
                    <CheckCircle2 className="w-8 h-8 shrink-0 text-foreground" />
                    <span>Faded a 1000x because "the website looked ugly"</span>
                  </li>
                  <li className="flex items-start gap-4">
                    <CheckCircle2 className="w-8 h-8 shrink-0 text-foreground" />
                    <span>Round-tripped life changing money back to zero</span>
                  </li>
                </ul>
                <p className="text-4xl font-black uppercase text-center bg-background text-primary py-4 border-4 border-foreground mt-8 -rotate-1">
                  YOU ARE A $LOSER
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* TOKENOMICS */}
        <section className="py-24 px-4 md:px-8 max-w-5xl mx-auto">
          <div className="text-center mb-16">
            <h2 className="text-5xl md:text-8xl font-black uppercase tracking-tighter text-secondary drop-shadow-[4px_4px_0px_#000]">
              NOMICS
            </h2>
            <p className="text-xl font-mono text-muted-foreground mt-4 font-bold uppercase">Math is hard. We made it easy.</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="bg-card border-4 border-primary p-8 text-center shadow-sm">
              <Coins className="w-12 h-12 text-primary mx-auto mb-4" />
              <div className="text-5xl font-black text-primary mb-2">900M</div>
              <div className="text-xl font-mono font-bold uppercase text-muted-foreground">Total Supply</div>
            </div>
            <div className="bg-card border-4 border-secondary p-8 text-center shadow-monad md:-translate-y-8">
              <Flame className="w-12 h-12 text-secondary mx-auto mb-4" />
              <div className="text-5xl font-black text-secondary mb-2">100%</div>
              <div className="text-xl font-mono font-bold uppercase text-muted-foreground">LP Burned</div>
            </div>
            <div className="bg-card border-4 border-destructive p-8 text-center shadow-[8px_8px_0px_0px_hsl(var(--destructive))]">
              <Activity className="w-12 h-12 text-destructive mx-auto mb-4" />
              <div className="text-5xl font-black text-destructive mb-2">0/0</div>
              <div className="text-xl font-mono font-bold uppercase text-muted-foreground">Taxes</div>
            </div>
          </div>
        </section>

        {/* ROADMAP */}
        <section className="py-24 px-4 md:px-8 border-t-2 border-border bg-gradient-to-b from-background to-secondary/10 relative overflow-hidden">
          <div className="absolute right-0 bottom-0 text-[30rem] opacity-5 text-primary font-black pointer-events-none translate-y-1/4">?</div>
          
          <div className="max-w-4xl mx-auto">
            <h2 className="text-5xl md:text-7xl font-black uppercase tracking-tighter mb-16 text-left">
              THE <span className="text-transparent text-stroke-primary">PLAN</span>
            </h2>

            <div className="space-y-8">
              <div className="flex gap-6 items-start">
                <div className="w-16 h-16 shrink-0 bg-primary text-primary-foreground flex items-center justify-center font-black text-3xl border-4 border-background shadow-sm rotate-[-5deg]">1</div>
                <div className="bg-card border-2 border-primary/30 p-6 flex-1 hover:border-primary transition-colors">
                  <h3 className="text-2xl font-black uppercase text-primary mb-2">Launch on Monad</h3>
                  <p className="font-mono text-muted-foreground text-lg">Deploy contract, burn LP, renounce ownership. Create Twitter, hype it up, buy the top.</p>
                </div>
              </div>

              <div className="flex gap-6 items-start">
                <div className="w-16 h-16 shrink-0 bg-secondary text-secondary-foreground flex items-center justify-center font-black text-3xl border-4 border-background shadow-monad rotate-[5deg]">2</div>
                <div className="bg-card border-2 border-secondary/30 p-6 flex-1 hover:border-secondary transition-colors">
                  <h3 className="text-2xl font-black uppercase text-secondary mb-2">Lose Money</h3>
                  <p className="font-mono text-muted-foreground text-lg">Watch the chart go red. Post memes about the red chart. Cope in Telegram voice chat.</p>
                </div>
              </div>

              <div className="flex gap-6 items-start">
                <div className="w-16 h-16 shrink-0 bg-destructive text-destructive-foreground flex items-center justify-center font-black text-3xl border-4 border-background shadow-[4px_4px_0px_hsl(var(--destructive))] rotate-[-10deg]">3</div>
                <div className="bg-card border-2 border-destructive/30 p-6 flex-1 hover:border-destructive transition-colors">
                  <h3 className="text-2xl font-black uppercase text-destructive mb-2">???</h3>
                  <p className="font-mono text-muted-foreground text-lg">A miracle happens? Influencer tweets about us by accident? Market cap hits $1B? (Probably not).</p>
                </div>
              </div>

              <div className="flex gap-6 items-start opacity-50">
                <div className="w-16 h-16 shrink-0 bg-muted text-muted-foreground flex items-center justify-center font-black text-3xl border-4 border-background shadow-none">4</div>
                <div className="bg-card border-2 border-muted p-6 flex-1">
                  <h3 className="text-2xl font-black uppercase mb-2">Valhalla</h3>
                  <p className="font-mono text-lg">We finally afford a lambo (a 2004 Honda Civic).</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section className="py-24 px-4 md:px-8 max-w-3xl mx-auto">
          <h2 className="text-5xl font-black uppercase tracking-tighter mb-12 text-center">
            Frequently Ignored Questions
          </h2>

          <div className="space-y-6 font-mono">
            <div className="bg-card border-l-8 border-primary p-6">
              <h3 className="text-xl font-bold uppercase text-primary mb-2">Is this a rug?</h3>
              <p className="text-muted-foreground">Probably not, we already burned the LP and renounced. Can't rug if there's no dev team left to pull it.</p>
            </div>
            <div className="bg-card border-l-8 border-secondary p-6">
              <h3 className="text-xl font-bold uppercase text-secondary mb-2">Why Monad?</h3>
              <p className="text-muted-foreground">Because losing money in parallel at 10,000 TPS is way more efficient than doing it on Ethereum.</p>
            </div>
            <div className="bg-card border-l-8 border-destructive p-6">
              <h3 className="text-xl font-bold uppercase text-destructive mb-2">Will price go up?</h3>
              <p className="text-muted-foreground">Sir, the token is called $LOSERS. What do you think?</p>
            </div>
          </div>
        </section>

        {/* FOOTER */}
        <footer className="border-t-8 border-primary bg-background pt-16 pb-8 px-4 relative z-20">
          <div className="max-w-6xl mx-auto flex flex-col md:flex-row justify-between items-center gap-8">
            <div className="text-center md:text-left">
              <div className="text-4xl font-black uppercase tracking-tighter italic text-primary drop-shadow-[2px_2px_0px_#000] mb-2">
                $LOSERS
              </div>
              <p className="font-mono text-muted-foreground text-sm uppercase">Not financial advice. Seriously.</p>
            </div>

            <div className="flex gap-4">
              <a href="https://x.com/whataloser__" target="_blank" rel="noopener noreferrer" aria-label="Follow $LOSERS on X" className="w-14 h-14 bg-card border-2 border-primary flex items-center justify-center text-primary hover:bg-primary hover:text-primary-foreground transition-all hover:scale-110">
                <FaTwitter className="w-6 h-6" />
              </a>
              <a href="#" className="w-14 h-14 bg-card border-2 border-secondary flex items-center justify-center text-secondary hover:bg-secondary hover:text-secondary-foreground transition-all hover:scale-110">
                <FaTelegramPlane className="w-6 h-6" />
              </a>
              <a href="#" className="w-14 h-14 bg-card border-2 border-muted-foreground flex items-center justify-center text-muted-foreground hover:bg-muted-foreground hover:text-background transition-all hover:scale-110">
                <ExternalLink className="w-6 h-6" />
              </a>
            </div>
          </div>
          <div className="text-center mt-16 font-mono text-xs text-muted-foreground/50 uppercase">
            © {new Date().getFullYear()} $LOSERS. Built on Monad. RIP portfolio.
          </div>
        </footer>
      </main>
    </div>
  );
}
