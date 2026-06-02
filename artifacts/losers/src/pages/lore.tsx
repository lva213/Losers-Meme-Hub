import React from "react";
import { Link } from "wouter";
import {
  Scroll,
  Flame,
  Lock,
  Skull,
  ArrowDownToLine,
  ShieldX,
} from "lucide-react";
import { SiteNav } from "@/components/site-nav";
import { SiteFooter } from "@/components/site-footer";

function Loser({ plural = false }: { plural?: boolean }) {
  return (
    <span className="text-primary font-bold">
      ${plural ? "LOSERS" : "LOSER"}
    </span>
  );
}

export default function Lore() {
  return (
    <div className="min-h-screen bg-background text-foreground font-mono">
      <SiteNav />

      {/* Hero */}
      <header className="relative pt-32 pb-16 px-4 md:px-8 border-b border-border/50 overflow-hidden">
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.07]"
          style={{
            backgroundImage:
              "radial-gradient(circle at 50% 0%, var(--primary) 0%, transparent 60%)",
          }}
        />
        <div className="relative max-w-3xl mx-auto text-center">
          <div className="inline-flex items-center gap-2 text-xs uppercase tracking-widest text-primary mb-5">
            <Scroll className="w-4 h-4" /> Official Lore
          </div>
          <h1 className="text-5xl md:text-7xl font-black uppercase tracking-tight text-foreground mb-5">
            <Loser plural /> Lore
          </h1>
          <p className="text-muted-foreground text-base md:text-lg max-w-xl mx-auto">
            The gospel of the Honest <Loser />. Read it once. You'll never cope
            the same way again.
          </p>
        </div>
      </header>

      <main className="px-4 md:px-8 py-16">
        <article className="max-w-2xl mx-auto space-y-7 text-base md:text-lg leading-relaxed text-muted-foreground">
          <p>In the beginning, crypto created two types of people.</p>

          <p>
            <span className="text-foreground font-bold">The Winners</span> —
            VCs, influencers, and rug-pullers who somehow always printed while
            everyone else bled.
          </p>

          <p>
            And{" "}
            <span className="text-foreground font-bold">
              The <Loser plural />
            </span>{" "}
            — the rest of us. The ones who bought every top, sold every bottom,
            and still somehow ended up holding the bags.
          </p>

          <p>
            Then one day in 2026, on the fastest chain alive{" "}
            <span className="text-foreground font-semibold">(Monad)</span>, the
            greatest <Loser /> of them all had a revelation:
          </p>

          {/* Pull quote */}
          <blockquote className="my-10 border-l-4 border-primary pl-6 py-2">
            <p className="text-2xl md:text-3xl font-black text-foreground leading-snug">
              "We will never be the winners…
            </p>
            <p className="text-2xl md:text-3xl font-black text-foreground leading-snug mt-2">
              So what if we just became the best{" "}
              <span className="text-primary">$LOSERS</span> in history?"
            </p>
          </blockquote>

          <p>
            He gathered the most hopeless degens, looked them in the eyes, and
            said the words that changed everything:
          </p>

          <p className="text-center text-3xl md:text-4xl font-black uppercase tracking-tight text-primary py-4">
            "Stake. Lose Less."
          </p>

          <p>
            They burned{" "}
            <span className="text-foreground font-bold">
              104 million tokens
            </span>{" "}
            in a public ritual called{" "}
            <span className="text-foreground font-bold">The Great Purge</span>.
          </p>

          <p className="flex items-center gap-3 text-foreground font-bold">
            <Flame className="w-5 h-5 text-orange-500 shrink-0" />
            No mercy. No dilution. Weak hands turned to ash.
          </p>

          <p>Then they built a temple — a simple, ruthless staking contract.</p>

          {/* Fee covenant card */}
          <div className="not-prose my-8 rounded-2xl border border-border bg-card overflow-hidden">
            <div className="px-5 py-3 border-b border-border bg-muted/30 text-xs uppercase tracking-widest text-primary">
              The Covenant
            </div>
            <ul className="divide-y divide-border/60">
              <li className="flex items-center gap-4 px-5 py-4">
                <ArrowDownToLine className="w-5 h-5 text-primary shrink-0" />
                <span className="text-foreground">
                  <span className="font-black">2%</span> on every entry
                </span>
              </li>
              <li className="flex items-center gap-4 px-5 py-4">
                <ArrowDownToLine className="w-5 h-5 text-primary shrink-0 rotate-180" />
                <span className="text-foreground">
                  <span className="font-black">3%</span> on every exit
                </span>
              </li>
              <li className="flex items-center gap-4 px-5 py-4">
                <ShieldX className="w-5 h-5 text-primary shrink-0" />
                <span className="text-foreground">
                  <span className="font-black">0.5%</span> to the team wallet
                  that actually pays the bills
                </span>
              </li>
            </ul>
            <div className="px-5 py-4 border-t border-border text-sm text-muted-foreground">
              Nearly every sat of those fees is forced back into the reward pool
              to feed the ones who stay — only the 0.5% keeps the lights on.
            </div>
          </div>

          <p>
            They dropped{" "}
            <span className="text-foreground font-bold">100 million</span> into
            the rewards.
          </p>
          <p>
            They added a{" "}
            <span className="text-foreground font-bold">5-day cooldown</span> so
            paper hands can't snipe and run.
          </p>
          <p>
            They capped each wallet at{" "}
            <span className="text-foreground font-bold">1 million</span> (rising
            to 5 million) so no whale can hog the whole game.
          </p>

          <p>
            Then, beside the temple, they dug a{" "}
            <span className="text-foreground font-bold">vault</span> — the{" "}
            <Loser plural /> Locker. Any project too cowardly to prove its
            diamond hands could chain its tokens inside for a fixed term, pay
            the toll in <Loser plural />, and earn a little back for staying
            honest.
          </p>

          <p className="flex items-center gap-3 text-foreground font-bold">
            <Lock className="w-5 h-5 text-primary shrink-0" />
            Locked in public. No hidden timer. No quiet exit.
          </p>

          <p>
            Every chain is carved into the open{" "}
            <span className="text-foreground font-bold">Directory</span>, so the
            whole world can see exactly who is going nowhere — and for how long.
          </p>

          <div className="my-8 space-y-1.5 text-foreground font-bold">
            <p>There is no hard roadmap.</p>
            <p>No fake utility.</p>
            <p>No DAO pretending to save you.</p>
          </div>

          <p>Just an honest memecoin that says the quiet part out loud:</p>

          <p className="text-foreground font-bold text-xl">
            You're probably going to lose money anyway.
          </p>

          <p>
            Might as well lose slower… more gloriously… and get paid by everyone
            who panics before you.
          </p>

          <p>This is not another coin trying to make you rich.</p>

          <p className="flex items-center gap-3 text-2xl md:text-3xl font-black text-foreground">
            <Skull className="w-7 h-7 text-primary shrink-0" />
            This is the Cult of the Honest <Loser />.
          </p>

          <p>
            We don't lie to you. We tax the impatient and reward the stubborn.
          </p>

          <p>
            We turn your inevitable losses into someone else's gains — and that
            someone might be you… if you just stay.
          </p>

          <p className="text-3xl md:text-4xl font-black uppercase tracking-tight text-foreground pt-4">
            Welcome to <span className="text-primary">$LOSERS</span>.
          </p>

          <p className="text-foreground font-bold">
            You are not here to make it.
          </p>
          <p>
            You are here because deep down you already know you're one of us.
          </p>

          <p className="text-foreground font-bold text-xl">Now stop coping.</p>
        </article>

        {/* Closing CTA */}
        <div className="max-w-2xl mx-auto mt-14 text-center">
          <p className="text-4xl md:text-5xl font-black uppercase tracking-tight text-primary mb-8">
            Stake. Lose Less.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/stake"
              className="inline-flex items-center gap-2 bg-primary text-primary-foreground font-bold px-6 py-3 rounded-lg hover:bg-primary/90 transition-colors"
            >
              <Lock className="w-4 h-4" /> Enter the temple
            </Link>
            <Link
              href="/leaderboard"
              className="inline-flex items-center gap-2 bg-card border border-border text-foreground font-semibold px-6 py-3 rounded-lg hover:border-primary/40 transition-colors"
            >
              See the <span className="text-primary">$LOSERS</span> board
            </Link>
          </div>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
