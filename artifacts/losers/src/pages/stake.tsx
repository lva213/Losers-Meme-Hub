import React, { useState, useEffect, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useAccount } from "wagmi";
import { formatUnits, parseUnits } from "viem";
import { ConnectButton } from "@rainbow-me/rainbowkit";
import { SiteNav } from "@/components/site-nav";
import { SiteFooter } from "@/components/site-footer";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { useStakingStats } from "@/hooks/use-staking-stats";
import { useStakingActions } from "@/hooks/use-staking-actions";
import {
  TOKEN_DECIMALS,
  STREAMER_ADDRESS,
  sablierStreamUrlFor,
} from "@/lib/contracts";
import { useStreamStatus } from "@/hooks/use-stream-status";
import {
  Lock,
  TrendingUp,
  Users,
  Wallet,
  ArrowRight,
  Zap,
  Info,
  Clock,
  Hourglass,
  Gift,
  Sparkles,
  Loader2,
  Flame,
  CircleDot,
  ExternalLink,
} from "lucide-react";
import mascotGuy from "@/assets/mascot-guy.png";
import mascotGirl from "@/assets/mascot-girl.png";

// Default fee/cooldown values used only when the contract isn't deployed yet
// (preview mode). When live, every number on this page comes from the chain.
const PREVIEW_STAKE_FEE_BPS = 200;
const PREVIEW_WITHDRAW_FEE_BPS = 300;
const PREVIEW_TEAM_FEE_BPS = 50;
const PREVIEW_COOLDOWN_SECONDS = 5 * 24 * 60 * 60;
const PREVIEW_TVL = 142_069_000;
const PREVIEW_REWARD_RATE_PER_SEC = 1.85;
const PREVIEW_APR =
  ((PREVIEW_REWARD_RATE_PER_SEC * 365 * 24 * 60 * 60) / PREVIEW_TVL) * 100;
const PREVIEW_STAKERS = 1337;

// Scheduled staking launch: 12:00am Pacific on Fri May 29 2026 (07:00 UTC).
// NOTE: the on-chain per-wallet cap is the source of truth for paused/live.
// This timestamp only drives the countdown shown while paused — if the cap is
// restored before or after this moment, the banner follows the chain, not the
// clock. Update both this value and the on-chain cap together if the date moves.
const LAUNCH_AT_MS = 1780038000000; // 2026-05-29T07:00:00Z (tonight's midnight PT)
const LAUNCH_LABEL = "Tonight · 12:00am PT";

type Tab = "stake" | "unstake";

const fmt = (n: number, d = 2) =>
  n.toLocaleString(undefined, {
    maximumFractionDigits: d,
    minimumFractionDigits: d > 4 ? 0 : 0,
  });

const fmtCountdown = (ms: number) => {
  if (ms <= 0) return "Ready";
  const s = Math.floor(ms / 1000);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (d > 0) return `${d}d ${h}h ${m}m`;
  if (h > 0) return `${h}h ${m}m ${sec}s`;
  return `${m}m ${sec}s`;
};

const fmtDays = (sec: number) => {
  if (sec <= 0) return "—";
  const days = sec / 86400;
  return days >= 1
    ? `${days % 1 === 0 ? days : days.toFixed(1)} days`
    : `${Math.round(sec / 3600)}h`;
};

// HH:MM:SS (or Dd HH:MM:SS) countdown for the launch banner.
const fmtLaunchCountdown = (ms: number) => {
  if (ms <= 0) return "00:00:00";
  const s = Math.floor(ms / 1000);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const p = (n: number) => String(n).padStart(2, "0");
  return d > 0
    ? `${d}d ${p(h)}:${p(m)}:${p(sec)}`
    : `${p(h)}:${p(m)}:${p(sec)}`;
};

