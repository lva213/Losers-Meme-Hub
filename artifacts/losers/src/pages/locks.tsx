import React, { useState } from "react";
import { Link } from "wouter";
import { ConnectButton } from "@rainbow-me/rainbowkit";
import { useAccount, useSignMessage } from "wagmi";
import {
  Boxes,
  ExternalLink,
  Lock,
  RefreshCw,
  Clock,
  CheckCircle2,
  Unlock,
  ImageOff,
  X,
  MessageCircle,
  Loader2,
  Wallet,
  Send,
  Smile,
  Image as ImageIcon,
  Search,
  DollarSign,
} from "lucide-react";
import {
  useGetLocks,
  getGetLocksQueryKey,
  useGetLockComments,
  getGetLockCommentsQueryKey,
  usePostLockComment,
  useSearchGifs,
  getSearchGifsQueryKey,
  type LockEntry,
  type Gif,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { SiteNav } from "@/components/site-nav";
import { SiteFooter } from "@/components/site-footer";
import { useToast } from "@/hooks/use-toast";
import { TOKEN_ADDRESS, LOCKER_ADDRESS } from "@/lib/contracts";
import { useTokenPrice } from "@/hooks/use-token-price";

const EXPLORER = "https://monadexplorer.com/address/";
const MAX_COMMENT = 500;

// A small built-in emoji set — no extra dependency, just enough to be fun.
const EMOJIS = [
  "😂",
  "🤣",
  "😭",
  "💀",
  "🔥",
  "🚀",
  "🌙",
  "💎",
  "🙌",
  "👏",
  "💪",
  "🧠",
  "👀",
  "😎",
  "🥲",
  "😅",
  "😤",
  "🤡",
  "🐂",
  "🐻",
  "📈",
  "📉",
  "💰",
  "🤑",
  "🫡",
  "🤝",
  "✅",
  "❌",
  "⚠️",
  "💩",
  "🎉",
  "❤️",
  "🧡",
  "💛",
  "💚",
  "💙",
  "💜",
  "🖤",
  "🤮",
  "😤",
  "🥳",
  "😱",
  "🤔",
  "🫠",
  "🙏",
  "👑",
  "⚡",
  "🌈",
];

// Mirror of the server's link rule so we can warn before asking for a
// signature. The server is authoritative; this is purely UX. A general
// `host.tld` detector (TLD = 2+ letters) — hex addresses, decimals, and
// abbreviations (U.S., a.m.) are NOT flagged.
// MUST stay byte-identical to LINK_RE in
// artifacts/api-server/src/routes/locks.ts.
const LINK_RE =
  /(?:\b(?:https?|ftp|mailto):)|(?:\bwww\.)|(?:\b[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*\.[a-z]{2,24}\b)/i;

function containsLink(text: string): boolean {
  return LINK_RE.test(text);
}

function fmtUsd(n: number): string {
  return n.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: n < 1 ? 4 : 2,
  });
}

function shortAddr(addr: string): string {
  return `${addr.slice(0, 6)}…${addr.slice(-4)}`;
}

function fmtAmount(value: string): string {
  const n = Number(value);
  if (!Number.isFinite(n)) return value;
  if (n > 0 && n < 0.0001) return n.toExponential(2);
  return n.toLocaleString("en-US", { maximumFractionDigits: 4 });
}

