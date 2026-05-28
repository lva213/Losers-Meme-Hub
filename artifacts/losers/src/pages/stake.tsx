import React, { useState, useEffect, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useAccount } from "wagmi";
import { ConnectButton } from "@rainbow-me/rainbowkit";
import { SiteNav } from "@/components/site-nav";
import { SiteFooter } from "@/components/site-footer";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { useStakingStats } from "@/hooks/use-staking-stats";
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
} from "lucide-react";
import mascotGuy from "@/assets/mascot-guy.png";
import mascotGirl from "@/assets/mascot-girl.png";

// Contract constants — mirror LosersStaking.sol exactly.
const STAKE_FEE_BPS = 200;        // 2% on deposit, recycled to rewards
const WITHDRAW_FEE_BPS = 300;     // 3% on withdraw, recycled to rewards
const TEAM_FEE_BPS = 50;          // 0.5% on withdraw, to team wallet
const COOLDOWN_SECONDS = 5 * 24 * 60 * 60;
const REWARDS_DURATION = 7 * 24 * 60 * 60;
// Preview baselines — only shown when the staking contract isn't deployed yet.
const PREVIEW_TVL = 142_069_000;
const PREVIEW_REWARD_RATE_PER_SEC = 1.85;
const PREVIEW_APR = ((PREVIEW_REWARD_RATE_PER_SEC * 365 * 24 * 60 * 60) / PREVIEW_TVL) * 100;
const PREVIEW_STAKERS = 1337;

type Tab = "stake" | "unstake";

const fmt = (n: number, d = 2) =>
  n.toLocaleString(undefined, { maximumFractionDigits: d, minimumFractionDigits: d > 4 ? 0 : 0 });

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

