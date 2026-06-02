import React, { useMemo, useState } from "react";
import { useAccount } from "wagmi";
import { ConnectButton } from "@rainbow-me/rainbowkit";
import { formatUnits, parseUnits } from "viem";
import {
  CalendarClock,
  Gift,
  AlertTriangle,
  Loader2,
  ExternalLink,
  CheckCircle2,
  Wallet,
  Users,
  ArrowDownToLine,
} from "lucide-react";
import {
  TOKEN_ADDRESS,
  VESTING_FEE_BPS,
  VESTING_DURATIONS,
} from "@/lib/contracts";
import {
  useVestingGlobal,
  useMyVesting,
  useMyCreatedVesting,
  useAllVesting,
  useVestTokenInfo,
  useVestingActions,
  useTokenMetaMap,
  type VestingSchedule,
} from "@/hooks/use-vesting";
import { useTokenPrice } from "@/hooks/use-token-price";

const FEE_RATE = VESTING_FEE_BPS / 10_000; // 0.06
const LOSERS_LOWER = TOKEN_ADDRESS.toLowerCase();
const ADDR_RE = /^0x[0-9a-fA-F]{40}$/;
const MONTH_SECONDS = 30 * 24 * 60 * 60;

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
function fmtDate(ts: number) {
  if (!ts) return "—";
  return new Date(ts * 1000).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });
}

// Live stats for the page header.
export function useVestingLiveStats() {
  const g = useVestingGlobal();
  return {
    schedulesCount: g.schedulesCount,
    activeSchedules: g.activeSchedules,
    totalReleased: g.totalReleased,
    totalFeesCollected: g.totalFeesCollected,
  };
}

// ---------------------------------------------------------------------------
// Create-vesting form
// ---------------------------------------------------------------------------