function timeAgo(iso: string): string {
  const then = new Date(iso).getTime();
  if (!Number.isFinite(then)) return "";
  const secs = Math.max(0, Math.floor((Date.now() - then) / 1000));
  if (secs < 60) return "just now";
  const mins = Math.floor(secs / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(iso).toLocaleDateString();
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

function lockTitle(entry: LockEntry): string {
  return (
    entry.name?.trim() ||
    `${entry.tokenSymbol ?? "Token"} lock #${entry.lockId}`
  );
}

function GifPicker({
  onPick,
  onClose,
}: {
  onPick: (gif: Gif) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");

  React.useEffect(() => {
    const t = setTimeout(() => setDebounced(query.trim()), 350);
    return () => clearTimeout(t);
  }, [query]);

  const params = { q: debounced || undefined, limit: 24 };
  const { data, isLoading, isError, error } = useSearchGifs(params, {
    query: { queryKey: getSearchGifsQueryKey(params), staleTime: 60_000 },
  });

  const unconfigured = (error as { status?: number } | null)?.status === 503;
  const gifs = data?.gifs ?? [];

  return (
    <div className="mt-2 rounded-lg border border-border bg-card p-2">
      <div className="flex items-center gap-2 mb-2">
        <div className="relative flex-1">
          <Search className="absolute left-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground/60" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search GIFs…"
            autoFocus
            className="w-full bg-background/60 border border-border rounded-md pl-7 pr-2 py-1.5 text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:border-primary/40"
          />
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted/40"
          aria-label="Close GIF picker"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {unconfigured ? (
        <p className="text-xs text-muted-foreground/70 py-4 text-center">
          GIF search isn't available right now.
        </p>
      ) : isError ? (
        <p className="text-xs text-destructive py-4 text-center">
          Couldn't load GIFs. Try again.
        </p>
      ) : isLoading ? (
        <div className="py-6 flex justify-center">
          <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
        </div>
      ) : gifs.length === 0 ? (
        <p className="text-xs text-muted-foreground/70 py-4 text-center">
          No GIFs found.
        </p>
      ) : (
        <div className="grid grid-cols-3 gap-1.5 max-h-56 overflow-y-auto">
          {gifs.map((g) => (
            <button
              key={g.id}
              type="button"
              onClick={() => onPick(g)}
              className="block rounded-md overflow-hidden border border-transparent hover:border-primary/60 focus:outline-none focus:border-primary"
            >
              <img
                src={g.previewUrl}
                alt="GIF"
                loading="lazy"
                className="w-full h-20 object-cover bg-muted/40"
              />
            </button>
          ))}
        </div>
      )}
      <p className="text-[10px] text-muted-foreground/50 text-center mt-1.5">
        Powered by GIPHY
      </p>
    </div>
  );
}

function CommentComposer({ lockId }: { lockId: number }) {
  const { isConnected } = useAccount();
  const { signMessageAsync } = useSignMessage();
  const postMutation = usePostLockComment();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [body, setBody] = useState("");
  const [gif, setGif] = useState<Gif | null>(null);
  const [showEmoji, setShowEmoji] = useState(false);
  const [showGif, setShowGif] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const busy = submitting || postMutation.isPending;
  const trimmed = body.trim();
  const canPost = (trimmed.length > 0 || gif !== null) && !busy;

  const addEmoji = (emoji: string) => {
    setBody((prev) => (prev + emoji).slice(0, MAX_COMMENT));
  };

  const onPost = async () => {
    if (trimmed.length === 0 && !gif) return;

    if (containsLink(trimmed)) {
      toast({
        title: "Links aren't allowed",
        description: "Keep comments link-free — use a GIF or just words.",
        variant: "destructive",
      });
      return;
    }

    setSubmitting(true);
    try {
      const issuedAt = Date.now();
      const gifUrl = gif?.url ?? "";
      // MUST match the server's buildCommentMessage exactly (raw, un-trimmed).
      const message = [
        "$LOSERS Locker — Post comment",
        "",
        `Lock ID: ${lockId}`,
        `Comment: ${body}`,
        `GIF: ${gifUrl}`,
        `Issued At: ${issuedAt}`,
      ].join("\n");

      const signature = await signMessageAsync({ message });

      await postMutation.mutateAsync({
        lockId,
        data: { body, gifUrl: gifUrl || undefined, signature, issuedAt },
      });

      await queryClient.invalidateQueries({
        queryKey: getGetLockCommentsQueryKey(lockId),
      });
      setBody("");
      setGif(null);
      setShowEmoji(false);
      setShowGif(false);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Please try again.";
      toast({
        title: "Couldn't post comment",
        description: msg.slice(0, 160),
        variant: "destructive",
      });
    } finally {
      setSubmitting(false);
    }
  };

  if (!isConnected) {
    return (
      <div className="rounded-lg border border-border bg-background/60 p-4 text-center">
        <p className="text-sm text-muted-foreground mb-3">
          Connect your wallet to comment. Posting is free — it just needs a
          signature, no gas.
        </p>
        <ConnectButton.Custom>
          {({ openConnectModal }) => (
            <button
              onClick={openConnectModal}
              className="inline-flex items-center justify-center gap-2 bg-primary text-primary-foreground font-bold px-5 py-2.5 rounded-lg hover:bg-primary/90 transition-colors"
            >
              <Wallet className="w-4 h-4" /> Connect wallet
            </button>
          )}
        </ConnectButton.Custom>
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-border bg-background/60 p-3">
      <textarea
        value={body}
        onChange={(e) => setBody(e.target.value.slice(0, MAX_COMMENT))}
        placeholder="Say something about this lock…"
        rows={3}
        className="w-full resize-none bg-transparent text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none"
      />

      {gif && (
        <div className="relative inline-block mt-1 mb-2">
          <img
            src={gif.previewUrl}
            alt="Selected GIF"
            className="max-h-28 rounded-lg border border-border"
          />
          <button
            type="button"
            onClick={() => setGif(null)}
            className="absolute -top-2 -right-2 bg-card border border-border rounded-full p-0.5 text-muted-foreground hover:text-foreground"
            aria-label="Remove GIF"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {showEmoji && (
        <div className="mt-2 rounded-lg border border-border bg-card p-2 grid grid-cols-8 gap-1 max-h-40 overflow-y-auto">
          {EMOJIS.map((e) => (
            <button
              key={e}
              type="button"
              onClick={() => addEmoji(e)}
              className="text-xl leading-none rounded-md p-1 hover:bg-muted/50"
            >
              {e}
            </button>
          ))}
        </div>
      )}

      {showGif && (
        <GifPicker
          onPick={(g) => {
            setGif(g);
            setShowGif(false);
          }}
          onClose={() => setShowGif(false)}
        />
      )}

      <div className="flex items-center justify-between mt-2">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => {
              setShowEmoji((v) => !v);
              setShowGif(false);
            }}
            className={`p-1.5 rounded-md hover:bg-muted/50 transition-colors ${
              showEmoji ? "text-primary" : "text-muted-foreground"
            }`}
            aria-label="Add emoji"
          >
            <Smile className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => {
              setShowGif((v) => !v);
              setShowEmoji(false);
            }}
            className={`p-1.5 rounded-md hover:bg-muted/50 transition-colors ${
              showGif ? "text-primary" : "text-muted-foreground"
            }`}
            aria-label="Add GIF"
          >
            <ImageIcon className="w-5 h-5" />
          </button>
          <span className="text-[11px] text-muted-foreground/60 tabular-nums ml-1">
            {body.length}/{MAX_COMMENT}
          </span>
        </div>
        <button
          onClick={onPost}
          disabled={!canPost}
          className="inline-flex items-center gap-2 bg-primary text-primary-foreground font-bold px-4 py-2 rounded-lg text-sm hover:bg-primary/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {busy ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Send className="w-4 h-4" />
          )}
          {busy ? "Signing…" : "Sign & post"}
        </button>
      </div>
    </div>
  );
}

function LockDetailModal({
  entry,
  onClose,
}: {
  entry: LockEntry;
  onClose: () => void;
}) {
  const { data, isLoading, isError, refetch } = useGetLockComments(
    entry.lockId,
    {
      query: {
        queryKey: getGetLockCommentsQueryKey(entry.lockId),
        refetchInterval: 20_000,
        // The generated hook gates on `!!(lockId)`, which would disable lock #0
        // (lock ids are 0-based array indices). Force-enable for any valid id.
        enabled: Number.isInteger(entry.lockId) && entry.lockId >= 0,
      },
    },
  );
  const status = statusLabel(entry);
  const StatusIcon = status.icon;
  const title = lockTitle(entry);
  const comments = data?.comments ?? [];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-card border border-border w-full sm:max-w-lg sm:rounded-xl rounded-t-xl max-h-[92vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 p-4 border-b border-border/60">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-12 h-12 shrink-0 rounded-lg overflow-hidden bg-muted/30 border border-border/60 flex items-center justify-center">
              {entry.imageUrl ? (
                <img
                  src={entry.imageUrl}
                  alt={title}
                  className="w-full h-full object-cover"
                />
              ) : (
                <ImageOff className="w-5 h-5 text-muted-foreground/50" />
              )}
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-foreground leading-tight line-clamp-2">
                {title}
              </h3>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full border ${status.className}`}
                >
                  <StatusIcon className="w-3 h-3" /> {status.text}
                </span>
                {LOCKER_ADDRESS && (
                  <a
                    href={`${EXPLORER}${LOCKER_ADDRESS}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-primary hover:underline"
                  >
                    Verify here <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            </div>
          </div>
          <button
            onClick={onClose}
            className="shrink-0 text-muted-foreground hover:text-foreground"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="overflow-y-auto p-4 space-y-4">
          {entry.description?.trim() && (
            <p className="text-sm text-muted-foreground leading-relaxed">
              {entry.description}
            </p>
          )}

          {/* Lock facts */}
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div>
              <div className="text-xs uppercase tracking-widest text-muted-foreground mb-0.5">
                Amount
              </div>
              <div className="font-semibold tabular-nums text-foreground">
                {fmtAmount(entry.amount)}{" "}
                <span className="text-muted-foreground">
                  {entry.tokenSymbol ?? shortAddr(entry.token)}
                </span>
              </div>
            </div>
            <div>
              <div className="text-xs uppercase tracking-widest text-muted-foreground mb-0.5">
                Term
              </div>
              <div className="text-foreground inline-flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-primary" />{" "}
                {entry.durationDays}d
              </div>
            </div>
            <div>
              <div className="text-xs uppercase tracking-widest text-muted-foreground mb-0.5">
                Owner
              </div>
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
            <div>
              <div className="text-xs uppercase tracking-widest text-muted-foreground mb-0.5">
                Token
              </div>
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

          {/* Comments */}
          <div className="pt-2 border-t border-border/60">
            <div className="flex items-center gap-2 mb-3 text-sm font-bold text-foreground">
              <MessageCircle className="w-4 h-4 text-primary" />
              Comments
              <span className="text-muted-foreground font-normal">
                {comments.length > 0 ? `(${comments.length})` : ""}
              </span>
            </div>

            {isLoading ? (
              <p className="text-sm text-muted-foreground py-4 text-center">
                Loading comments…
              </p>
            ) : isError ? (
              <div className="text-center py-4">
                <p className="text-sm text-destructive mb-2">
                  Couldn't load comments.
                </p>
                <button
                  onClick={() => refetch()}
                  className="inline-flex items-center gap-1 text-primary text-sm hover:underline"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Retry
                </button>
              </div>
            ) : comments.length === 0 ? (
              <p className="text-sm text-muted-foreground/70 py-3 text-center">
                No comments yet. Be the first.
              </p>
            ) : (
              <ul className="space-y-3 mb-4">
                {comments.map((c) => (
                  <li
                    key={c.id}
                    className="rounded-lg border border-border/60 bg-background/40 p-3"
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <a
                        href={`${EXPLORER}${c.author}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                      >
                        {shortAddr(c.author)}
                        <ExternalLink className="w-3 h-3 opacity-60" />
                      </a>
                      <span className="text-[11px] text-muted-foreground/60">
                        {timeAgo(c.createdAt)}
                      </span>
                    </div>
                    {c.body && (
                      <p className="text-sm text-foreground/90 whitespace-pre-wrap break-words">
                        {c.body}
                      </p>
                    )}
                    {c.gifUrl && (
                      <img
                        src={c.gifUrl}
                        alt="GIF"
                        loading="lazy"
                        className="mt-2 max-h-48 rounded-lg border border-border/60"
                      />
                    )}
                  </li>
                ))}
              </ul>
            )}

            <CommentComposer lockId={entry.lockId} />
          </div>
        </div>
      </div>
    </div>
  );
}

export default function Locks() {
  const { data, isLoading, isError, isFetching, refetch } = useGetLocks({
    query: { queryKey: getGetLocksQueryKey(), refetchInterval: 30_000 },
  });
  const [activeLock, setActiveLock] = useState<LockEntry | null>(null);
  const { priceUsd } = useTokenPrice(TOKEN_ADDRESS);

  const entries = data?.entries ?? [];
  const activeCount = entries.filter((e) => !e.withdrawn).length;

  // Sum of $LOSERS still locked (active locks of the $LOSERS token only).
  const lockedLosers = entries.reduce((sum, e) => {
    if (e.withdrawn) return sum;
    if (e.token.toLowerCase() !== TOKEN_ADDRESS.toLowerCase()) return sum;
    const n = Number(e.amount);
    return Number.isFinite(n) ? sum + n : sum;
  }, 0);
  const lockedUsd = priceUsd !== null ? lockedLosers * priceUsd : null;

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
            verify. Lock owners can add a photo, name, and description — and
            anyone can click in to comment.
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
        <div className="max-w-5xl mx-auto grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-card border border-border rounded-lg px-5 py-4">
            <div className="text-xs uppercase tracking-widest text-muted-foreground mb-1">
              Total Locks
            </div>
            <div className="text-2xl font-black text-foreground">
              {data ? data.count : "—"}
            </div>
          </div>
          <div className="bg-card border border-border rounded-lg px-5 py-4">
            <div className="flex items-center gap-1 text-xs uppercase tracking-widest text-muted-foreground mb-1">
              <DollarSign className="w-3.5 h-3.5" /> Total Locked in USD
            </div>
            <div className="text-2xl font-black text-foreground">
              {data && lockedUsd !== null ? fmtUsd(lockedUsd) : "—"}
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
                const title = lockTitle(entry);
                return (
                  <article
                    key={entry.lockId}
                    onClick={() => setActiveLock(entry)}
                    className="group bg-card border border-border rounded-xl overflow-hidden flex flex-col hover:border-primary/40 transition-colors cursor-pointer text-left"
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
                        <h3 className="font-bold text-foreground leading-tight line-clamp-2 group-hover:text-primary transition-colors">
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
                          <span className="text-foreground">
                            {shortAddr(entry.owner)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between pt-1 text-primary/90 group-hover:text-primary transition-colors">
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
                            <MessageCircle className="w-3.5 h-3.5" /> View &
                            comment
                          </span>
                          <span className="text-xs">→</span>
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

      {activeLock && (
        <LockDetailModal
          entry={activeLock}
          onClose={() => setActiveLock(null)}
        />
      )}
    </div>
  );
}
