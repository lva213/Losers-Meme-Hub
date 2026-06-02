import React, { useMemo, useState } from "react";
import { useAccount, useReadContracts } from "wagmi";
import { ConnectButton } from "@rainbow-me/rainbowkit";
import { formatUnits, parseUnits } from "viem";
import {
  Lock,
  Gift,
  Clock,
  AlertTriangle,
  Loader2,
  ExternalLink,
  CheckCircle2,
  Wallet,
} from "lucide-react";
import {
  TOKEN_ADDRESS,
  LOCK_DURATIONS,
  LOCK_FEE_BPS,
  erc20Abi,
} from "@/lib/contracts";
import {
  useLockerData,
  useLockTokenInfo,
  useLockerActions,
  type UserLock,
} from "@/hooks/use-locker";
import { useTokenPrice } from "@/hooks/use-token-price";

const FEE_RATE = LOCK_FEE_BPS / 10_000; // 0.06
const LOSERS_LOWER = TOKEN_ADDRESS.toLowerCase();
const ADDR_RE = /^0x[0-9a-fA-F]{40}$/;

function shortAddr(a: string) {
  return `${a.slice(0, 6)}…${a.slice(-4)}`;
}

function fmt(n: number, max = 4) {
  if (!Number.isFinite(n)) return "0";
  if (n > 0 && n < 0.0001) return n.toExponential(2);
  return n.toLocaleString("en-US", { maximumFractionDigits: max });
}

function usd(n: number) {
  if (!Number.isFinite(n)) return "$0";
  if (n > 0 && n < 0.01) return `$${n.toFixed(4)}`;
  return n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 });
}

function numToWei(value: number, decimals: number): bigint | null {
  if (!Number.isFinite(value) || value <= 0) return null;
  try {
    return parseUnits(value.toFixed(Math.min(decimals, 18)), decimals);
  } catch {
    return null;
  }
}