export default function Stake() {
  const { toast } = useToast();
  const { isConnected: connected } = useAccount();
  const stats = useStakingStats();
  const actions = useStakingActions(() => stats.refetch());

  const [tab, setTab] = useState<Tab>("stake");
  const [amount, setAmount] = useState("");
  const [now, setNow] = useState(Date.now());
  // Persisted approval preference, scoped per wallet address. Each address
  // opts in independently — we never carry the preference across accounts.
  // Resets to `false` whenever the connected address changes or disconnects.
  const { address: connectedAddress } = useAccount();
  const approvalPrefKey = connectedAddress
    ? `losers:infiniteApproval:${connectedAddress.toLowerCase()}`
    : null;
  const [infiniteApproval, setInfiniteApprovalState] = useState<boolean>(false);
  useEffect(() => {
    if (typeof window === "undefined" || !approvalPrefKey) {
      setInfiniteApprovalState(false);
      return;
    }
    setInfiniteApprovalState(
      window.localStorage.getItem(approvalPrefKey) === "1",
    );
  }, [approvalPrefKey]);
  const setInfiniteApproval = (v: boolean) => {
    setInfiniteApprovalState(v);
    if (typeof window !== "undefined" && approvalPrefKey) {
      window.localStorage.setItem(approvalPrefKey, v ? "1" : "0");
    }
  };

  // === Preview-mode mock state (only used when the contract isn't live) ===
  const [mockWalletBalance, setMockWalletBalance] = useState(150_000);
  const [mockStakedBalance, setMockStakedBalance] = useState(0);
  const [mockCooldownAmount, setMockCooldownAmount] = useState(0);
  const [mockCooldownEnd, setMockCooldownEnd] = useState<number | null>(null);
  const [mockPendingRewards, setMockPendingRewards] = useState(0);

  // === Resolve effective values from chain (live) or mocks (preview) ===
  const stakeFeeBps = stats.isLive ? stats.stakeFeeBps : PREVIEW_STAKE_FEE_BPS;
  const withdrawFeeBps = stats.isLive
    ? stats.withdrawalFeeBps
    : PREVIEW_WITHDRAW_FEE_BPS;
  const teamFeeBps = stats.isLive ? stats.teamFeeBps : PREVIEW_TEAM_FEE_BPS;
  const cooldownSec = stats.isLive
    ? stats.cooldownSeconds
    : PREVIEW_COOLDOWN_SECONDS;

  const walletBalance = stats.isLive ? stats.walletBalance : mockWalletBalance;
  const stakedBalance = stats.isLive ? stats.yourStake : mockStakedBalance;
  const cooldownAmount = stats.isLive ? stats.yourCooldown : mockCooldownAmount;
  const cooldownEndMs = stats.isLive
    ? stats.cooldownEndSec > 0
      ? stats.cooldownEndSec * 1000
      : null
    : mockCooldownEnd;
  const pendingRewards = stats.isLive ? stats.earned : mockPendingRewards;

  const displayTvl = stats.isLive ? stats.tvl : PREVIEW_TVL;
  const displayApr = stats.isLive ? stats.apr : PREVIEW_APR;
  const displayStakers = stats.isLive ? stats.stakerCount : PREVIEW_STAKERS;
  const effectiveRewardRate = stats.isLive
    ? displayTvl > 0
      ? (displayTvl * displayApr) / 100 / (365 * 24 * 60 * 60)
      : 0
    : PREVIEW_REWARD_RATE_PER_SEC;

  // Live tick — drives cooldown countdown + mock rewards accrual.
  useEffect(() => {
    const id = setInterval(() => {
      setNow(Date.now());
      if (!stats.isLive && mockStakedBalance > 0) {
        const share = mockStakedBalance / (PREVIEW_TVL + mockStakedBalance);
        setMockPendingRewards((p) => p + share * effectiveRewardRate);
      }
    }, 1000);
    return () => clearInterval(id);
  }, [mockStakedBalance, stats.isLive, effectiveRewardRate]);

  const cooldownRemainingMs = cooldownEndMs ? cooldownEndMs - now : 0;
  const cooldownReady =
    cooldownEndMs !== null && cooldownRemainingMs <= 0 && cooldownAmount > 0;

  const parsedAmount = parseFloat(amount) || 0;

  // Required allowance (wei) for the current stake input — also the canonical
  // value used for cap math so frontend checks match on-chain integer rounding.
  const parsedAmountWei = useMemo(() => {
    if (parsedAmount <= 0) return 0n;
    try {
      return parseUnits(amount, TOKEN_DECIMALS);
    } catch {
      return 0n;
    }
  }, [amount, parsedAmount]);

  // Per-wallet hard cap (active stake + cooldown combined). All math here is
  // in wei (bigint) to exactly mirror on-chain integer rounding — float math
  // can silently overshoot by a few wei and revert.
  const PREVIEW_CAP_WEI = 1_000_000n * 10n ** BigInt(TOKEN_DECIMALS);
  const maxStakePerWallet = stats.isLive ? stats.maxStakePerWallet : 1_000_000;
  const maxStakePerWalletWei = stats.isLive
    ? stats.maxStakePerWalletWei
    : PREVIEW_CAP_WEI;
  const yourStakeWei = stats.isLive ? stats.yourStakeWei : 0n;
  const yourCooldownWei = stats.isLive ? stats.yourCooldownWei : 0n;
  const walletBalanceWei = stats.isLive
    ? stats.walletBalanceWei
    : parseUnits(String(mockWalletBalance), TOKEN_DECIMALS);
  const stakeFeeBpsBn = BigInt(stakeFeeBps);
  const usedCapWei = yourStakeWei + yourCooldownWei;
  const remainingCapWei =
    maxStakePerWalletWei > usedCapWei ? maxStakePerWalletWei - usedCapWei : 0n;
  // Owner can "pause" new stakes by setting the on-chain cap below MIN_STAKE
  // (1 $LOSERS). When that happens, all stake() calls revert at the contract
  // level — surface that here so users see a clear paused banner instead of
  // confusing "exceeds cap" errors. Existing stakers can still unstake / claim.
  const MIN_STAKE_WEI = 1n * 10n ** BigInt(TOKEN_DECIMALS);
  const stakingPaused = stats.isLive && maxStakePerWalletWei < MIN_STAKE_WEI;
  // Countdown to the scheduled launch (drives the paused-banner timer only).
  const msToLaunch = LAUNCH_AT_MS - now;
  const beforeLaunch = msToLaunch > 0;
  // Net the contract would credit after stake fee, in wei. Matches Solidity:
  //   fee = (amount * feeBps) / 10000  (floor)
  //   net = amount - fee
  const projectedNetWei =
    parsedAmountWei - (parsedAmountWei * stakeFeeBpsBn) / 10_000n;
  const exceedsCap = tab === "stake" && projectedNetWei > remainingCapWei;
  // Human-readable remaining cap for display only.
  const remainingCap = Number(remainingCapWei) / 10 ** TOKEN_DECIMALS;
  const needsApproval =
    stats.isLive &&
    tab === "stake" &&
    parsedAmountWei > 0n &&
    stats.allowance < parsedAmountWei;

  // Fee previews
  const stakePreview = useMemo(() => {
    const fee = (parsedAmount * stakeFeeBps) / 10_000;
    return { fee, net: parsedAmount - fee };
  }, [parsedAmount, stakeFeeBps]);

  const withdrawPreview = useMemo(() => {
    const rewardFee = (cooldownAmount * withdrawFeeBps) / 10_000;
    const teamFee = (cooldownAmount * teamFeeBps) / 10_000;
    return { rewardFee, teamFee, net: cooldownAmount - rewardFee - teamFee };
  }, [cooldownAmount, withdrawFeeBps, teamFeeBps]);

  const unstakePreviewNet = useMemo(() => {
    const totalFeeBps = withdrawFeeBps + teamFeeBps;
    return parsedAmount * (1 - totalFeeBps / 10_000);
  }, [parsedAmount, withdrawFeeBps, teamFeeBps]);

  // === Action handlers ===

  const handlePrimary = async () => {
    if (!connected) return;
    if (parsedAmount <= 0) return;
    if (tab === "stake") {
      if (parsedAmount > walletBalance) {
        toast({
          title: "Insufficient $LOSERS balance",
          variant: "destructive",
        });
        return;
      }
      if (exceedsCap) {
        toast({
          title: "Per-wallet cap reached",
          description: `Max ${fmt(maxStakePerWallet, 0)} $LOSERS per wallet. You can stake up to ${fmt(remainingCap, 2)} more.`,
          variant: "destructive",
        });
        return;
      }
      if (stats.isLive) {
        if (needsApproval) {
          await actions.approve(amount, { infinite: infiniteApproval });
        } else {
          await actions.stake(amount);
          setAmount("");
        }
      } else {
        // Preview-mode mock
        setMockWalletBalance((b) => b - parsedAmount);
        setMockStakedBalance((s) => s + stakePreview.net);
        setAmount("");
        toast({
          title: "Faith deposited",
          description: `Staked ${fmt(stakePreview.net)} $LOSERS (preview).`,
        });
      }
    } else {
      if (parsedAmount > stakedBalance) {
        toast({
          title: "Cannot unstake more than you've staked",
          variant: "destructive",
        });
        return;
      }
      if (stats.isLive) {
        await actions.startCooldown(amount);
        setAmount("");
      } else {
        setMockStakedBalance((s) => s - parsedAmount);
        setMockCooldownAmount((c) => c + parsedAmount);
        setMockCooldownEnd(Date.now() + PREVIEW_COOLDOWN_SECONDS * 1000);
        setAmount("");
        toast({
          title: "Cooldown started",
          description: `${fmt(parsedAmount)} $LOSERS unlocking in 5 days (preview).`,
        });
      }
    }
  };

  const handleWithdraw = async () => {
    if (!cooldownReady) return;
    if (stats.isLive) {
      await actions.withdraw();
    } else {
      setMockWalletBalance((b) => b + withdrawPreview.net);
      setMockCooldownAmount(0);
      setMockCooldownEnd(null);
      toast({
        title: "Paper hands (preview)",
        description: `Received ${fmt(withdrawPreview.net)} $LOSERS.`,
      });
    }
  };

  const handleClaim = async () => {
    if (pendingRewards <= 0) return;
    if (stats.isLive) {
      await actions.claim();
    } else {
      setMockWalletBalance((b) => b + pendingRewards);
      setMockPendingRewards(0);
      toast({
        title: "Cope claimed (preview)",
        description: `${fmt(pendingRewards, 4)} $LOSERS.`,
      });
    }
  };

  const handleMax = () => {
    if (tab === "stake") {
      // Integer/wei math only — matches on-chain rounding so MAX lands exactly
      // at the cap without risking a revert from off-by-one wei drift.
      if (remainingCapWei === 0n) {
        setAmount("0");
        return;
      }
      const denom = 10_000n - stakeFeeBpsBn;
      let safeGrossWei =
        denom > 0n ? (remainingCapWei * 10_000n) / denom : remainingCapWei;
      // Ceil-style adjust: ensure floor(gross * fee / 10000) leaves net <= cap.
      while (
        safeGrossWei > 0n &&
        safeGrossWei - (safeGrossWei * stakeFeeBpsBn) / 10_000n >
          remainingCapWei
      ) {
        safeGrossWei -= 1n;
      }
      const grossWei =
        safeGrossWei < walletBalanceWei ? safeGrossWei : walletBalanceWei;
      setAmount(grossWei > 0n ? formatUnits(grossWei, TOKEN_DECIMALS) : "0");
    } else {
      setAmount(String(stakedBalance));
    }
  };

  // === Primary button label / disabled state ===
  // While ANY action is in flight, disable all action buttons; relabel only
  // the one whose `pending` kind matches so users see what's happening.
  const isStakeAction =
    actions.pending === "approve" ||
    actions.pending === "stake" ||
    actions.pending === "startCooldown";
  const primaryActiveBusy = stats.isLive && isStakeAction;
  const primaryDisabled =
    parsedAmount <= 0 ||
    (tab === "stake" && exceedsCap) ||
    (tab === "stake" && stakingPaused) ||
    (stats.isLive && actions.isBusy);

  let primaryLabel: string;
  if (tab === "stake") {
    if (stakingPaused) {
      primaryLabel = "Staking paused";
    } else if (needsApproval) {
      const verb = primaryActiveBusy ? "Approving…" : "Approve $LOSERS";
      primaryLabel =
        infiniteApproval && !primaryActiveBusy
          ? "Approve $LOSERS (once)"
          : verb;
    } else primaryLabel = primaryActiveBusy ? "Staking…" : "Stake $LOSERS";
  } else {
    primaryLabel = primaryActiveBusy ? "Starting cooldown…" : "Start Cooldown";
  }

  const claimActiveBusy = stats.isLive && actions.pending === "getReward";
  const withdrawActiveBusy = stats.isLive && actions.pending === "withdraw";
  const sideActionsDisabled = stats.isLive && actions.isBusy;

  // === UI ===

  return (
    <div className="min-h-screen font-sans bg-background text-foreground flex flex-col relative overflow-hidden">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(139,92,246,0.12),transparent_60%)] pointer-events-none" />
      <SiteNav />

      <main className="flex-1 pt-28 pb-20 px-4 md:px-8 relative z-10">
        <div className="max-w-6xl mx-auto space-y-10">
          {/* Header */}
          <div className="text-center max-w-2xl mx-auto space-y-3">
            <h1 className="text-4xl md:text-6xl font-black uppercase tracking-tight leading-[1.05]">
              Stake $LOSERS,{" "}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-primary to-primary/60">
                Lose Less
              </span>
            </h1>
            <p className="font-mono text-muted-foreground text-sm md:text-base">
              Lock your bags. Earn yield from every other loser's deposits and
              exits.
            </p>
          </div>

          {/* Stats strip */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4">
            {[
              {
                icon: Lock,
                label: "TVL",
                value:
                  displayTvl >= 1_000_000
                    ? `${fmt(displayTvl / 1_000_000, 2)}M`
                    : fmt(displayTvl, 0),
                sub: stats.isLive ? "$LOSERS · on-chain" : "$LOSERS · preview",
              },
              {
                icon: TrendingUp,
                label: "APR",
                value: `${displayApr.toFixed(2)}%`,
                sub: stats.isLive
                  ? displayApr > 0
                    ? "live rate"
                    : "no active rewards"
                  : "preview",
                accent: "secondary",
              },
              {
                icon: Users,
                label: "Stakers",
                value: displayStakers.toLocaleString(),
                sub: stats.isLive ? "on-chain count" : "and counting",
              },
              {
                icon: Wallet,
                label: "Your stake",
                // Total committed = active stake + funds in cooldown. The
                // contract tracks them separately but from a user's POV their
                // bag in the protocol is the sum of both.
                value: fmt(
                  stakedBalance + cooldownAmount,
                  stakedBalance + cooldownAmount < 1 &&
                    stakedBalance + cooldownAmount > 0
                    ? 4
                    : 0,
                ),
                sub: !connected
                  ? "connect wallet"
                  : cooldownAmount > 0
                    ? `${fmt(stakedBalance, 2)} active · ${fmt(cooldownAmount, 2)} cooling`
                    : stats.isLive
                      ? "$LOSERS · live"
                      : "$LOSERS",
                accent: "primary",
              },
            ].map((s) => (
              <Card
                key={s.label}
                className="bg-card/60 border-border backdrop-blur"
              >
                <CardContent className="p-4 md:p-5">
                  <div className="flex items-center gap-2 text-muted-foreground mb-2">
                    <s.icon className="w-4 h-4" />
                    <span className="font-mono text-xs uppercase tracking-wider">
                      {s.label}
                    </span>
                  </div>
                  <div
                    className={`text-xl md:text-2xl font-bold ${s.accent === "secondary" ? "text-secondary" : s.accent === "primary" ? "text-primary" : ""}`}
                  >
                    {s.value}
                  </div>
                  <div className="font-mono text-xs text-muted-foreground/70 mt-0.5">
                    {s.sub}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>

          {/* Reward pool strip — separate from TVL so the two buckets aren't conflated */}
          {stats.isLive && <RewardPoolStrip stats={stats} />}

          {/* Main grid: mascots flanking the action card */}
          <div className="grid grid-cols-12 gap-6 items-start">
            {/* Mascot guy — left */}
            <div className="hidden lg:flex col-span-2 justify-center pt-12 sticky top-32">
              <motion.div
                animate={{ y: [0, -10, 0], rotate: [-2, 2, -2] }}
                transition={{
                  repeat: Infinity,
                  duration: 5,
                  ease: "easeInOut",
                }}
                className="relative"
              >
                <img
                  src={mascotGuy}
                  alt="loser guy"
                  className="w-full max-w-[180px] drop-shadow-[0_10px_30px_rgba(139,92,246,0.25)]"
                />
                <div className="absolute -top-1 -right-1 bg-primary text-primary-foreground rounded-full px-2 py-1 text-[10px] font-bold uppercase rotate-[-8deg] shadow-lg">
                  hodl
                </div>
              </motion.div>
            </div>

            {/* Action card */}
            <div className="col-span-12 lg:col-span-8 space-y-6">
              {stakingPaused && (
                <div className="rounded-2xl border-2 border-secondary/60 bg-secondary/10 p-5 flex items-start gap-4">
                  <Flame className="w-6 h-6 text-secondary flex-shrink-0 mt-0.5" />
                  <div className="space-y-2 w-full">
                    <div className="font-black uppercase tracking-wide text-secondary text-sm">
                      {beforeLaunch
                        ? "Staking goes live soon"
                        : "Launching — finalizing on-chain"}
                    </div>
                    {beforeLaunch && (
                      <div className="flex items-baseline gap-3 flex-wrap">
                        <span className="font-mono text-3xl md:text-4xl font-black tabular-nums text-foreground">
                          {fmtLaunchCountdown(msToLaunch)}
                        </span>
                        <span className="font-mono text-xs uppercase tracking-widest text-muted-foreground">
                          until {LAUNCH_LABEL}
                        </span>
                      </div>
                    )}
                    <p className="font-mono text-sm text-foreground/90 leading-relaxed">
                      {beforeLaunch ? (
                        <>
                          New stakes open at <b>{LAUNCH_LABEL}</b>, right after
                          the 104M $LOSERS burn.
                        </>
                      ) : (
                        <>
                          The burn is done and staking is opening now — give it
                          a moment to confirm on-chain.
                        </>
                      )}{" "}
                      Existing stakers are unaffected — you can still{" "}
                      <b>unstake</b>, <b>claim rewards</b>, and <b>withdraw</b>{" "}
                      normally.
                    </p>
                    <p className="font-mono text-[11px] text-muted-foreground/80 uppercase tracking-wider">
                      Rewards keep streaming to current stakers while staking is
                      paused.
                    </p>
                  </div>
                </div>
              )}
              <Card className="bg-card border-border shadow-xl overflow-hidden">
                <CardHeader className="border-b border-border/50 pb-0 px-6">
                  <div className="flex gap-6">
                    <TabButton
                      active={tab === "stake"}
                      onClick={() => {
                        setTab("stake");
                        setAmount("");
                      }}
                    >
                      Stake
                    </TabButton>
                    <TabButton
                      active={tab === "unstake"}
                      onClick={() => {
                        setTab("unstake");
                        setAmount("");
                      }}
                    >
                      Unstake
                    </TabButton>
                  </div>
                </CardHeader>
                <CardContent className="p-6 space-y-5">
                  <div className="space-y-2">
                    <div className="flex justify-between font-mono text-xs text-muted-foreground uppercase tracking-wider">
                      <span>Amount</span>
                      <span>
                        {tab === "stake" ? "Wallet:" : "Available to unstake:"}{" "}
                        <span className="text-foreground">
                          {fmt(
                            tab === "stake" ? walletBalance : stakedBalance,
                            2,
                          )}
                        </span>{" "}
                        $LOSERS
                      </span>
                    </div>
                    {tab === "unstake" && cooldownAmount > 0 && (
                      <div className="flex justify-end font-mono text-[10px] text-muted-foreground/80 uppercase tracking-wider">
                        <span>
                          +{" "}
                          <span className="text-foreground">
                            {fmt(cooldownAmount, 2)}
                          </span>{" "}
                          already cooling down
                        </span>
                      </div>
                    )}
                    {tab === "stake" && (
                      <div className="flex justify-between font-mono text-[10px] text-muted-foreground/80 uppercase tracking-wider">
                        <span>Max per wallet: {fmt(maxStakePerWallet, 0)}</span>
                        <span className={exceedsCap ? "text-destructive" : ""}>
                          Remaining cap:{" "}
                          <span
                            className={
                              exceedsCap
                                ? "text-destructive font-bold"
                                : "text-foreground"
                            }
                          >
                            {fmt(remainingCap, 2)}
                          </span>{" "}
                          $LOSERS
                        </span>
                      </div>
                    )}
                    <div className="relative">
                      <Input
                        type="number"
                        placeholder="0.00"
                        value={amount}
                        onChange={(e) => setAmount(e.target.value)}
                        className="h-16 bg-background/50 border-border text-2xl pl-4 pr-24 font-mono focus-visible:ring-primary/50"
                      />
                      <button
                        onClick={handleMax}
                        className="absolute right-3 top-1/2 -translate-y-1/2 bg-muted text-foreground font-bold px-3 py-1.5 rounded text-xs hover:bg-muted/80 transition-colors uppercase tracking-wider"
                      >
                        Max
                      </button>
                    </div>
                  </div>

                  {/* Fee preview */}
                  <div className="bg-background/50 rounded-xl p-4 border border-border/50 space-y-2.5 font-mono text-sm">
                    {tab === "stake" ? (
                      <>
                        <FeeRow
                          label={`Stake fee (${(stakeFeeBps / 100).toFixed(stakeFeeBps % 100 === 0 ? 0 : 2)}%)`}
                          value={`${fmt(stakePreview.fee, 2)} $LOSERS`}
                          hint="recycled to rewards"
                        />
                        <Divider />
                        <FeeRow
                          label="You will stake"
                          value={`${fmt(stakePreview.net, 2)} $LOSERS`}
                          highlight
                        />
                        <FeeRow
                          label="Est. daily yield"
                          value={`${fmt((stakePreview.net * displayApr) / 100 / 365, 2)} $LOSERS`}
                          muted
                        />
                      </>
                    ) : (
                      <>
                        <FeeRow
                          label="Cooldown period"
                          value={fmtDays(cooldownSec)}
                          hint="time-locked before withdraw"
                        />
                        <FeeRow
                          label="Withdraw fee"
                          value={`${((withdrawFeeBps + teamFeeBps) / 100).toFixed(2)}% total`}
                          hint={`${(withdrawFeeBps / 100).toFixed(2)}% → rewards · ${(teamFeeBps / 100).toFixed(2)}% → team`}
                        />
                        <Divider />
                        <FeeRow
                          label="You will receive (after cooldown)"
                          value={`${fmt(unstakePreviewNet, 2)} $LOSERS`}
                          highlight
                        />
                      </>
                    )}
                  </div>

                  {!connected ? (
                    <ConnectButton.Custom>
                      {({ openConnectModal }) => (
                        <button
                          onClick={openConnectModal}
                          className="w-full h-14 bg-primary text-primary-foreground font-bold text-lg rounded-xl hover:bg-primary/90 transition-all flex items-center justify-center gap-2 shadow-[0_0_15px_rgba(139,92,246,0.25)] hover:shadow-[0_0_25px_rgba(139,92,246,0.45)]"
                        >
                          Connect Wallet
                          <ArrowRight className="w-5 h-5" />
                        </button>
                      )}
                    </ConnectButton.Custom>
                  ) : stats.isLive && !actions.onCorrectChain ? (
                    <button
                      onClick={() => actions.switchToMonad()}
                      className="w-full h-14 bg-primary text-primary-foreground font-bold text-lg rounded-xl hover:bg-primary/90 transition-all flex items-center justify-center gap-2 shadow-[0_0_15px_rgba(139,92,246,0.25)] hover:shadow-[0_0_25px_rgba(139,92,246,0.45)]"
                    >
                      Switch to Monad mainnet
                      <ArrowRight className="w-5 h-5" />
                    </button>
                  ) : (
                    <>
                      {tab === "stake" && needsApproval && (
                        <label className="flex items-start gap-2.5 mb-3 px-1 cursor-pointer group select-none">
                          <input
                            type="checkbox"
                            checked={infiniteApproval}
                            onChange={(e) =>
                              setInfiniteApproval(e.target.checked)
                            }
                            className="mt-0.5 w-4 h-4 rounded border-border bg-background accent-primary cursor-pointer shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="font-mono text-xs text-foreground/90 group-hover:text-foreground transition-colors">
                              Approve once · skip future approvals
                            </div>
                            <div className="font-mono text-[10px] text-muted-foreground/80 leading-snug mt-0.5">
                              {infiniteApproval
                                ? "Signs unlimited allowance now — later stakes are one tx unless you revoke."
                                : "Default: approve only this exact amount. Future stakes will need a new approval."}
                            </div>
                          </div>
                        </label>
                      )}
                      <button
                        onClick={handlePrimary}
                        disabled={primaryDisabled}
                        className="w-full h-14 bg-primary text-primary-foreground font-bold text-lg rounded-xl hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-2 shadow-[0_0_15px_rgba(139,92,246,0.25)] hover:shadow-[0_0_25px_rgba(139,92,246,0.45)]"
                      >
                        {primaryActiveBusy ? (
                          <Loader2 className="w-5 h-5 animate-spin" />
                        ) : null}
                        {primaryLabel}
                        {!primaryActiveBusy && (
                          <ArrowRight className="w-5 h-5" />
                        )}
                      </button>
                    </>
                  )}
                </CardContent>
              </Card>

              {/* Cooldown panel — only when there's something in cooldown */}
              <AnimatePresence>
                {cooldownAmount > 0 && (
                  <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                  >
                    <Card className="bg-card border-2 border-primary/40 shadow-[0_0_25px_rgba(139,92,246,0.15)]">
                      <CardContent className="p-6 flex flex-col md:flex-row items-start md:items-center gap-5">
                        <div
                          className={`p-3 rounded-xl ${cooldownReady ? "bg-secondary/20 text-secondary" : "bg-primary/20 text-primary"}`}
                        >
                          {cooldownReady ? (
                            <Sparkles className="w-7 h-7" />
                          ) : (
                            <Hourglass className="w-7 h-7" />
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="font-mono text-xs uppercase text-muted-foreground tracking-wider mb-1">
                            {cooldownReady
                              ? "Cooldown complete"
                              : "Cooldown in progress"}
                          </div>
                          <div className="text-xl md:text-2xl font-bold truncate">
                            {fmt(cooldownAmount, 2)}{" "}
                            <span className="text-muted-foreground text-base">
                              $LOSERS
                            </span>
                          </div>
                          <div className="font-mono text-sm text-muted-foreground mt-1 flex items-center gap-1.5">
                            <Clock className="w-3.5 h-3.5" />
                            {cooldownReady
                              ? "Ready to withdraw"
                              : `Unlocks in ${fmtCountdown(cooldownRemainingMs)}`}
                          </div>
                        </div>
                        <button
                          onClick={handleWithdraw}
                          disabled={!cooldownReady || sideActionsDisabled}
                          className="w-full md:w-auto h-12 px-6 bg-secondary text-secondary-foreground font-bold rounded-lg hover:bg-secondary/90 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap flex items-center justify-center gap-2"
                        >
                          {withdrawActiveBusy && (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          )}
                          {withdrawActiveBusy
                            ? "Withdrawing…"
                            : cooldownReady
                              ? `Withdraw ${fmt(withdrawPreview.net, 0)}`
                              : "Locked"}
                        </button>
                      </CardContent>
                    </Card>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Mascot girl — right side, with position panel */}
            <div className="col-span-12 lg:col-span-2 space-y-6">
              <div className="hidden lg:flex justify-center pt-12">
                <motion.div
                  animate={{ y: [0, -10, 0], rotate: [2, -2, 2] }}
                  transition={{
                    repeat: Infinity,
                    duration: 5.5,
                    ease: "easeInOut",
                    delay: 0.5,
                  }}
                  className="relative"
                >
                  <img
                    src={mascotGirl}
                    alt="loser girl"
                    className="w-full max-w-[180px] drop-shadow-[0_10px_30px_rgba(139,92,246,0.25)]"
                  />
                  <div className="absolute -top-1 -left-1 bg-secondary text-secondary-foreground rounded-full px-2 py-1 text-[10px] font-bold uppercase rotate-[8deg] shadow-lg">
                    cope
                  </div>
                </motion.div>
              </div>
            </div>
          </div>

          {/* Position + Rewards row — full width below */}
          <div className="grid md:grid-cols-2 gap-6">
            {/* Position */}
            <Card className="bg-card border-border shadow-lg">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base font-bold uppercase tracking-wide">
                  <Zap className="w-5 h-5 text-secondary" />
                  Your Position
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-5">
                <PositionRow
                  label="Wallet balance"
                  value={fmt(walletBalance, 2)}
                />
                <PositionRow
                  label="Active stake"
                  value={fmt(stakedBalance, 2)}
                  accent="primary"
                />
                <PositionRow
                  label="In cooldown"
                  value={fmt(cooldownAmount, 2)}
                  muted={cooldownAmount === 0}
                />
              </CardContent>
            </Card>

            {/* Rewards */}
            <Card className="bg-card border-border shadow-lg relative overflow-hidden">
              <div className="absolute -top-10 -right-10 w-40 h-40 bg-secondary/10 rounded-full blur-3xl pointer-events-none" />
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base font-bold uppercase tracking-wide">
                  <Gift className="w-5 h-5 text-secondary" />
                  Pending Rewards
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-5 relative">
                <div>
                  <motion.div
                    key={Math.floor(pendingRewards * 10)}
                    initial={{ scale: 1 }}
                    animate={{ scale: stakedBalance > 0 ? [1, 1.01, 1] : 1 }}
                    transition={{ duration: 0.4 }}
                    className="text-3xl md:text-4xl font-bold font-mono text-secondary tabular-nums"
                  >
                    {fmt(pendingRewards, 4)}
                  </motion.div>
                  <div className="font-mono text-xs text-muted-foreground mt-1">
                    $LOSERS {stakedBalance > 0 && "· accruing live"}
                  </div>
                </div>
                <button
                  onClick={handleClaim}
                  disabled={pendingRewards <= 0 || sideActionsDisabled}
                  className="w-full h-12 bg-secondary text-secondary-foreground font-bold rounded-lg hover:bg-secondary/90 disabled:opacity-40 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2"
                >
                  {claimActiveBusy && (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  )}
                  {claimActiveBusy ? "Claiming…" : "Claim Rewards"}
                </button>
              </CardContent>
            </Card>
          </div>

          {/* Info strip */}
          <div className="bg-muted/30 border border-border/50 rounded-xl p-5 flex gap-4 text-sm text-muted-foreground">
            <Info className="w-5 h-5 text-primary shrink-0 mt-0.5" />
            <div className="space-y-1.5">
              <p>
                <span className="text-foreground font-semibold">
                  {(stakeFeeBps / 100).toFixed(2)}% stake fee
                </span>{" "}
                and{" "}
                <span className="text-foreground font-semibold">
                  {(withdrawFeeBps / 100).toFixed(2)}% withdraw fee
                </span>{" "}
                recycle directly into the reward pool — every loser who enters
                or exits feeds the rest of the room.
              </p>
              <p>
                A{" "}
                <span className="text-foreground font-semibold">
                  {fmtDays(cooldownSec)} cooldown
                </span>{" "}
                separates "I want out" from "I'm out". A{" "}
                <span className="text-foreground font-semibold">
                  {(teamFeeBps / 100).toFixed(2)}% team fee
                </span>{" "}
                on withdrawals keeps the lights on.
              </p>
            </div>
          </div>

          <div className="text-center font-mono text-xs text-muted-foreground/50 pt-4">
            {stats.isLive
              ? "Live on Monad mainnet · all reads & writes on-chain"
              : "UI preview · contract deploys with token launch on Monad"}
          </div>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}

// --- Small presentational helpers ---

function RewardPoolStrip({
  stats,
}: {
  stats: ReturnType<typeof useStakingStats>;
}) {
  // Re-render every second so the countdown ticks.
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));
  useEffect(() => {
    const id = window.setInterval(
      () => setNow(Math.floor(Date.now() / 1000)),
      1000,
    );
    return () => window.clearInterval(id);
  }, []);

  const perDay = stats.rewardRatePerSec * 86400;
  const secondsLeft = Math.max(0, stats.periodFinishSec - now);
  const daysLeft = Math.floor(secondsLeft / 86400);
  const hoursLeft = Math.floor((secondsLeft % 86400) / 3600);
  const minsLeft = Math.floor((secondsLeft % 3600) / 60);
  const countdown = stats.rewardsActive
    ? daysLeft > 0
      ? `${daysLeft}d ${hoursLeft}h ${minsLeft}m`
      : `${hoursLeft}h ${minsLeft}m`
    : "no active period";

  return (
    <Card className="bg-card/60 border-border backdrop-blur">
      <CardContent className="p-4 md:p-5">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 md:gap-6 items-center">
          <div className="md:col-span-1 flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center text-primary shrink-0">
              <Flame className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
                Reward pool
              </div>
              <div className="font-bold text-foreground text-sm">
                Funding the APR
              </div>
            </div>
          </div>

          <PoolStat
            label="Pool balance"
            value={`${fmt(stats.rewardPoolBalance, stats.rewardPoolBalance < 1 ? 4 : 0)} $LOSERS`}
          />
          <PoolStat
            label="Payout rate"
            value={
              stats.rewardsActive
                ? `${fmt(perDay, perDay < 1 ? 4 : 2)} /day`
                : "0 /day"
            }
          />
          <PoolStat
            label={stats.rewardsActive ? "Period ends in" : "Period status"}
            value={countdown}
            accent={stats.rewardsActive ? "active" : "muted"}
          />
        </div>

        {STREAMER_ADDRESS && <SablierStreamRow />}
      </CardContent>
    </Card>
  );
}

// Live "auto-funded via Sablier" surfacing. Reads the configured stream's
// status/rate on-chain and renders it; degrades gracefully (static copy only)
// when the stream id isn't set yet or the reads haven't resolved.
function SablierStreamRow() {
  const stream = useStreamStatus();
  const streamUrl = sablierStreamUrlFor(stream.streamId);

  const perDay = stream.ratePerSec * 86400;
  const statusLabel = !stream.hasStream
    ? "Stream not set yet"
    : stream.paused
      ? "Stream paused by sender"
      : stream.ratePerSec > 0
        ? `Refill rate ${fmt(perDay, perDay < 1 ? 4 : 2)} /day`
        : "Stream active";

  return (
    <div className="mt-4 pt-4 border-t border-border/60 flex flex-col sm:flex-row sm:items-start gap-3">
      <div className="flex items-start gap-2 min-w-0 flex-1">
        <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-widest text-secondary shrink-0 mt-0.5">
          <CircleDot
            className={`w-2.5 h-2.5 ${stream.paused ? "" : "animate-pulse"}`}
          />
          Auto-funded
        </span>
        <div className="min-w-0">
          <p className="text-xs text-muted-foreground">
            Rewards are topped up trustlessly from a public{" "}
            <span className="text-foreground font-semibold">Sablier</span>{" "}
            stream — anyone can trigger it, no team wallet required. 2-year
            schedule:{" "}
            <span className="text-foreground tabular-nums">
              30M → 20M staking · 30M → 20M locker
            </span>
            .
          </p>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px]">
            <span
              className={stream.paused ? "text-destructive" : "text-foreground"}
            >
              {statusLabel}
            </span>
            {stream.hasStream && (
              <span className="text-muted-foreground">
                Queued:{" "}
                <span className="text-foreground tabular-nums">
                  {fmt(stream.withdrawable, stream.withdrawable < 1 ? 4 : 0)}{" "}
                  $LOSERS
                </span>
              </span>
            )}
            {stream.streamId && (
              <span className="text-muted-foreground">
                Stream #{stream.streamId}
              </span>
            )}
          </div>
        </div>
      </div>
      {streamUrl && (
        <a
          href={streamUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="shrink-0 inline-flex items-center gap-1 font-mono text-[11px] uppercase tracking-widest text-primary hover:underline"
        >
          View stream
          <ExternalLink className="w-3 h-3" />
        </a>
      )}
    </div>
  );
}

function PoolStat({
  label,
  value,
  accent,
}: {
  label: string;
  value: string;
  accent?: "active" | "muted";
}) {
  return (
    <div>
      <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-widest text-muted-foreground mb-1">
        {accent === "active" && (
          <CircleDot className="w-2.5 h-2.5 text-secondary animate-pulse" />
        )}
        {label}
      </div>
      <div
        className={`font-mono font-bold text-base md:text-lg tabular-nums ${accent === "muted" ? "text-muted-foreground" : "text-foreground"}`}
      >
        {value}
      </div>
    </div>
  );
}

function TabButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={`pb-4 font-bold text-lg border-b-2 transition-colors ${
        active
          ? "border-primary text-foreground"
          : "border-transparent text-muted-foreground hover:text-foreground"
      }`}
    >
      {children}
    </button>
  );
}

function FeeRow({
  label,
  value,
  hint,
  highlight,
  muted,
}: {
  label: string;
  value: string;
  hint?: string;
  highlight?: boolean;
  muted?: boolean;
}) {
  return (
    <div className="flex justify-between items-baseline gap-3">
      <div
        className={`${muted ? "text-muted-foreground/70" : "text-muted-foreground"}`}
      >
        {label}
        {hint && (
          <span className="text-muted-foreground/60 ml-2">· {hint}</span>
        )}
      </div>
      <div
        className={`whitespace-nowrap ${
          highlight
            ? "text-foreground font-bold"
            : muted
              ? "text-muted-foreground/70"
              : "text-foreground"
        }`}
      >
        {value}
      </div>
    </div>
  );
}

function Divider() {
  return <div className="h-px bg-border/50 my-1" />;
}

function PositionRow({
  label,
  value,
  accent,
  muted,
}: {
  label: string;
  value: string;
  accent?: "primary" | "secondary";
  muted?: boolean;
}) {
  return (
    <div className="flex justify-between items-baseline pb-3 border-b border-border/30 last:border-0 last:pb-0">
      <div className="font-mono text-xs uppercase tracking-wider text-muted-foreground">
        {label}
      </div>
      <div
        className={`text-xl font-bold font-mono tabular-nums ${
          accent === "primary"
            ? "text-primary"
            : accent === "secondary"
              ? "text-secondary"
              : muted
                ? "text-muted-foreground/50"
                : ""
        }`}
      >
        {value}
      </div>
    </div>
  );
}
