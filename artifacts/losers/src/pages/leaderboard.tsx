import React from "react";
import { Link } from "wouter";
import {
  Trophy,
  ExternalLink,
  Lock,
  Flame,
  RefreshCw,
  Crown,
  Medal,
} from "lucide-react";
import {
  useGetLeaderboard,
  getGetLeaderboardQueryKey,
} from "@workspace/api-client-react";
import { SiteNav } from "@/components/site-nav";
import { SiteFooter } from "@/components/site-footer";

const EXPLORER = "https://monadexplorer.com/address/";

function shortAddr(addr: string): string {
  return `${addr.slice(0, 6)}...${addr.slice(-4)}`;
}

function fmt(value: string, maxFrac = 2): string {
  const n = Number(value);
  if (!Number.isFinite(n)) return "0";
  return n.toLocaleString("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxFrac,
  });
}

function rankBadge(rank: number) {
  if (rank === 1) return <Crown className="w-4 h-4 text-yellow-400" />;
  if (rank === 2) return <Medal className="w-4 h-4 text-zinc-300" />;
  if (rank === 3) return <Medal className="w-4 h-4 text-amber-600" />;
  return <span className="text-muted-foreground">#{rank}</span>;
}

export default function Leaderboard() {
  const { data, isLoading, isError, isFetching, refetch } = useGetLeaderboard({
    query: { queryKey: getGetLeaderboardQueryKey(), refetchInterval: 30_000 },
  });

  const entries = data?.entries ?? [];

  return (
    <div className="min-h-screen bg-background text-foreground font-mono">
      <SiteNav />

      {/* Hero */}
      <header className="pt-32 pb-12 px-4 md:px-8 border-b border-border/50 bg-muted/10">
        <div className="max-w-5xl mx-auto">
          <div className="flex items-center gap-2 text-xs uppercase tracking-widest text-primary mb-4">
            <Trophy className="w-4 h-4" /> Leaderboard
          </div>
          <h1 className="text-4xl md:text-6xl font-black uppercase tracking-tight text-foreground mb-4">
            Top Losers
          </h1>
          <p className="text-muted-foreground text-base md:text-lg max-w-2xl">
            The biggest degens staking $LOSERS, ranked by skin in the game. Live
            from the chain — staked amounts and estimated daily yield update in
            real time.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link
              href="/stake"
              className="inline-flex items-center gap-2 bg-primary text-primary-foreground font-bold px-5 py-2.5 rounded-lg hover:bg-primary/90 transition-colors"
            >
              <Lock className="w-4 h-4" /> Stake & climb
            </Link>
            <button
              onClick={() => refetch()}
              className="inline-flex items-center gap-2 bg-card border border-border text-foreground font-semibold px-5 py-2.5 rounded-lg hover:border-primary/40 transition-colors"
            >
              <RefreshCw
                className={`w-4 h-4 ${isFetching ? "animate-spin" : ""}`}
              />{" "}
              Refresh
            </button>
          </div>
        </div>
      </header>

      {/* Stats strip */}
      <section className="px-4 md:px-8 py-6 border-b border-border/50">
        <div className="max-w-5xl mx-auto grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-card border border-border rounded-lg px-5 py-4">
            <div className="text-xs uppercase tracking-widest text-muted-foreground mb-1">
              Total Staked
            </div>
            <div className="text-2xl font-black text-foreground">
              {data ? fmt(data.totalStaked) : "—"}{" "}
              <span className="text-sm font-semibold text-muted-foreground">
                $LOSERS
              </span>
            </div>
          </div>
          <div className="bg-card border border-border rounded-lg px-5 py-4">
            <div className="text-xs uppercase tracking-widest text-muted-foreground mb-1">
              Stakers Ranked
            </div>
            <div className="text-2xl font-black text-foreground">
              {entries.length}
            </div>
          </div>
          <div className="bg-card border border-border rounded-lg px-5 py-4">
            <div className="text-xs uppercase tracking-widest text-muted-foreground mb-1">
              Rewards
            </div>
            <div className="text-2xl font-black flex items-center gap-2">
              {data?.rewardsActive ? (
                <>
                  <Flame className="w-5 h-5 text-orange-500" />
                  <span className="text-secondary">Active</span>
                </>
              ) : (
                <span className="text-muted-foreground">Paused</span>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Table */}
      <main className="px-4 md:px-8 py-10">
        <div className="max-w-5xl mx-auto">
          {isLoading ? (
            <div className="text-center py-20 text-muted-foreground">
              Loading the losers…
            </div>
          ) : isError ? (
            <div className="text-center py-20">
              <p className="text-destructive font-semibold mb-2">
                Couldn't load the leaderboard.
              </p>
              <button
                onClick={() => refetch()}
                className="inline-flex items-center gap-2 text-primary hover:underline"
              >
                <RefreshCw className="w-4 h-4" /> Try again
              </button>
            </div>
          ) : entries.length === 0 ? (
            <div className="text-center py-20">
              <p className="text-foreground font-bold text-lg mb-2">
                No stakers yet.
              </p>
              <p className="text-muted-foreground mb-6">
                Be the first loser on the board.
              </p>
              <Link
                href="/stake"
                className="inline-flex items-center gap-2 bg-primary text-primary-foreground font-bold px-5 py-2.5 rounded-lg hover:bg-primary/90 transition-colors"
              >
                <Lock className="w-4 h-4" /> Stake now
              </Link>
            </div>
          ) : (
            <div className="overflow-hidden rounded-xl border border-border">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-muted/30 text-muted-foreground uppercase text-xs tracking-widest">
                    <th className="text-left font-semibold px-4 py-3 w-16">
                      Rank
                    </th>
                    <th className="text-left font-semibold px-4 py-3">
                      Wallet
                    </th>
                    <th className="text-right font-semibold px-4 py-3">
                      Staked
                    </th>
                    <th className="text-right font-semibold px-4 py-3">
                      Daily Yield
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {entries.map((e) => (
                    <tr
                      key={e.address}
                      className="border-t border-border/60 hover:bg-muted/20 transition-colors"
                    >
                      <td className="px-4 py-3 font-bold">
                        <span className="inline-flex items-center justify-center w-8">
                          {rankBadge(e.rank)}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <a
                          href={`${EXPLORER}${e.address}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-foreground hover:text-primary transition-colors group"
                        >
                          {shortAddr(e.address)}
                          <ExternalLink className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 transition-opacity" />
                        </a>
                      </td>
                      <td className="px-4 py-3 text-right font-semibold tabular-nums">
                        {fmt(e.amountStaked)}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-secondary">
                        {data?.rewardsActive ? `+${fmt(e.dailyYield)}` : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {data?.generatedAt ? (
            <p className="text-center text-xs text-muted-foreground mt-6">
              Snapshot: {new Date(data.generatedAt).toLocaleString()} ·
              auto-refreshes every 30s
            </p>
          ) : null}
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
