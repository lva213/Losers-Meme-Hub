import React, { useMemo, useState } from "react";
import { useAccount, useReadContracts, useSignMessage } from "wagmi";
import { ConnectButton } from "@rainbow-me/rainbowkit";
import { useQueryClient } from "@tanstack/react-query";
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
  Pencil,
  X,
  ImagePlus,
  Save,
  Zap,
} from "lucide-react";
import {
  useGetLocks,
  getGetLocksQueryKey,
  useUpdateLockMetadata,
} from "@workspace/api-client-react";
import { useUpload } from "@workspace/object-storage-web";
import {
  TOKEN_ADDRESS,
  LOCK_DURATIONS,
  LOCK_FEE_BPS,
  EARLY_UNLOCK_PENALTY_BPS,
  EARLY_UNLOCK_PENALTY_REWARDS_BPS,
  EARLY_UNLOCK_PENALTY_TEAM_BPS,
  erc20Abi,
  MAINNET_CHAIN_ID,
} from "@/lib/contracts";
import {
  useLockerData,
  useLockTokenInfo,
  useLockerActions,
  type UserLock,
} from "@/hooks/use-locker";
import { useTokenPrice } from "@/hooks/use-token-price";
import { useToast } from "@/hooks/use-toast";

const FEE_RATE = LOCK_FEE_BPS / 10_000; // 0.06
const MIN_LOCK_USD = 30;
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
  return n.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 2,
  });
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
  // The token info/price is only pulled once the user confirms the address they
  // typed (via the Confirm button or Enter), not live on every keystroke.
  const [confirmedAddress, setConfirmedAddress] = useState("");
  const [amount, setAmount] = useState("");
  const [durationDays, setDurationDays] = useState<number>(
    LOCK_DURATIONS[1].days,
  );

  const tokenInfo = useLockTokenInfo(confirmedAddress);
  const tokenPrice = useTokenPrice(confirmedAddress);
  const losersPrice = useTokenPrice(TOKEN_ADDRESS);
  const { global } = useLockerData();
  const actions = useLockerActions(onConfirmed);

  const normalized = tokenAddress.trim();
  const validInput = ADDR_RE.test(normalized);
  const validAddr = ADDR_RE.test(confirmedAddress);
  const isConfirmed =
    validAddr && normalized.toLowerCase() === confirmedAddress.toLowerCase();
  const isLosersToken =
    validAddr && confirmedAddress.toLowerCase() === LOSERS_LOWER;

  const confirmAddress = () => {
    if (validInput) setConfirmedAddress(normalized);
  };
  const onAddressChange = (value: string) => {
    setTokenAddress(value);
    // Editing the address invalidates a prior confirmation; require re-confirm.
    if (
      confirmedAddress &&
      value.trim().toLowerCase() !== confirmedAddress.toLowerCase()
    ) {
      setConfirmedAddress("");
    }
  };

  const tier =
    LOCK_DURATIONS.find((d) => d.days === durationDays) ?? LOCK_DURATIONS[1];

  const amountNum = Number(amount);
  const amountWei = parseAmountWei(amount, tokenInfo.decimals);

  // Fee math: 6% of locked USD value, paid in $LOSERS.
  const usdValue =
    amountWei && tokenPrice.priceUsd ? amountNum * tokenPrice.priceUsd : 0;
  const feeUsd = usdValue * FEE_RATE;
  // When locking $LOSERS itself, the fee is definitionally `amount * FEE_RATE` in
  // the SAME token — compute it directly and never round-trip through the price
  // feed. `tokenPrice` and `losersPrice` are two independent price subscriptions;
  // for a $LOSERS lock they should be equal and cancel, but any momentary
  // divergence (stale cache / mid-flight refetch during a price move) would
  // otherwise mis-price the fee — e.g. charging 3% when the two prices differ 2x.
  const feeLosers = isLosersToken
    ? amountNum > 0
      ? amountNum * FEE_RATE
      : 0
    : feeUsd > 0 && losersPrice.priceUsd
      ? feeUsd / losersPrice.priceUsd
      : 0;
  // For a $LOSERS lock the on-chain fee is exact integer math off the principal
  // wei (amount * LOCK_FEE_BPS / 10_000), so the charged amount never inherits
  // any Number()/float drift. Other tokens convert the float fee to wei.
  const feeWei =
    isLosersToken && amountWei
      ? (amountWei * BigInt(LOCK_FEE_BPS)) / 10_000n
      : numToWei(feeLosers, 18);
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
    if (isLosersToken)
      return feeWei
        ? tokenInfo.balanceWei < amountWei + feeWei
        : tokenInfo.balanceWei < amountWei;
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
    if (!validAddr)
      return validInput
        ? "Confirm the token address"
        : "Enter a valid token address";
    if (tokenInfo.isLoading || tokenPrice.isLoading || losersPrice.isLoading)
      return null;
    if (tokenPrice.unpriceable) return "unpriceable";
    if (!pricesReady) return "Fetching price…";
    if (!amountWei) return "Enter an amount";
    if (!feeWei) return "Amount too small to price";
    if (usdValue > 0 && usdValue < MIN_LOCK_USD)
      return `Minimum lock is $${MIN_LOCK_USD}`;
    if (insufficientTokenBalance)
      return `Not enough ${tokenInfo.symbol ?? "tokens"}`;
    if (insufficientLosersBalance) return "Not enough $LOSERS for the fee";
    return null;
  })();

  const canSubmit = isConnected && !actions.isBusy && blockedReason === null;

  const onPrimary = () => {
    if (!amountWei || !feeWei) return;
    const token = confirmedAddress as `0x${string}`;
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
      if (
        actions.pending === "approveToken" ||
        actions.pending === "approveLosers"
      )
        return "Approving…";
      if (actions.pending === "createLock") return "Locking…";
      return "Working…";
    }
    if (step === "approveToken")
      return `Approve ${tokenInfo.symbol ?? "token"}`;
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
          className="shrink-0 text-xs font-semibold px-3 rounded-lg border border-border hover:border-primary/40 text-muted-foreground hover:text-foreground transition-colors disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:border-border disabled:hover:text-muted-foreground"
        >
          {isConfirmed ? "Confirmed" : "Confirm"}
        </button>
      </div>
      {validAddr &&
        (tokenInfo.symbol || tokenPrice.symbol) &&
        !tokenPrice.unpriceable && (
          <div className="text-xs text-muted-foreground mb-3 flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="text-foreground font-semibold">
              {tokenInfo.symbol ?? tokenPrice.symbol}
            </span>
            {tokenPrice.priceUsd && (
              <span>
                {usd(tokenPrice.priceUsd)}{" "}
                <span className="text-muted-foreground/60">/ token</span>
              </span>
            )}
            {tokenPrice.source && (
              <span className="text-muted-foreground/60">
                via {tokenPrice.source}
              </span>
            )}
          </div>
        )}

      {/* Unpriceable disclaimer */}
      {tokenPrice.unpriceable && (
        <div className="mb-3 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2.5 text-xs text-destructive flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            We can't find a market price for this token on DexScreener or
            nad.fun, so we can't calculate the $LOSERS fee. Only tokens with a
            live market price can be locked.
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
      <div className="text-xs text-muted-foreground mb-3 flex justify-between">
        {isConnected && tokenInfo.valid ? (
          <span>
            Balance: {fmt(tokenInfo.balance)} {tokenInfo.symbol ?? ""}
            {usdValue > 0 && (
              <span className="text-muted-foreground/60">
                {" "}
                · {usd(usdValue)}
              </span>
            )}
          </span>
        ) : (
          <span />
        )}
        {usdValue > 0 && usdValue < MIN_LOCK_USD ? (
          <span className="text-destructive font-semibold">
            min ${MIN_LOCK_USD}
          </span>
        ) : (
          <span className="text-muted-foreground/50">min ${MIN_LOCK_USD}</span>
        )}
      </div>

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
            <div className="text-[10px] text-secondary font-semibold">
              {d.rewardLabel}
            </div>
          </button>
        ))}
      </div>

      {/* Fee + reward preview */}
      <div className="rounded-xl border border-border bg-background/60 p-4 mb-4 space-y-2 text-sm">
        <div className="flex justify-between">
          <span className="text-muted-foreground">Locked value</span>
          <span className="text-foreground font-semibold tabular-nums">
            {usd(usdValue)}
          </span>
        </div>
        <div className="flex justify-between">
          <span className="text-muted-foreground">
            Fee ({LOCK_FEE_BPS / 100}%)
          </span>
          <span className="text-foreground font-semibold tabular-nums">
            {feeLosers > 0 ? `${fmt(feeLosers)} $LOSERS` : "—"}
            {feeUsd > 0 && (
              <span className="text-muted-foreground/60"> ({usd(feeUsd)})</span>
            )}
          </span>
        </div>
        <div className="flex justify-between">
          <span className="text-muted-foreground flex items-center gap-1.5">
            <Gift className="w-3.5 h-3.5 text-secondary" /> Est. reward (
            {tier.rewardLabel})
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
        Prices are estimates from public market data and may move between now
        and confirmation. Rewards are paid in $LOSERS at unlock, subject to the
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
  if (left <= 0)
    return <span className="text-secondary font-semibold">Unlockable</span>;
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
  onEdit,
  onToggleEarly,
  editing,
  earlyOpen,
  hasDetails,
  busy,
}: {
  lock: UserLock;
  meta: { symbol: string; decimals: number };
  onUnlock: () => void;
  onEdit: () => void;
  onToggleEarly: () => void;
  editing: boolean;
  earlyOpen: boolean;
  hasDetails: boolean;
  busy: boolean;
}) {
  const amount = Number(formatUnits(lock.amount, meta.decimals));
  const reward = Number(formatUnits(lock.rewardEarned, 18));
  const isLegacy = lock.version === 1;
  // Early unlock is a v2-only, pre-maturity exit (matured locks just use Unlock).
  const canEarlyUnlock =
    lock.version === 2 && !lock.withdrawn && !lock.isUnlockable;
  return (
    <tr className="border-t border-border/60">
      <td className="px-4 py-3">
        <div className="flex items-center gap-2">
          <a
            href={`https://monadexplorer.com/address/${lock.token}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-semibold text-foreground hover:text-primary transition-colors"
          >
            {meta.symbol || shortAddr(lock.token)}
            <ExternalLink className="w-3 h-3 opacity-60" />
          </a>
          {isLegacy && (
            <span
              className="shrink-0 text-[9px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded border border-border text-muted-foreground"
              title="Created in the original (v1) locker. It can be unlocked at maturity; early unlock is not available."
            >
              Legacy
            </span>
          )}
        </div>
      </td>
      <td className="px-4 py-3 text-right tabular-nums text-foreground">
        {fmt(amount)}
      </td>
      <td className="px-4 py-3 text-right tabular-nums text-secondary">
        {fmt(reward)}
      </td>
      <td className="px-4 py-3 text-right">{lock.durationDays}d</td>
      <td className="px-4 py-3 text-right">
        {lock.withdrawn ? (
          <span className="inline-flex items-center gap-1 text-muted-foreground">
            <CheckCircle2 className="w-3.5 h-3.5" /> Withdrawn
          </span>
        ) : (
          <Countdown unlockTime={lock.unlockTime} />
        )}
      </td>
      <td className="px-4 py-3">
        <div className="flex items-center justify-end gap-2">
          {/* Public-directory metadata only exists for active (v2) locks. */}
          {lock.version === 2 && (
            <button
              onClick={onEdit}
              className={`inline-flex items-center gap-1 text-xs font-bold px-3 py-1.5 rounded-lg border transition-colors ${
                editing
                  ? "border-primary text-primary"
                  : "border-border text-muted-foreground hover:text-foreground hover:border-primary/40"
              }`}
              title="Add a photo, name, and description for the public directory"
            >
              <Pencil className="w-3 h-3" />{" "}
              {hasDetails ? "Edit" : "Add details"}
            </button>
          )}
          {canEarlyUnlock && (
            <button
              onClick={onToggleEarly}
              disabled={busy}
              className={`inline-flex items-center gap-1 text-xs font-bold px-3 py-1.5 rounded-lg border transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
                earlyOpen
                  ? "border-destructive text-destructive"
                  : "border-border text-muted-foreground hover:text-destructive hover:border-destructive/40"
              }`}
              title="Exit before maturity for a penalty"
            >
              <Zap className="w-3 h-3" /> Early unlock
            </button>
          )}
          {!lock.withdrawn && (
            <button
              onClick={onUnlock}
              disabled={!lock.isUnlockable || busy}
              className="text-xs font-bold px-3 py-1.5 rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              Unlock
            </button>
          )}
        </div>
      </td>
    </tr>
  );
}

// Inline destructive confirm for an early (pre-maturity) unlock. Shows exactly
// what the owner gets back vs. forfeits before they sign.
function EarlyUnlockConfirm({
  lock,
  meta,
  onConfirm,
  onCancel,
  busy,
}: {
  lock: UserLock;
  meta: { symbol: string; decimals: number };
  onConfirm: () => void;
  onCancel: () => void;
  busy: boolean;
}) {
  const sym = meta.symbol || "tokens";
  const amount = lock.amount;
  const penaltyWei = (amount * BigInt(EARLY_UNLOCK_PENALTY_BPS)) / 10_000n;
  const returnedWei = amount - penaltyWei;
  const rewardsWei =
    (penaltyWei * BigInt(EARLY_UNLOCK_PENALTY_REWARDS_BPS)) /
    BigInt(EARLY_UNLOCK_PENALTY_BPS);
  const teamWei = penaltyWei - rewardsWei;
  const reward = Number(formatUnits(lock.rewardEarned, 18));
  const toN = (w: bigint) => Number(formatUnits(w, meta.decimals));
  return (
    <div className="rounded-xl border border-destructive/40 bg-destructive/5 p-4">
      <div className="flex items-center justify-between mb-3">
        <div className="text-xs uppercase tracking-widest text-destructive flex items-center gap-2">
          <AlertTriangle className="w-3.5 h-3.5" /> Early unlock — lock #
          {lock.id}
        </div>
        <button
          onClick={onCancel}
          disabled={busy}
          className="text-muted-foreground hover:text-foreground disabled:opacity-50"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <p className="text-xs text-muted-foreground mb-4 leading-relaxed">
        This lock hasn't matured. Unlocking now costs a{" "}
        <span className="text-destructive font-semibold">
          {EARLY_UNLOCK_PENALTY_BPS / 100}% penalty
        </span>{" "}
        on your principal and{" "}
        <span className="text-foreground font-semibold">
          forfeits the accrued reward
        </span>
        . This can't be undone.
      </p>

      <div className="rounded-lg border border-border bg-background/60 p-3 space-y-2 text-sm mb-4">
        <div className="flex justify-between">
          <span className="text-muted-foreground">You receive</span>
          <span className="text-foreground font-semibold tabular-nums">
            {fmt(toN(returnedWei))} {sym}
          </span>
        </div>
        <div className="flex justify-between">
          <span className="text-muted-foreground">
            Penalty ({EARLY_UNLOCK_PENALTY_BPS / 100}%)
          </span>
          <span className="text-destructive font-semibold tabular-nums">
            −{fmt(toN(penaltyWei))} {sym}
          </span>
        </div>
        <div className="flex justify-between text-xs text-muted-foreground/70">
          <span className="pl-3">
            → Locker rewards ({EARLY_UNLOCK_PENALTY_REWARDS_BPS / 100}%)
          </span>
          <span className="tabular-nums">
            {fmt(toN(rewardsWei))} {sym}
          </span>
        </div>
        <div className="flex justify-between text-xs text-muted-foreground/70">
          <span className="pl-3">
            → Team ({EARLY_UNLOCK_PENALTY_TEAM_BPS / 100}%)
          </span>
          <span className="tabular-nums">
            {fmt(toN(teamWei))} {sym}
          </span>
        </div>
        <div className="flex justify-between border-t border-border/60 pt-2">
          <span className="text-muted-foreground">Reward forfeited</span>
          <span className="text-muted-foreground line-through tabular-nums">
            {fmt(reward)} $LOSERS
          </span>
        </div>
      </div>

      <div className="flex items-center justify-end gap-2">
        <button
          onClick={onCancel}
          disabled={busy}
          className="text-xs font-semibold px-4 py-2 rounded-lg border border-border text-muted-foreground hover:text-foreground transition-colors disabled:opacity-50"
        >
          Cancel
        </button>
        <button
          onClick={onConfirm}
          disabled={busy}
          className="inline-flex items-center gap-1.5 text-xs font-bold px-4 py-2 rounded-lg bg-destructive text-destructive-foreground hover:bg-destructive/90 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          {busy ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Zap className="w-3.5 h-3.5" />
          )}
          Confirm early unlock
        </button>
      </div>
    </div>
  );
}

type LockMetadata = {
  name: string;
  description: string;
  imageUrl: string | null;
};

function EditLockForm({
  lockId,
  initial,
  onClose,
}: {
  lockId: number;
  initial: LockMetadata;
  onClose: () => void;
}) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { signMessageAsync } = useSignMessage();
  const { uploadFile, isUploading } = useUpload();
  const updateMutation = useUpdateLockMetadata();

  const [name, setName] = useState(initial.name);
  const [description, setDescription] = useState(initial.description);
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(initial.imageUrl);
  const [submitting, setSubmitting] = useState(false);

  // The directory serves images at "/api/storage" + objectPath, so strip that
  // prefix to recover the stored objectPath when the owner keeps their photo.
  const existingImagePath = initial.imageUrl
    ? initial.imageUrl.replace(/^\/api\/storage/, "")
    : "";

  const busy = submitting || isUploading || updateMutation.isPending;

  const onFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0] ?? null;
    if (f && f.size > 5 * 1024 * 1024) {
      toast({
        title: "Image too large",
        description: "Max 5 MB.",
        variant: "destructive",
      });
      return;
    }
    setFile(f);
    if (f) setPreviewUrl(URL.createObjectURL(f));
  };

  const onSave = async () => {
    setSubmitting(true);
    try {
      let imagePath = existingImagePath;
      if (file) {
        const res = await uploadFile(file);
        if (!res) {
          toast({ title: "Image upload failed", variant: "destructive" });
          return;
        }
        imagePath = res.objectPath;
      }

      const issuedAt = Date.now();
      // MUST match the server's buildUpdateMessage exactly (raw, un-trimmed).
      const message = [
        "$LOSERS Locker — Update lock metadata",
        "",
        `Lock ID: ${lockId}`,
        `Name: ${name}`,
        `Description: ${description}`,
        `Image: ${imagePath}`,
        `Issued At: ${issuedAt}`,
      ].join("\n");

      const signature = await signMessageAsync({ message });

      await updateMutation.mutateAsync({
        lockId,
        data: { name, description, imagePath, signature, issuedAt },
      });

      await queryClient.invalidateQueries({ queryKey: getGetLocksQueryKey() });
      toast({
        title: "Lock details saved",
        description: "Your lock is updated in the public directory.",
      });
      onClose();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Please try again.";
      toast({
        title: "Couldn't save details",
        description: msg.slice(0, 160),
        variant: "destructive",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="rounded-xl border border-border bg-background/60 p-4">
      <div className="flex items-center justify-between mb-3">
        <div className="text-xs uppercase tracking-widest text-primary flex items-center gap-2">
          <Pencil className="w-3.5 h-3.5" /> Lock #{lockId} — public details
        </div>
        <button
          onClick={onClose}
          className="text-muted-foreground hover:text-foreground"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <p className="text-xs text-muted-foreground mb-4">
        These appear on the public{" "}
        <span className="text-foreground font-semibold">Directory</span> so
        holders can see what's locked. Saving requires a wallet signature (free,
        no gas).
      </p>

      <div className="grid grid-cols-1 sm:grid-cols-[120px_1fr] gap-4">
        {/* Image */}
        <div>
          <label className="block text-xs uppercase tracking-widest text-muted-foreground mb-1.5">
            Photo
          </label>
          <label className="group relative flex aspect-square w-full cursor-pointer items-center justify-center overflow-hidden rounded-lg border border-dashed border-border bg-background hover:border-primary/40 transition-colors">
            {previewUrl ? (
              <img
                src={previewUrl}
                alt="Lock preview"
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex flex-col items-center gap-1 text-muted-foreground/60">
                <ImagePlus className="w-6 h-6" />
                <span className="text-[10px] uppercase tracking-widest">
                  Upload
                </span>
              </div>
            )}
            <input
              type="file"
              accept="image/*"
              onChange={onFileChange}
              disabled={busy}
              className="absolute inset-0 cursor-pointer opacity-0"
            />
          </label>
        </div>

        {/* Name + description */}
        <div className="space-y-3">
          <div>
            <label className="block text-xs uppercase tracking-widest text-muted-foreground mb-1.5">
              Name
            </label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={80}
              placeholder="e.g. Acme Treasury Lock"
              className="w-full bg-background border border-border rounded-lg px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:border-primary/50"
            />
          </div>
          <div>
            <label className="block text-xs uppercase tracking-widest text-muted-foreground mb-1.5">
              Description
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={1000}
              rows={3}
              placeholder="Tell holders what this lock is and why it matters."
              className="w-full bg-background border border-border rounded-lg px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:border-primary/50 resize-y"
            />
            <div className="text-[10px] text-muted-foreground/60 mt-1 text-right">
              {description.length}/1000
            </div>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-end gap-2 mt-4">
        <button
          onClick={onClose}
          disabled={busy}
          className="text-xs font-semibold px-4 py-2 rounded-lg border border-border text-muted-foreground hover:text-foreground transition-colors disabled:opacity-50"
        >
          Cancel
        </button>
        <button
          onClick={onSave}
          disabled={busy}
          className="inline-flex items-center gap-1.5 text-xs font-bold px-4 py-2 rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          {busy ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Save className="w-3.5 h-3.5" />
          )}
          {isUploading
            ? "Uploading…"
            : submitting || updateMutation.isPending
              ? "Saving…"
              : "Save details"}
        </button>
      </div>
    </div>
  );
}

function YourLocks() {
  const { isConnected } = useAccount();
  const { locks, locksLoading, global } = useLockerData();
  const actions = useLockerActions(global.refetch);
  // Keys are composite (version:id) because lock ids overlap across v1 and v2.
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [earlyKey, setEarlyKey] = useState<string | null>(null);

  // Off-chain metadata (name/description/image) for the directory, keyed by
  // lock id, so owners can prefill the edit form with what's already public.
  const { data: directory } = useGetLocks({
    query: { queryKey: getGetLocksQueryKey() },
  });
  const metadataById = useMemo(() => {
    const m = new Map<number, LockMetadata>();
    for (const e of directory?.entries ?? []) {
      m.set(e.lockId, {
        name: e.name ?? "",
        description: e.description ?? "",
        imageUrl: e.imageUrl ?? null,
      });
    }
    return m;
  }, [directory]);

  // Fetch decimals + symbol for each distinct locked token.
  const uniqueTokens = useMemo(
    () =>
      Array.from(new Set(locks.map((l) => l.token.toLowerCase()))) as string[],
    [locks],
  );
  const metaReads = useReadContracts({
    allowFailure: true,
    contracts: uniqueTokens.flatMap((t) => [
      {
        address: t as `0x${string}`,
        abi: erc20Abi,
        chainId: MAINNET_CHAIN_ID,
        functionName: "symbol",
      } as const,
      {
        address: t as `0x${string}`,
        abi: erc20Abi,
        chainId: MAINNET_CHAIN_ID,
        functionName: "decimals",
      } as const,
    ]),
    query: { enabled: uniqueTokens.length > 0 },
  });

  const metaByToken = useMemo(() => {
    const m = new Map<string, { symbol: string; decimals: number }>();
    uniqueTokens.forEach((t, i) => {
      const symbol =
        (metaReads.data?.[i * 2]?.result as string | undefined) ?? "";
      const decimals =
        (metaReads.data?.[i * 2 + 1]?.result as number | undefined) ?? 18;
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
              {locks.map((lock) => {
                const rowKey = `${lock.version}:${lock.id}`;
                // Directory metadata is keyed by id within the ACTIVE (v2) locker;
                // legacy v1 locks have no public-directory entry.
                const metadata = (lock.version === 2
                  ? metadataById.get(lock.id)
                  : undefined) ?? {
                  name: "",
                  description: "",
                  imageUrl: null,
                };
                const hasDetails =
                  !!metadata.name ||
                  !!metadata.description ||
                  !!metadata.imageUrl;
                const tokenMeta = metaByToken.get(lock.token.toLowerCase()) ?? {
                  symbol: "",
                  decimals: 18,
                };
                return (
                  <React.Fragment key={rowKey}>
                    <LockRow
                      lock={lock}
                      meta={tokenMeta}
                      onUnlock={() => void actions.unlock(lock.id, lock.locker)}
                      onEdit={() => {
                        setEarlyKey(null);
                        setEditingKey(editingKey === rowKey ? null : rowKey);
                      }}
                      onToggleEarly={() => {
                        setEditingKey(null);
                        setEarlyKey(earlyKey === rowKey ? null : rowKey);
                      }}
                      editing={editingKey === rowKey}
                      earlyOpen={earlyKey === rowKey}
                      hasDetails={hasDetails}
                      busy={actions.isBusy}
                    />
                    {editingKey === rowKey && (
                      <tr className="border-t border-border/60 bg-muted/10">
                        <td colSpan={6} className="px-4 py-4">
                          <EditLockForm
                            lockId={lock.id}
                            initial={metadata}
                            onClose={() => setEditingKey(null)}
                          />
                        </td>
                      </tr>
                    )}
                    {earlyKey === rowKey && (
                      <tr className="border-t border-border/60 bg-destructive/5">
                        <td colSpan={6} className="px-4 py-4">
                          <EarlyUnlockConfirm
                            lock={lock}
                            meta={tokenMeta}
                            onConfirm={() => {
                              void actions.earlyUnlock(lock.id);
                              setEarlyKey(null);
                            }}
                            onCancel={() => setEarlyKey(null)}
                            busy={actions.isBusy}
                          />
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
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