function CreateVestingForm({ onConfirmed }: { onConfirmed: () => void }) {
  const { address, isConnected } = useAccount();
  const [tokenAddress, setTokenAddress] = useState("");
  const [confirmedAddress, setConfirmedAddress] = useState("");
  const [amount, setAmount] = useState("");
  const [beneficiary, setBeneficiary] = useState("");
  const [durationMonths, setDurationMonths] = useState<number>(VESTING_DURATIONS[2].months);
  const [cliffMonths, setCliffMonths] = useState<string>("0");
  const [startMode, setStartMode] = useState<"now" | "later">("now");
  const [startDate, setStartDate] = useState<string>(""); // datetime-local value

  const tokenInfo = useVestTokenInfo(confirmedAddress);
  const tokenPrice = useTokenPrice(confirmedAddress);
  const losersPrice = useTokenPrice(TOKEN_ADDRESS);
  const global = useVestingGlobal();
  const actions = useVestingActions(onConfirmed);

  const normalized = tokenAddress.trim();
  const validInput = ADDR_RE.test(normalized);
  const validAddr = ADDR_RE.test(confirmedAddress);
  const isConfirmed = validAddr && normalized.toLowerCase() === confirmedAddress.toLowerCase();
  const isLosersToken = validAddr && confirmedAddress.toLowerCase() === LOSERS_LOWER;

  const confirmAddress = () => {
    if (validInput) setConfirmedAddress(normalized);
  };
  const onAddressChange = (value: string) => {
    setTokenAddress(value);
    if (confirmedAddress && value.trim().toLowerCase() !== confirmedAddress.toLowerCase()) {
      setConfirmedAddress("");
    }
  };

  // Default the beneficiary to the connected wallet (team self-vesting is common).
  const useSelf = () => address && setBeneficiary(address);

  const amountNum = Number(amount);
  const amountWei = parseAmountWei(amount, tokenInfo.decimals);
  const beneficiaryValid = ADDR_RE.test(beneficiary.trim());
  const cliffNum = Math.max(0, Math.floor(Number(cliffMonths) || 0));
  const cliffValid = cliffNum <= durationMonths;

  // Start time: "now" → 0 (contract treats 0 as block.timestamp); "later" → the
  // chosen datetime as unix seconds (must be in the future).
  const startSeconds = (() => {
    if (startMode === "now") return 0;
    if (!startDate) return -1; // not yet chosen
    const ms = new Date(startDate).getTime();
    if (!Number.isFinite(ms)) return -1;
    return Math.floor(ms / 1000);
  })();
  const startValid = startMode === "now" || (startSeconds > Math.floor(Date.now() / 1000));

  // Fee math: 6% of vested USD value, paid in $LOSERS.
  const usdValue = amountWei && tokenPrice.priceUsd ? amountNum * tokenPrice.priceUsd : 0;
  const feeUsd = usdValue * FEE_RATE;
  const feeLosers = feeUsd > 0 && losersPrice.priceUsd ? feeUsd / losersPrice.priceUsd : 0;
  const feeWei = numToWei(feeLosers, 18);

  const pricesReady = !!tokenPrice.priceUsd && !!losersPrice.priceUsd;

  const needTokenApproval = !isLosersToken && !!amountWei && tokenInfo.allowanceWei < amountWei;
  const needLosersApproval = isLosersToken
    ? !!amountWei && !!feeWei && global.losersAllowanceWei < amountWei + feeWei
    : !!feeWei && global.losersAllowanceWei < feeWei;

  const insufficientTokenBalance = (() => {
    if (!amountWei) return false;
    if (isLosersToken) return feeWei ? tokenInfo.balanceWei < amountWei + feeWei : tokenInfo.balanceWei < amountWei;
    return tokenInfo.balanceWei < amountWei;
  })();
  const insufficientLosersBalance = !isLosersToken && !!feeWei && global.losersBalanceWei < feeWei;

  const setMax = () => {
    if (!tokenInfo.valid) return;
    let usable = tokenInfo.balanceWei;
    if (isLosersToken) {
      usable = (usable * 10_000n) / BigInt(10_000 + VESTING_FEE_BPS);
    }
    setAmount(formatUnits(usable, tokenInfo.decimals));
  };

  type Step = "approveToken" | "approveLosers" | "createVesting";
  const step: Step = needTokenApproval ? "approveToken" : needLosersApproval ? "approveLosers" : "createVesting";

  const blockedReason = (() => {
    if (!validAddr) return validInput ? "Confirm the token address" : "Enter a valid token address";
    if (tokenInfo.isLoading || tokenPrice.isLoading || losersPrice.isLoading) return null;
    if (tokenPrice.unpriceable) return "unpriceable";
    if (!pricesReady) return "Fetching price…";
    if (!amountWei) return "Enter an amount";
    if (!beneficiaryValid) return "Enter a beneficiary address";
    if (!startValid) return startMode === "later" && !startDate ? "Pick a start date" : "Start must be in the future";
    if (!cliffValid) return "Cliff can't exceed the duration";
    if (!feeWei) return "Amount too small to price";
    if (insufficientTokenBalance) return `Not enough ${tokenInfo.symbol ?? "tokens"}`;
    if (insufficientLosersBalance) return "Not enough $LOSERS for the fee";
    return null;
  })();

  const canSubmit = isConnected && !actions.isBusy && blockedReason === null;

  const onPrimary = () => {
    if (!amountWei || !feeWei || !beneficiaryValid) return;
    const token = confirmedAddress as `0x${string}`;
    if (step === "approveToken") {
      void actions.approveToken(token, amountWei);
    } else if (step === "approveLosers") {
      const approveAmt = isLosersToken ? amountWei + feeWei : feeWei;
      void actions.approveLosers(approveAmt);
    } else {
      void actions.createVesting(
        token,
        beneficiary.trim() as `0x${string}`,
        amountWei,
        BigInt(startSeconds < 0 ? 0 : startSeconds), // 0 = start now
        BigInt(cliffNum * MONTH_SECONDS),
        BigInt(durationMonths * MONTH_SECONDS),
        feeWei,
      );
    }
  };

  const primaryLabel = (() => {
    if (actions.isBusy) {
      if (actions.pending === "approveToken" || actions.pending === "approveLosers") return "Approving…";
      if (actions.pending === "createVesting") return "Creating…";
      return "Working…";
    }
    if (step === "approveToken") return `Approve ${tokenInfo.symbol ?? "token"}`;
    if (step === "approveLosers") return "Approve $LOSERS fee";
    return "Create vesting";
  })();

  return (
    <div className="bg-card border border-border rounded-2xl p-6">
      <div className="flex items-center gap-2 text-xs uppercase tracking-widest text-primary mb-4">
        <CalendarClock className="w-4 h-4" /> Create a vesting schedule
      </div>

      {/* Token address */}
      <label className="block text-xs uppercase tracking-widest text-muted-foreground mb-1.5">
        Token to vest
      </label>
      <div className="flex gap-2 mb-1">
        <input
          value={tokenAddress}
          onChange={(e) => onAddressChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && validInput && !isConfirmed) {
              e.preventDefault();
              confirmAddress();
            }
          }}
          placeholder="0x… token contract address"
          spellCheck={false}
          className="flex-1 bg-background border border-border rounded-lg px-3 py-2.5 text-sm font-mono text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:border-primary/50"
        />
        <button
          type="button"
          onClick={confirmAddress}
          disabled={!validInput || isConfirmed}
          className="shrink-0 text-xs font-semibold px-3 rounded-lg border border-border hover:border-primary/40 text-muted-foreground hover:text-foreground transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {isConfirmed ? "Confirmed" : "Confirm"}
        </button>
      </div>
      {validAddr && (tokenInfo.symbol || tokenPrice.symbol) && !tokenPrice.unpriceable && (
        <div className="text-xs text-muted-foreground mb-3 flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="text-foreground font-semibold">{tokenInfo.symbol ?? tokenPrice.symbol}</span>
          {tokenPrice.priceUsd && (
            <span>
              {usd(tokenPrice.priceUsd)} <span className="text-muted-foreground/60">/ token</span>
            </span>
          )}
          {tokenPrice.source && <span className="text-muted-foreground/60">via {tokenPrice.source}</span>}
        </div>
      )}

      {tokenPrice.unpriceable && (
        <div className="mb-3 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2.5 text-xs text-destructive flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            We can't find a market price for this token, so we can't calculate the $LOSERS fee.
            Only tokens with a live market price can be vested.
          </span>
        </div>
      )}

      {/* Amount */}
      <label className="block text-xs uppercase tracking-widest text-muted-foreground mb-1.5">Amount</label>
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

      {/* Beneficiary */}
      <label className="block text-xs uppercase tracking-widest text-muted-foreground mb-1.5 mt-3">
        Beneficiary (who receives the tokens)
      </label>
      <div className="flex gap-2 mb-1">
        <input
          value={beneficiary}
          onChange={(e) => setBeneficiary(e.target.value)}
          placeholder="0x… recipient wallet"
          spellCheck={false}
          className="flex-1 bg-background border border-border rounded-lg px-3 py-2.5 text-sm font-mono text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:border-primary/50"
        />
        <button
          type="button"
          onClick={useSelf}
          disabled={!address}
          className="shrink-0 text-xs font-semibold px-3 rounded-lg border border-border hover:border-primary/40 text-muted-foreground hover:text-foreground transition-colors disabled:opacity-40"
        >
          Use mine
        </button>
      </div>
      {beneficiary.trim() && !beneficiaryValid && (
        <div className="text-xs text-destructive mb-2">Not a valid address.</div>
      )}

      {/* Start time */}
      <label className="block text-xs uppercase tracking-widest text-muted-foreground mb-1.5 mt-3">
        Start
      </label>
      <div className="grid grid-cols-2 gap-2 mb-2">
        {(["now", "later"] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => setStartMode(m)}
            className={`rounded-lg border px-2 py-2 text-center text-sm font-bold transition-colors ${
              startMode === m
                ? "border-primary bg-primary/10 text-foreground"
                : "border-border text-muted-foreground hover:border-primary/40"
            }`}
          >
            {m === "now" ? "Start now" : "Future date"}
          </button>
        ))}
      </div>
      {startMode === "later" && (
        <input
          type="datetime-local"
          value={startDate}
          onChange={(e) => setStartDate(e.target.value)}
          className="w-full bg-background border border-border rounded-lg px-3 py-2.5 text-sm font-mono text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:border-primary/50 mb-1"
        />
      )}

      {/* Duration + cliff */}
      <label className="block text-xs uppercase tracking-widest text-muted-foreground mb-1.5 mt-3">
        Vesting duration
      </label>
      <div className="grid grid-cols-4 gap-2 mb-3">
        {VESTING_DURATIONS.map((d) => (
          <button
            key={d.months}
            type="button"
            onClick={() => setDurationMonths(d.months)}
            className={`rounded-lg border px-2 py-2 text-center transition-colors ${
              durationMonths === d.months
                ? "border-primary bg-primary/10 text-foreground"
                : "border-border text-muted-foreground hover:border-primary/40"
            }`}
          >
            <div className="text-sm font-bold">{d.months}mo</div>
          </button>
        ))}
      </div>

      <label className="block text-xs uppercase tracking-widest text-muted-foreground mb-1.5">
        Cliff (months before anything unlocks)
      </label>
      <input
        value={cliffMonths}
        onChange={(e) => setCliffMonths(e.target.value)}
        inputMode="numeric"
        placeholder="0"
        className="w-full bg-background border border-border rounded-lg px-3 py-2.5 text-sm font-mono text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:border-primary/50 mb-1"
      />
      <p className="text-xs text-muted-foreground/70 mb-4">
        Linear vesting {startMode === "later" && startDate ? `starts ${new Date(startDate).toLocaleString()}` : "starts now"} over {durationMonths} months
        {cliffNum > 0 ? `, with nothing releasable for the first ${cliffNum} month${cliffNum > 1 ? "s" : ""}.` : "."}
      </p>

      {/* Fee preview */}
      <div className="rounded-xl border border-border bg-background/60 p-4 mb-4 space-y-2 text-sm">
        <div className="flex justify-between">
          <span className="text-muted-foreground">Vested value</span>
          <span className="text-foreground font-semibold tabular-nums">{usd(usdValue)}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-muted-foreground">Fee ({VESTING_FEE_BPS / 100}%)</span>
          <span className="text-foreground font-semibold tabular-nums">
            {feeLosers > 0 ? `${fmt(feeLosers)} $LOSERS` : "—"}
            {feeUsd > 0 && <span className="text-muted-foreground/60"> ({usd(feeUsd)})</span>}
          </span>
        </div>
        <div className="flex justify-between text-xs">
          <span className="text-muted-foreground/70">Irrevocable — no clawback once created.</span>
        </div>
      </div>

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
          {blockedReason && blockedReason !== "unpriceable" ? blockedReason : primaryLabel}
        </button>
      )}

      {isConnected && blockedReason === null && step !== "createVesting" && (
        <p className="text-xs text-muted-foreground/80 mt-2 text-center">
          Step 1 of 2 — approve, then create the schedule.
        </p>
      )}

      <p className="text-[11px] text-muted-foreground/60 mt-3 leading-relaxed">
        Schedules are irrevocable: once created, the tokens belong to the beneficiary and vest on
        the agreed curve. Prices are estimates from public market data and may move before confirmation.
      </p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// "Your vesting" — schedules the connected wallet can claim