function parseAmountWei(amount: string, decimals: number): bigint | null {
  const s = amount.trim();
  if (!s || !/^[0-9]*\.?[0-9]+$/.test(s)) return null;
  try {
    const wei = parseUnits(s, decimals);
    return wei > 0n ? wei : null;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Create-lock form
// ---------------------------------------------------------------------------

function CreateLockForm({ onConfirmed }: { onConfirmed: () => void }) {
  const { isConnected } = useAccount();
  const [tokenAddress, setTokenAddress] = useState("");
  const [amount, setAmount] = useState("");
  const [durationDays, setDurationDays] = useState<number>(LOCK_DURATIONS[1].days);

  const tokenInfo = useLockTokenInfo(tokenAddress);
  const tokenPrice = useTokenPrice(tokenAddress);
  const losersPrice = useTokenPrice(TOKEN_ADDRESS);
  const { global } = useLockerData();
  const actions = useLockerActions(onConfirmed);

  const normalized = tokenAddress.trim();
  const validAddr = ADDR_RE.test(normalized);
  const isLosersToken = validAddr && normalized.toLowerCase() === LOSERS_LOWER;

  const tier = LOCK_DURATIONS.find((d) => d.days === durationDays) ?? LOCK_DURATIONS[1];

  const amountNum = Number(amount);
  const amountWei = parseAmountWei(amount, tokenInfo.decimals);

  // Fee math: 6% of locked USD value, paid in $LOSERS.
  const usdValue =
    amountWei && tokenPrice.priceUsd ? amountNum * tokenPrice.priceUsd : 0;
  const feeUsd = usdValue * FEE_RATE;
  const feeLosers =
    feeUsd > 0 && losersPrice.priceUsd ? feeUsd / losersPrice.priceUsd : 0;
  const feeWei = numToWei(feeLosers, 18);
  const rewardLosers = feeLosers * (tier.rewardBps / 10_000);

  const pricesReady = !!tokenPrice.priceUsd && !!losersPrice.priceUsd;

  // Balance + allowance checks.
  const needTokenApproval =
    !isLosersToken && !!amountWei && tokenInfo.allowanceWei < amountWei;
  const needLosersApproval = isLosersToken
    ? !!amountWei && !!feeWei && global.losersAllowanceWei < amountWei + feeWei
    : !!feeWei && global.losersAllowanceWei < feeWei;

  const insufficientTokenBalance = (() => {
    if (!amountWei) return false;
    if (isLosersToken) return feeWei ? tokenInfo.balanceWei < amountWei + feeWei : tokenInfo.balanceWei < amountWei;
    return tokenInfo.balanceWei < amountWei;
  })();
  const insufficientLosersBalance =
    !isLosersToken && !!feeWei && global.losersBalanceWei < feeWei;

  const setMax = () => {
    if (!tokenInfo.valid) return;
    let usable = tokenInfo.balanceWei;
    // When locking $LOSERS itself, the fee is paid in the same token and scales
    // with the amount (fee = amount * FEE_RATE), so the most we can lock solves
    // amount + amount*FEE_RATE <= balance  =>  amount = balance / (1 + FEE_RATE).
    if (isLosersToken) {
      usable = (usable * 10_000n) / BigInt(10_000 + LOCK_FEE_BPS);
    }
    setAmount(formatUnits(usable, tokenInfo.decimals));
  };

  // Decide the next action.
  type Step = "approveToken" | "approveLosers" | "createLock";
  const step: Step = needTokenApproval
    ? "approveToken"
    : needLosersApproval
      ? "approveLosers"
      : "createLock";

  const blockedReason = (() => {
    if (!validAddr) return "Enter a valid token address";
    if (tokenInfo.isLoading || tokenPrice.isLoading || losersPrice.isLoading) return null;
    if (tokenPrice.unpriceable) return "unpriceable";
    if (!pricesReady) return "Fetching price…";
    if (!amountWei) return "Enter an amount";
    if (!feeWei) return "Amount too small to price";
    if (insufficientTokenBalance) return `Not enough ${tokenInfo.symbol ?? "tokens"}`;
    if (insufficientLosersBalance) return "Not enough $LOSERS for the fee";
    return null;
  })();

  const canSubmit = isConnected && !actions.isBusy && blockedReason === null;

  const onPrimary = () => {
    if (!amountWei || !feeWei) return;
    const token = normalized as `0x${string}`;
    if (step === "approveToken") {
      void actions.approveToken(token, amountWei);
    } else if (step === "approveLosers") {
      const approveAmt = isLosersToken ? amountWei + feeWei : feeWei;
      void actions.approveLosers(approveAmt);
    } else {
      void actions.createLock(token, amountWei, durationDays, feeWei);
    }
  };

  const primaryLabel = (() => {
    if (actions.isBusy) {
      if (actions.pending === "approveToken" || actions.pending === "approveLosers")
        return "Approving…";
      if (actions.pending === "createLock") return "Locking…";
      return "Working…";
    }
    if (step === "approveToken") return `Approve ${tokenInfo.symbol ?? "token"}`;
    if (step === "approveLosers") return "Approve $LOSERS fee";
    return "Create lock";
  })();

  return (
    <div className="bg-card border border-border rounded-2xl p-6">
      <div className="flex items-center gap-2 text-xs uppercase tracking-widest text-primary mb-4">
        <Lock className="w-4 h-4" /> Create a lock
      </div>

      {/* Token address */}
      <label className="block text-xs uppercase tracking-widest text-muted-foreground mb-1.5">
        Token to lock
      </label>
      <div className="flex gap-2 mb-1">
        <input
          value={tokenAddress}
          onChange={(e) => setTokenAddress(e.target.value)}
          placeholder="0x… token contract address"
          spellCheck={false}
          className="flex-1 bg-background border border-border rounded-lg px-3 py-2.5 text-sm font-mono text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:border-primary/50"
        />
        <button
          type="button"
          onClick={() => setTokenAddress(TOKEN_ADDRESS)}
          className="shrink-0 text-xs font-semibold px-3 rounded-lg border border-border hover:border-primary/40 text-muted-foreground hover:text-foreground transition-colors"
        >
          Use $LOSERS
        </button>
      </div>
      {validAddr && (tokenInfo.symbol || tokenPrice.symbol) && !tokenPrice.unpriceable && (
        <div className="text-xs text-muted-foreground mb-3 flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="text-foreground font-semibold">
            {tokenInfo.symbol ?? tokenPrice.symbol}
          </span>
          {tokenPrice.priceUsd && (
            <span>
              {usd(tokenPrice.priceUsd)} <span className="text-muted-foreground/60">/ token</span>
            </span>
          )}
          {tokenPrice.source && (
            <span className="text-muted-foreground/60">via {tokenPrice.source}</span>
          )}
        </div>
      )}

      {/* Unpriceable disclaimer */}
      {tokenPrice.unpriceable && (
        <div className="mb-3 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2.5 text-xs text-destructive flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            We can't find a market price for this token on DexScreener or nad.fun, so
            we can't calculate the $LOSERS fee. Only tokens with a live market price
            can be locked.
          </span>
        </div>
      )}

      {/* Amount */}
      <label className="block text-xs uppercase tracking-widest text-muted-foreground mb-1.5">
        Amount
      </label>
      <div className="relative mb-1">
        <input
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          inputMode="decimal"
          placeholder="0.0"
          className="w-full bg-background border border-border rounded-lg px-3 py-2.5 text-sm font-mono text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:border-primary/50 pr-16"
        />
        <button
          type="button"
          onClick={setMax}
          disabled={!isConnected || !tokenInfo.valid}
          className="absolute right-2 top-1/2 -translate-y-1/2 text-xs font-bold text-primary hover:text-primary/80 disabled:opacity-40"
        >
          MAX
        </button>
      </div>
      {isConnected && tokenInfo.valid && (
        <div className="text-xs text-muted-foreground mb-3">
          Balance: {fmt(tokenInfo.balance)} {tokenInfo.symbol ?? ""}
          {usdValue > 0 && <span className="text-muted-foreground/60"> · {usd(usdValue)}</span>}
        </div>
      )}

      {/* Duration */}
      <label className="block text-xs uppercase tracking-widest text-muted-foreground mb-1.5 mt-3">
        Lock duration
      </label>
      <div className="grid grid-cols-4 gap-2 mb-4">
        {LOCK_DURATIONS.map((d) => (
          <button
            key={d.days}
            type="button"
            onClick={() => setDurationDays(d.days)}
            className={`rounded-lg border px-2 py-2 text-center transition-colors ${
              durationDays === d.days
                ? "border-primary bg-primary/10 text-foreground"
                : "border-border text-muted-foreground hover:border-primary/40"
            }`}
          >
            <div className="text-sm font-bold">{d.days}d</div>
            <div className="text-[10px] text-secondary font-semibold">{d.rewardLabel}</div>
          </button>
        ))}
      </div>

      {/* Fee + reward preview */}
      <div className="rounded-xl border border-border bg-background/60 p-4 mb-4 space-y-2 text-sm">
        <div className="flex justify-between">
          <span className="text-muted-foreground">Locked value</span>
          <span className="text-foreground font-semibold tabular-nums">{usd(usdValue)}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-muted-foreground">Fee ({LOCK_FEE_BPS / 100}%)</span>
          <span className="text-foreground font-semibold tabular-nums">
            {feeLosers > 0 ? `${fmt(feeLosers)} $LOSERS` : "—"}
            {feeUsd > 0 && <span className="text-muted-foreground/60"> ({usd(feeUsd)})</span>}
          </span>
        </div>
        <div className="flex justify-between">
          <span className="text-muted-foreground flex items-center gap-1.5">
            <Gift className="w-3.5 h-3.5 text-secondary" /> Est. reward ({tier.rewardLabel})
          </span>
          <span className="text-secondary font-semibold tabular-nums">
            {rewardLosers > 0 ? `${fmt(rewardLosers)} $LOSERS` : "—"}
          </span>
        </div>
      </div>

      {/* Action */}
      {!isConnected ? (
        <ConnectButton.Custom>
          {({ openConnectModal }) => (
            <button
              onClick={openConnectModal}
              className="w-full inline-flex items-center justify-center gap-2 bg-primary text-primary-foreground font-bold px-5 py-3 rounded-lg hover:bg-primary/90 transition-colors"
            >
              <Wallet className="w-4 h-4" /> Connect wallet
            </button>
          )}
        </ConnectButton.Custom>
      ) : (
        <button
          onClick={onPrimary}
          disabled={!canSubmit}
          className="w-full inline-flex items-center justify-center gap-2 bg-primary text-primary-foreground font-bold px-5 py-3 rounded-lg hover:bg-primary/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {actions.isBusy && <Loader2 className="w-4 h-4 animate-spin" />}
          {blockedReason && blockedReason !== "unpriceable"
            ? blockedReason
            : primaryLabel}
        </button>
      )}

      {/* Step hint */}
      {isConnected && blockedReason === null && step !== "createLock" && (
        <p className="text-xs text-muted-foreground/80 mt-2 text-center">
          Step 1 of 2 — approve, then create your lock.
        </p>
      )}

      <p className="text-[11px] text-muted-foreground/60 mt-3 leading-relaxed">
        Prices are estimates from public market data and may move between now and
        confirmation. Rewards are paid in $LOSERS at unlock, subject to the
        available reward reserve.
      </p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Your locks dashboard
// ---------------------------------------------------------------------------

function Countdown({ unlockTime }: { unlockTime: number }) {
  const now = Math.floor(Date.now() / 1000);
  const left = unlockTime - now;
  if (left <= 0) return <span className="text-secondary font-semibold">Unlockable</span>;
  const days = Math.floor(left / 86_400);
  const hours = Math.floor((left % 86_400) / 3_600);
  return (
    <span className="text-foreground tabular-nums">
      {days}d {hours}h left
    </span>
  );
}

function LockRow({
  lock,
  meta,
  onUnlock,
  busy,
}: {
  lock: UserLock;
  meta: { symbol: string; decimals: number };
  onUnlock: (id: number) => void;
  busy: boolean;
}) {
  const amount = Number(formatUnits(lock.amount, meta.decimals));
  const reward = Number(formatUnits(lock.rewardEarned, 18));
  return (
    <tr className="border-t border-border/60">
      <td className="px-4 py-3">
        <a
          href={`https://monadexplorer.com/address/${lock.token}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 font-semibold text-foreground hover:text-primary transition-colors"
        >
          {meta.symbol || shortAddr(lock.token)}
          <ExternalLink className="w-3 h-3 opacity-60" />
        </a>
      </td>
      <td className="px-4 py-3 text-right tabular-nums text-foreground">{fmt(amount)}</td>
      <td className="px-4 py-3 text-right tabular-nums text-secondary">{fmt(reward)}</td>
      <td className="px-4 py-3 text-right">
        {lock.durationDays}d
      </td>
      <td className="px-4 py-3 text-right">
        {lock.withdrawn ? (
          <span className="inline-flex items-center gap-1 text-muted-foreground">
            <CheckCircle2 className="w-3.5 h-3.5" /> Withdrawn
          </span>
        ) : (
          <Countdown unlockTime={lock.unlockTime} />
        )}
      </td>
      <td className="px-4 py-3 text-right">
        {!lock.withdrawn && (
          <button
            onClick={() => onUnlock(lock.id)}
            disabled={!lock.isUnlockable || busy}
            className="text-xs font-bold px-3 py-1.5 rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            Unlock
          </button>
        )}
      </td>
    </tr>
  );
}

function YourLocks() {
  const { isConnected } = useAccount();
  const { locks, locksLoading, global } = useLockerData();
  const actions = useLockerActions(global.refetch);

  // Fetch decimals + symbol for each distinct locked token.
  const uniqueTokens = useMemo(
    () => Array.from(new Set(locks.map((l) => l.token.toLowerCase()))) as string[],
    [locks],
  );
  const metaReads = useReadContracts({
    allowFailure: true,
    contracts: uniqueTokens.flatMap((t) => [
      { address: t as `0x${string}`, abi: erc20Abi, functionName: "symbol" } as const,
      { address: t as `0x${string}`, abi: erc20Abi, functionName: "decimals" } as const,
    ]),
    query: { enabled: uniqueTokens.length > 0 },
  });

  const metaByToken = useMemo(() => {
    const m = new Map<string, { symbol: string; decimals: number }>();
    uniqueTokens.forEach((t, i) => {
      const symbol = (metaReads.data?.[i * 2]?.result as string | undefined) ?? "";
      const decimals = (metaReads.data?.[i * 2 + 1]?.result as number | undefined) ?? 18;
      m.set(t, { symbol, decimals });
    });
    return m;
  }, [uniqueTokens, metaReads.data]);

  if (!isConnected) return null;

  return (
    <div className="bg-card border border-border rounded-2xl p-6">
      <div className="flex items-center gap-2 text-xs uppercase tracking-widest text-primary mb-4">
        <Clock className="w-4 h-4" /> Your locks
      </div>
      {locksLoading && locks.length === 0 ? (
        <div className="text-sm text-muted-foreground flex items-center gap-2 py-6 justify-center">
          <Loader2 className="w-4 h-4 animate-spin" /> Loading your locks…
        </div>
      ) : locks.length === 0 ? (
        <div className="text-sm text-muted-foreground py-6 text-center">
          You don't have any locks yet. Create one to get started.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-muted-foreground uppercase text-xs tracking-widest">
                <th className="text-left font-semibold px-4 py-2">Token</th>
                <th className="text-right font-semibold px-4 py-2">Amount</th>
                <th className="text-right font-semibold px-4 py-2">Reward</th>
                <th className="text-right font-semibold px-4 py-2">Term</th>
                <th className="text-right font-semibold px-4 py-2">Status</th>
                <th className="text-right font-semibold px-4 py-2"></th>
              </tr>
            </thead>
            <tbody>
              {locks.map((lock) => (
                <LockRow
                  key={lock.id}
                  lock={lock}
                  meta={metaByToken.get(lock.token.toLowerCase()) ?? { symbol: "", decimals: 18 }}
                  onUnlock={(id) => void actions.unlock(id)}
                  busy={actions.isBusy}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Public widget
// ---------------------------------------------------------------------------

export function LockerWidget() {
  const { global } = useLockerData();
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
      <CreateLockForm onConfirmed={global.refetch} />
      <YourLocks />
    </div>
  );
}

export function useLockerLiveStats() {
  return useLockerData().global;
}
