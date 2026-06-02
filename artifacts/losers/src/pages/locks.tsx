import React from "react";
import { Link } from "wouter";
import {
  Boxes,
  ExternalLink,
  Lock,
  RefreshCw,
  Clock,
  CheckCircle2,
  Unlock,
  ImageOff,
} from "lucide-react";
import { useGetLocks, getGetLocksQueryKey } from "@workspace/api-client-react";
import { SiteNav } from "@/components/site-nav";
import { SiteFooter } from "@/components/site-footer";

const EXPLORER = "https://monadexplorer.com/address/";

function shortAddr(addr: string): string {
  return `${addr.slice(0, 6)}…${addr.slice(-4)}`;
}

function fmtAmount(value: string): string {
  const n = Number(value);
  if (!Number.isFinite(n)) return value;
  if (n > 0 && n < 0.0001) return n.toExponential(2);
  return n.toLocaleString("en-US", { maximumFractionDigits: 4 });
}

function statusLabel(entry: {
  withdrawn: boolean;
  isUnlockable: boolean;
  unlockTime: number;
}) {
  if (entry.withdrawn) {
    return {
      text: "Withdrawn",
      icon: CheckCircle2,
      className: "text-muted-foreground border-border bg-muted/30",
    };
  }
  if (entry.isUnlockable) {
    return {
      text: "Unlockable",
      icon: Unlock,
      className: "text-secondary border-secondary/40 bg-secondary/10",
    };
  }
  const left = entry.unlockTime - Math.floor(Date.now() / 1000);
  const days = Math.max(0, Math.floor(left / 86_400));
  return {
    text: days > 0 ? `${days}d locked` : "Locked",
    icon: Lock,
    className: "text-primary border-primary/40 bg-primary/10",
  };
}

export default function Locks() {
  const { data, isLoading, isError, isFetching, refetch } = useGetLocks({
    query: { queryKey: getGetLocksQueryKey(), refetchInterval: 30_000 },
  });

  const entries = data?.entries ?? [];
  const activeCount = entries.filter((e) => !e.withdrawn).length;

  return (
    <div className="min-h-screen bg-background text-foreground font-mono">
      <SiteNav />

      {/* Hero */}
      <header className="pt-32 pb-12 px-4 md:px-8 border-b border-border/50 bg-muted/10">
        <div className="max-w-5xl mx-auto">
          <div className="flex items-center gap-2 text-xs uppercase tracking-widest text-primary mb-4">
            <Boxes className="w-4 h-4" /> Lock Directory
          </div>
          <h1 className="text-4xl md:text-6xl font-black uppercase tracking-tight text-foreground mb-4">
            Every lock, in the open
          </h1>
          <p className="text-muted-foreground text-base md:text-lg max-w-2xl">
            Every token time-locked in the $LOSERS Locker, public for anyone to
            verify. Lock owners can add a photo, name, and description so
            holders know exactly what's locked and why.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link
              href="/locker"
              className="inline-flex items-center gap-2 bg-primary text-primary-foreground font-bold px-5 py-2.5 rounded-lg hover:bg-primary/90 transition-colors"
            >
              <Lock className="w-4 h-4" /> Lock your tokens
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
        <div className="max-w-5xl mx-auto grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="bg-card border border-border rounded-lg px-5 py-4">
            <div className="text-xs uppercase tracking-widest text-muted-foreground mb-1">
              Total Locks
            </div>
            <div className="text-2xl font-black text-foreground">
              {data ? data.count : "—"}
            </div>
          </div>
          <div className="bg-card border border-border rounded-lg px-5 py-4">
            <div className="text-xs uppercase tracking-widest text-muted-foreground mb-1">
              Active Locks
            </div>
            <div className="text-2xl font-black text-foreground">
              {data ? activeCount : "—"}
            </div>
          </div>
        </div>
      </section>

      {/* Directory */}
      <main className="px-4 md:px-8 py-10">
        <div className="max-w-5xl mx-auto">
          {isLoading ? (
            <div className="text-center py-20 text-muted-foreground">
              Loading the locks…
            </div>
          ) : isError ? (
            <div className="text-center py-20">
              <p className="text-destructive font-semibold mb-2">
                Couldn't load the directory.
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
                No locks yet.
              </p>
              <p className="text-muted-foreground mb-6">
                Be the first project to lock and prove it.
              </p>
              <Link
                href="/locker"
                className="inline-flex items-center gap-2 bg-primary text-primary-foreground font-bold px-5 py-2.5 rounded-lg hover:bg-primary/90 transition-colors"
              >
                <Lock className="w-4 h-4" /> Create a lock
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {entries.map((entry) => {
                const status = statusLabel(entry);
                const StatusIcon = status.icon;
                const title =
                  entry.name?.trim() ||
                  `${entry.tokenSymbol ?? "Token"} lock #${entry.lockId}`;
                return (
                  <article
                    key={entry.lockId}
                    className="bg-card border border-border rounded-xl overflow-hidden flex flex-col hover:border-primary/40 transition-colors"
                  >
                    {/* Image */}
                    <div className="aspect-[16/10] bg-muted/30 border-b border-border/60 flex items-center justify-center overflow-hidden">
                      {entry.imageUrl ? (
                        <img
                          src={entry.imageUrl}
                          alt={title}
                          loading="lazy"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="flex flex-col items-center gap-1.5 text-muted-foreground/50">
                          <ImageOff className="w-7 h-7" />
                          <span className="text-[10px] uppercase tracking-widest">
                            No image
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Body */}
                    <div className="p-4 flex flex-col flex-1">
                      <div className="flex items-start justify-between gap-2 mb-2">
                        <h3 className="font-bold text-foreground leading-tight line-clamp-2">
                          {title}
                        </h3>
                        <span
                          className={`shrink-0 inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide px-2 py-1 rounded-full border ${status.className}`}
                        >
                          <StatusIcon className="w-3 h-3" /> {status.text}
                        </span>
                      </div>

                      {entry.description?.trim() && (
                        <p className="text-sm text-muted-foreground leading-relaxed mb-3 line-clamp-3">
                          {entry.description}
                        </p>
                      )}

                      <div className="mt-auto space-y-2 text-sm">
                        <div className="flex items-center justify-between">
                          <span className="text-muted-foreground">Amount</span>
                          <span className="font-semibold tabular-nums text-foreground">
                            {fmtAmount(entry.amount)}{" "}
                            <span className="text-muted-foreground">
                              {entry.tokenSymbol ?? shortAddr(entry.token)}
                            </span>
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-muted-foreground">Term</span>
                          <span className="text-foreground inline-flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5 text-primary" />{" "}
                            {entry.durationDays}d
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-muted-foreground">Owner</span>
                          <a
                            href={`${EXPLORER}${entry.owner}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-foreground hover:text-primary transition-colors"
                          >
                            {shortAddr(entry.owner)}
                            <ExternalLink className="w-3 h-3 opacity-60" />
                          </a>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-muted-foreground">Token</span>
                          <a
                            href={`${EXPLORER}${entry.token}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-foreground hover:text-primary transition-colors"
                          >
                            {entry.tokenSymbol ?? shortAddr(entry.token)}
                            <ExternalLink className="w-3 h-3 opacity-60" />
                          </a>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {data?.generatedAt ? (
            <p className="text-center text-xs text-muted-foreground mt-8">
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