export default function Stake() {
  const { toast } = useToast();
  const { isConnected: connected } = useAccount();
  const stats = useStakingStats();

  const [tab, setTab] = useState<Tab>("stake");
  const [amount, setAmount] = useState("");

  // Mock chain state — used until the real contract is deployed.
  const [walletBalance, setWalletBalance] = useState(150_000);
  const [mockStakedBalance, setMockStakedBalance] = useState(0);
  const [cooldownAmount, setCooldownAmount] = useState(0);
  const [cooldownEnd, setCooldownEnd] = useState<number | null>(null);
  const [pendingRewards, setPendingRewards] = useState(0);
  const [now, setNow] = useState(Date.now());

  // When live, reflect on-chain stake; otherwise use the local mock value.
  const stakedBalance = stats.isLive ? stats.yourStake : mockStakedBalance;
  const setStakedBalance = setMockStakedBalance;

  // Display values — real numbers when the contract is deployed, preview otherwise.
  const displayTvl = stats.isLive ? stats.tvl : PREVIEW_TVL;
  const displayApr = stats.isLive ? stats.apr : PREVIEW_APR;
  const displayStakers = stats.isLive ? stats.stakerCount : PREVIEW_STAKERS;
  const effectiveRewardRate = stats.isLive
    ? (displayTvl > 0 ? (displayTvl * displayApr) / 100 / (365 * 24 * 60 * 60) : 0)
    : PREVIEW_REWARD_RATE_PER_SEC;

  // Live tick — rewards accrue (mock side) + cooldown counts down.
  useEffect(() => {
    const id = setInterval(() => {
      setNow(Date.now());
      if (!stats.isLive && mockStakedBalance > 0) {
        const share = mockStakedBalance / (PREVIEW_TVL + mockStakedBalance);
        setPendingRewards((p) => p + share * effectiveRewardRate);
      }
    }, 1000);
    return () => clearInterval(id);
  }, [mockStakedBalance, stats.isLive, effectiveRewardRate]);

  const cooldownRemainingMs = cooldownEnd ? cooldownEnd - now : 0;
  const cooldownReady = cooldownEnd !== null && cooldownRemainingMs <= 0;

  const parsedAmount = parseFloat(amount) || 0;

  // Fee previews
  const stakePreview = useMemo(() => {
    const fee = (parsedAmount * STAKE_FEE_BPS) / 10_000;
    return { fee, net: parsedAmount - fee };
  }, [parsedAmount]);

  const withdrawPreview = useMemo(() => {
    const rewardFee = (cooldownAmount * WITHDRAW_FEE_BPS) / 10_000;
    const teamFee = (cooldownAmount * TEAM_FEE_BPS) / 10_000;
    return { rewardFee, teamFee, net: cooldownAmount - rewardFee - teamFee };
  }, [cooldownAmount]);

  // === Actions (mirror contract functions) ===

  const handleStake = () => {
    if (!connected) return;
    if (parsedAmount <= 0) return;
    if (parsedAmount > walletBalance) {
      toast({ title: "Insufficient balance", variant: "destructive" });
      return;
    }
    setWalletBalance((b) => b - parsedAmount);
    setStakedBalance((s) => s + stakePreview.net);
    setAmount("");
    toast({
      title: "Faith deposited",
      description: `Staked ${fmt(stakePreview.net)} $LOSERS. ${fmt(stakePreview.fee)} fed back to the reward pool.`,
    });
  };

  const handleStartCooldown = () => {
    if (parsedAmount <= 0) return;
    if (parsedAmount > stakedBalance) {
      toast({ title: "Cannot unstake more than you've staked", variant: "destructive" });
      return;
    }
    setStakedBalance((s) => s - parsedAmount);
    setCooldownAmount((c) => c + parsedAmount);
    setCooldownEnd(Date.now() + COOLDOWN_SECONDS * 1000);
    setAmount("");
    toast({
      title: "Cooldown started",
      description: `${fmt(parsedAmount)} $LOSERS unlocking in 5 days. Touch grass.`,
    });
  };

  const handleWithdraw = () => {
    if (!cooldownReady || cooldownAmount <= 0) return;
    setWalletBalance((b) => b + withdrawPreview.net);
    toast({
      title: "Paper hands",
      description: `Received ${fmt(withdrawPreview.net)} $LOSERS. ${fmt(withdrawPreview.rewardFee)} → rewards, ${fmt(withdrawPreview.teamFee)} → team.`,
    });
    setCooldownAmount(0);
    setCooldownEnd(null);
  };

  const handleClaim = () => {
    if (pendingRewards <= 0) return;
    setWalletBalance((b) => b + pendingRewards);
    toast({
      title: "Cope claimed",
      description: `${fmt(pendingRewards, 4)} $LOSERS sent to your wallet.`,
    });
    setPendingRewards(0);
  };

  const handleMax = () => {
    if (tab === "stake") setAmount(walletBalance.toString());
    else setAmount(stakedBalance.toString());
  };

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
              Lock your bags. Earn yield from every other loser's deposits and exits.
            </p>
          </div>

          {/* Stats strip */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4">
            {[
              {
                icon: Lock,
                label: "TVL",
                value: displayTvl >= 1_000_000 ? `${fmt(displayTvl / 1_000_000, 2)}M` : fmt(displayTvl, 0),
                sub: stats.isLive ? "$LOSERS · on-chain" : "$LOSERS · preview",
              },
              {
                icon: TrendingUp,
                label: "APR",
                value: `${displayApr.toFixed(2)}%`,
                sub: stats.isLive ? (displayApr > 0 ? "live rate" : "no active rewards") : "preview",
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
                value: fmt(stakedBalance, 0),
                sub: !connected ? "connect wallet" : stats.isLive ? "$LOSERS · live" : "$LOSERS",
                accent: "primary",
              },
            ].map((s) => (
              <Card key={s.label} className="bg-card/60 border-border backdrop-blur">
                <CardContent className="p-4 md:p-5">
                  <div className="flex items-center gap-2 text-muted-foreground mb-2">
                    <s.icon className="w-4 h-4" />
                    <span className="font-mono text-xs uppercase tracking-wider">{s.label}</span>
                  </div>
                  <div className={`text-xl md:text-2xl font-bold ${s.accent === "secondary" ? "text-secondary" : s.accent === "primary" ? "text-primary" : ""}`}>
                    {s.value}
                  </div>
                  <div className="font-mono text-xs text-muted-foreground/70 mt-0.5">{s.sub}</div>
                </CardContent>
              </Card>
            ))}
          </div>

          {/* Main grid: mascots flanking the action card */}
          <div className="grid grid-cols-12 gap-6 items-start">
            {/* Mascot guy — left */}
            <div className="hidden lg:flex col-span-2 justify-center pt-12 sticky top-32">
              <motion.div
                animate={{ y: [0, -10, 0], rotate: [-2, 2, -2] }}
                transition={{ repeat: Infinity, duration: 5, ease: "easeInOut" }}
                className="relative"
              >
                <img src={mascotGuy} alt="loser guy" className="w-full max-w-[180px] drop-shadow-[0_10px_30px_rgba(139,92,246,0.25)]" />
                <div className="absolute -top-4 -right-4 bg-primary text-primary-foreground rounded-full px-2 py-1 text-[10px] font-bold uppercase rotate-[-8deg] shadow-lg">
                  hodl
                </div>
              </motion.div>
            </div>

            {/* Action card */}
            <div className="col-span-12 lg:col-span-8 space-y-6">
              <Card className="bg-card border-border shadow-xl overflow-hidden">
                <CardHeader className="border-b border-border/50 pb-0 px-6">
                  <div className="flex gap-6">
                    <TabButton active={tab === "stake"} onClick={() => { setTab("stake"); setAmount(""); }}>
                      Stake
                    </TabButton>
                    <TabButton active={tab === "unstake"} onClick={() => { setTab("unstake"); setAmount(""); }}>
                      Unstake
                    </TabButton>
                  </div>
                </CardHeader>
                <CardContent className="p-6 space-y-5">
                  <div className="space-y-2">
                    <div className="flex justify-between font-mono text-xs text-muted-foreground uppercase tracking-wider">
                      <span>Amount</span>
                      <span>
                        Balance:{" "}
                        <span className="text-foreground">
                          {fmt(tab === "stake" ? walletBalance : stakedBalance, 0)}
                        </span>{" "}
                        $LOSERS
                      </span>
                    </div>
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
                        <FeeRow label="Stake fee (2%)" value={`${fmt(stakePreview.fee, 2)} $LOSERS`} hint="recycled to rewards" />
                        <Divider />
                        <FeeRow label="You will stake" value={`${fmt(stakePreview.net, 2)} $LOSERS`} highlight />
                        <FeeRow label="Est. daily yield" value={`${fmt((stakePreview.net * displayApr) / 100 / 365, 2)} $LOSERS`} muted />
                      </>
                    ) : (
                      <>
                        <FeeRow label="Cooldown period" value="5 days" hint="time-locked before withdraw" />
                        <FeeRow label="Withdraw fee" value="3.5% total" hint="3% → rewards · 0.5% → team" />
                        <Divider />
                        <FeeRow label="You will receive (after cooldown)" value={`${fmt(parsedAmount * 0.965, 2)} $LOSERS`} highlight />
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
                  ) : (
                    <button
                      onClick={tab === "stake" ? handleStake : handleStartCooldown}
                      disabled={parsedAmount <= 0}
                      className="w-full h-14 bg-primary text-primary-foreground font-bold text-lg rounded-xl hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-2 shadow-[0_0_15px_rgba(139,92,246,0.25)] hover:shadow-[0_0_25px_rgba(139,92,246,0.45)]"
                    >
                      {tab === "stake" ? "Stake $LOSERS" : "Start Cooldown"}
                      <ArrowRight className="w-5 h-5" />
                    </button>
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
                        <div className={`p-3 rounded-xl ${cooldownReady ? "bg-secondary/20 text-secondary" : "bg-primary/20 text-primary"}`}>
                          {cooldownReady ? <Sparkles className="w-7 h-7" /> : <Hourglass className="w-7 h-7" />}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="font-mono text-xs uppercase text-muted-foreground tracking-wider mb-1">
                            {cooldownReady ? "Cooldown complete" : "Cooldown in progress"}
                          </div>
                          <div className="text-xl md:text-2xl font-bold truncate">
                            {fmt(cooldownAmount, 2)} <span className="text-muted-foreground text-base">$LOSERS</span>
                          </div>
                          <div className="font-mono text-sm text-muted-foreground mt-1 flex items-center gap-1.5">
                            <Clock className="w-3.5 h-3.5" />
                            {cooldownReady ? "Ready to withdraw" : `Unlocks in ${fmtCountdown(cooldownRemainingMs)}`}
                          </div>
                        </div>
                        <button
                          onClick={handleWithdraw}
                          disabled={!cooldownReady}
                          className="w-full md:w-auto h-12 px-6 bg-secondary text-secondary-foreground font-bold rounded-lg hover:bg-secondary/90 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
                        >
                          {cooldownReady ? `Withdraw ${fmt(withdrawPreview.net, 0)}` : "Locked"}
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
                  transition={{ repeat: Infinity, duration: 5.5, ease: "easeInOut", delay: 0.5 }}
                  className="relative"
                >
                  <img src={mascotGirl} alt="loser girl" className="w-full max-w-[180px] drop-shadow-[0_10px_30px_rgba(139,92,246,0.25)]" />
                  <div className="absolute -top-4 -left-4 bg-secondary text-secondary-foreground rounded-full px-2 py-1 text-[10px] font-bold uppercase rotate-[8deg] shadow-lg">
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
                <PositionRow label="Wallet balance" value={fmt(walletBalance, 0)} />
                <PositionRow label="Active stake" value={fmt(stakedBalance, 2)} accent="primary" />
                <PositionRow label="In cooldown" value={fmt(cooldownAmount, 2)} muted={cooldownAmount === 0} />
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
                  disabled={pendingRewards <= 0}
                  className="w-full h-12 bg-secondary text-secondary-foreground font-bold rounded-lg hover:bg-secondary/90 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                >
                  Claim Rewards
                </button>
              </CardContent>
            </Card>
          </div>

          {/* Info strip */}
          <div className="bg-muted/30 border border-border/50 rounded-xl p-5 flex gap-4 text-sm text-muted-foreground">
            <Info className="w-5 h-5 text-primary shrink-0 mt-0.5" />
            <div className="space-y-1.5">
              <p>
                <span className="text-foreground font-semibold">2% stake fee</span> and{" "}
                <span className="text-foreground font-semibold">3% withdraw fee</span> recycle directly into the reward pool — every loser who enters or exits feeds the rest of the room.
              </p>
              <p>
                A <span className="text-foreground font-semibold">5-day cooldown</span> separates "I want out" from "I'm out". A <span className="text-foreground font-semibold">0.5% team fee</span> on withdrawals keeps the lights on.
              </p>
            </div>
          </div>

          <div className="text-center font-mono text-xs text-muted-foreground/50 pt-4">
            UI preview · contract deploys with token launch on Monad
          </div>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}

// --- Small presentational helpers ---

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
      <div className={`${muted ? "text-muted-foreground/70" : "text-muted-foreground"}`}>
        {label}
        {hint && <span className="text-muted-foreground/60 ml-2">· {hint}</span>}
      </div>
      <div
        className={`whitespace-nowrap ${
          highlight ? "text-foreground font-bold" : muted ? "text-muted-foreground/70" : "text-foreground"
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
      <div className="font-mono text-xs uppercase tracking-wider text-muted-foreground">{label}</div>
      <div
        className={`text-xl font-bold font-mono tabular-nums ${
          accent === "primary" ? "text-primary" : accent === "secondary" ? "text-secondary" : muted ? "text-muted-foreground/50" : ""
        }`}
      >
        {value}
      </div>
    </div>
  );
}