// ---------------------------------------------------------------------------

function ScheduleProgress({ s }: { s: VestingSchedule }) {
  const pct = s.total > 0n ? Number((s.released * 10000n) / s.total) / 100 : 0;
  const vestedPct = (() => {
    const now = Math.floor(Date.now() / 1000);
    if (now < s.cliff) return 0;
    if (now >= s.end) return 100;
    const elapsed = now - s.start;
    const duration = s.end - s.start;
    return duration > 0 ? Math.min(100, (elapsed / duration) * 100) : 100;
  })();
  return (
    <div className="w-full">
      <div className="flex h-2 rounded-full overflow-hidden bg-muted/40 relative">
        <div className="bg-secondary" style={{ width: `${pct}%` }} />
        <div className="bg-primary/40" style={{ width: `${Math.max(0, vestedPct - pct)}%` }} />
      </div>
      <div className="flex justify-between text-[10px] text-muted-foreground/70 mt-1">
        <span>{pct.toFixed(0)}% claimed</span>
        <span>{vestedPct.toFixed(0)}% vested</span>
      </div>
    </div>
  );
}

function MyVestingPanel({ refreshKey }: { refreshKey: number }) {
  const { isConnected } = useAccount();
  const { schedules, isLoading, refetch } = useMyVesting();
  const actions = useVestingActions(refetch);
  const metaByToken = useTokenMetaMap(useMemo(() => schedules.map((s) => s.token), [schedules]));

  React.useEffect(() => {
    if (refreshKey > 0) refetch();
  }, [refreshKey, refetch]);

  if (!isConnected) {
    return (
      <div className="bg-card border border-border rounded-2xl p-6 text-sm text-muted-foreground">
        Connect your wallet to see vesting schedules where you're the beneficiary.
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="bg-card border border-border rounded-2xl p-6 flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="w-4 h-4 animate-spin" /> Loading your schedules…
      </div>
    );
  }

  if (schedules.length === 0) {
    return (
      <div className="bg-card border border-border rounded-2xl p-6 text-sm text-muted-foreground">
        No vesting schedules are assigned to your wallet yet.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {schedules.map((s) => {
        const meta = metaByToken.get(s.token.toLowerCase()) ?? { symbol: "", decimals: 18 };
        const releasable = Number(formatUnits(s.releasable, meta.decimals));
        const total = Number(formatUnits(s.total, meta.decimals));
        const released = Number(formatUnits(s.released, meta.decimals));
        const done = s.released >= s.total;
        return (
          <div key={s.id} className="bg-card border border-border rounded-2xl p-5">
            <div className="flex items-start justify-between gap-4 mb-3">
              <div>
                <a
                  href={`https://monadexplorer.com/address/${s.token}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-foreground hover:text-primary transition-colors"
                >
                  {meta.symbol || shortAddr(s.token)} <ExternalLink className="w-3 h-3 opacity-60" />
                </a>
                <div className="text-xs text-muted-foreground mt-0.5">
                  {fmt(released)} / {fmt(total)} {meta.symbol} vested · ends {fmtDate(s.end)}
                </div>
              </div>
              {done ? (
                <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Fully released
                </span>
              ) : (
                <button
                  onClick={() => actions.release(s.id)}
                  disabled={s.releasable === 0n || actions.isBusy}
                  className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-2 rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                >
                  {actions.isBusy && actions.pending === "release" ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <ArrowDownToLine className="w-3.5 h-3.5" />
                  )}
                  Claim {releasable > 0 ? fmt(releasable) : ""}
                </button>
              )}
            </div>
            <ScheduleProgress s={s} />
          </div>
        );
      })}
    </div>
  );
}

// Schedules the connected wallet created (read-only — only the beneficiary can claim).
function MyCreatedVestingPanel({ refreshKey }: { refreshKey: number }) {
  const { isConnected } = useAccount();
  const { schedules, isLoading, refetch } = useMyCreatedVesting();
  const metaByToken = useTokenMetaMap(useMemo(() => schedules.map((s) => s.token), [schedules]));

  React.useEffect(() => {
    if (refreshKey > 0) refetch();
  }, [refreshKey, refetch]);

  if (!isConnected) return null;
  if (isLoading) {
    return (
      <div className="bg-card border border-border rounded-2xl p-6 flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="w-4 h-4 animate-spin" /> Loading grants you created…
      </div>
    );
  }
  if (schedules.length === 0) {
    return (
      <div className="bg-card border border-border rounded-2xl p-6 text-sm text-muted-foreground">
        You haven't created any vesting grants yet.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {schedules.map((s) => {
        const meta = metaByToken.get(s.token.toLowerCase()) ?? { symbol: "", decimals: 18 };
        const total = Number(formatUnits(s.total, meta.decimals));
        const released = Number(formatUnits(s.released, meta.decimals));
        const done = s.released >= s.total;
        return (
          <div key={s.id} className="bg-card border border-border rounded-2xl p-5">
            <div className="flex items-start justify-between gap-4 mb-3">
              <div>
                <a
                  href={`https://monadexplorer.com/address/${s.token}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-foreground hover:text-primary transition-colors"
                >
                  {meta.symbol || shortAddr(s.token)} <ExternalLink className="w-3 h-3 opacity-60" />
                </a>
                <div className="text-xs text-muted-foreground mt-0.5">
                  To{" "}
                  <a
                    href={`https://monadexplorer.com/address/${s.beneficiary}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-foreground transition-colors"
                  >
                    {shortAddr(s.beneficiary)}
                  </a>{" "}
                  · {fmt(released)} / {fmt(total)} {meta.symbol} vested · ends {fmtDate(s.end)}
                </div>
              </div>
              {done ? (
                <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Fully released
                </span>
              ) : (
                <span className="text-xs text-primary font-semibold">Vesting</span>
              )}
            </div>
            <ScheduleProgress s={s} />
          </div>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Public directory of all schedules
// ---------------------------------------------------------------------------

function VestingDirectory() {
  const [page, setPage] = useState(0);
  const { schedules, isLoading, total, pageCount, pageSize } = useAllVesting(page);
  const metaByToken = useTokenMetaMap(useMemo(() => schedules.map((s) => s.token), [schedules]));

  // Sort within the current page only (each page is an on-chain slice).
  const rows = useMemo(
    () => [...schedules].sort((a, b) => b.createdAt - a.createdAt),
    [schedules],
  );

  if (isLoading) {
    return (
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="w-4 h-4 animate-spin" /> Loading schedules…
      </div>
    );
  }
  if (total === 0) {
    return <div className="text-sm text-muted-foreground">No vesting schedules created yet.</div>;
  }

  return (
    <div className="space-y-3">
    <div className="overflow-x-auto rounded-xl border border-border">
      <table className="w-full text-sm">
        <thead>
          <tr className="bg-muted/30 text-muted-foreground uppercase text-xs tracking-widest">
            <th className="text-left font-semibold px-4 py-3">Token</th>
            <th className="text-left font-semibold px-4 py-3">Beneficiary</th>
            <th className="text-right font-semibold px-4 py-3">Total</th>
            <th className="text-right font-semibold px-4 py-3">Released</th>
            <th className="text-right font-semibold px-4 py-3">Start</th>
            <th className="text-right font-semibold px-4 py-3">End</th>
            <th className="text-right font-semibold px-4 py-3">Status</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((s) => {
            const meta = metaByToken.get(s.token.toLowerCase()) ?? { symbol: "", decimals: 18 };
            const total = Number(formatUnits(s.total, meta.decimals));
            const released = Number(formatUnits(s.released, meta.decimals));
            const done = s.released >= s.total;
            return (
              <tr key={s.id} className="border-t border-border/60 hover:bg-muted/20 transition-colors">
                <td className="px-4 py-3">
                  <a
                    href={`https://monadexplorer.com/address/${s.token}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-foreground hover:text-primary transition-colors"
                  >
                    {meta.symbol || shortAddr(s.token)} <ExternalLink className="w-3 h-3 opacity-60" />
                  </a>
                </td>
                <td className="px-4 py-3">
                  <a
                    href={`https://monadexplorer.com/address/${s.beneficiary}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-muted-foreground hover:text-foreground transition-colors"
                  >
                    {shortAddr(s.beneficiary)}
                  </a>
                </td>
                <td className="px-4 py-3 text-right tabular-nums text-foreground">{fmt(total)}</td>
                <td className="px-4 py-3 text-right tabular-nums text-secondary">{fmt(released)}</td>
                <td className="px-4 py-3 text-right text-muted-foreground">{fmtDate(s.start)}</td>
                <td className="px-4 py-3 text-right text-muted-foreground">{fmtDate(s.end)}</td>
                <td className="px-4 py-3 text-right">
                  {done ? (
                    <span className="inline-flex items-center gap-1 text-muted-foreground">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Done
                    </span>
                  ) : (
                    <span className="text-primary font-semibold">Vesting</span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
    {pageCount > 1 && (
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>
          Showing {page * pageSize + 1}–{Math.min((page + 1) * pageSize, total)} of {total}
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPage((p) => Math.max(0, p - 1))}
            disabled={page === 0}
            className="px-3 py-1.5 rounded-lg border border-border hover:border-primary/40 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            Prev
          </button>
          <span className="tabular-nums">
            {page + 1} / {pageCount}
          </span>
          <button
            type="button"
            onClick={() => setPage((p) => Math.min(pageCount - 1, p + 1))}
            disabled={page >= pageCount - 1}
            className="px-3 py-1.5 rounded-lg border border-border hover:border-primary/40 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            Next
          </button>
        </div>
      </div>
    )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Top-level widget — create form + your vesting + directory
// ---------------------------------------------------------------------------

export function VestingWidget() {
  const [refreshKey, setRefreshKey] = useState(0);
  const bump = () => setRefreshKey((k) => k + 1);

  return (
    <div className="space-y-12">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <CreateVestingForm onConfirmed={bump} />
        <div>
          <div className="flex items-center gap-2 text-xs uppercase tracking-widest text-primary mb-4">
            <Gift className="w-4 h-4" /> Your vesting
          </div>
          <MyVestingPanel refreshKey={refreshKey} />
          <div className="flex items-center gap-2 text-xs uppercase tracking-widest text-primary mb-4 mt-8">
            <Gift className="w-4 h-4" /> Created by you
          </div>
          <MyCreatedVestingPanel refreshKey={refreshKey} />
        </div>
      </div>

      <div>
        <div className="flex items-center gap-2 text-xs uppercase tracking-widest text-primary mb-4">
          <Users className="w-4 h-4" /> All schedules
        </div>
        <VestingDirectory />
      </div>
    </div>
  );
}
