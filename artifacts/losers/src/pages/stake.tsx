import React, { useState, useEffect } from "react";
import { SiteNav } from "@/components/site-nav";
import { SiteFooter } from "@/components/site-footer";
import { Card, CardContent, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { Lock, TrendingUp, Users, Wallet, ArrowRight, Zap, Flame, Info } from "lucide-react";

export default function Stake() {
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState<"stake" | "unstake">("stake");
  const [amount, setAmount] = useState("");
  const [stakedAmount, setStakedAmount] = useState(0);
  const [pendingRewards, setPendingRewards] = useState(0.0000);
  const walletBalance = 150000;

  // Fake rewards tick
  useEffect(() => {
    if (stakedAmount <= 0) return;
    const interval = setInterval(() => {
      setPendingRewards(prev => prev + (stakedAmount * 0.000001));
    }, 1000);
    return () => clearInterval(interval);
  }, [stakedAmount]);

  const handleMax = () => {
    if (activeTab === "stake") {
      setAmount(walletBalance.toString());
    } else {
      setAmount(stakedAmount.toString());
    }
  };

  const handleAction = () => {
    const val = parseFloat(amount);
    if (isNaN(val) || val <= 0) return;

    if (activeTab === "stake") {
      if (val > walletBalance) {
        toast({ title: "Insufficient balance", variant: "destructive" });
        return;
      }
      setStakedAmount(prev => prev + val);
      toast({
        title: "Faith deposited.",
        description: `Successfully staked ${val.toLocaleString()} $LOSERS.`,
      });
    } else {
      if (val > stakedAmount) {
        toast({ title: "Cannot unstake more than staked", variant: "destructive" });
        return;
      }
      setStakedAmount(prev => prev - val);
      toast({
        title: "Paper hands.",
        description: `Successfully unstaked ${val.toLocaleString()} $LOSERS.`,
      });
    }
    setAmount("");
  };

  const handleClaim = () => {
    if (pendingRewards <= 0) return;
    toast({
      title: "Cope earned.",
      description: `Claimed ${pendingRewards.toFixed(4)} $LOSERS in rewards.`,
    });
    setPendingRewards(0);
  };

  return (
    <div className="min-h-screen font-sans bg-background text-foreground flex flex-col">
      <SiteNav />

      <main className="flex-1 pt-32 pb-24 px-4 md:px-8">
        <div className="max-w-5xl mx-auto space-y-12">
          
          {/* Header Section */}
          <div className="text-center max-w-2xl mx-auto space-y-4">
            <h1 className="text-4xl md:text-5xl font-black uppercase tracking-tight">
              Stake $LOSERS, <span className="text-primary">Lose Less</span>
            </h1>
            <p className="font-mono text-muted-foreground">
              Lock up your bags to earn yield. It won't make you profitable, but it feels like you're doing something productive.
            </p>
          </div>

          {/* Stats Strip */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <Card className="bg-card/50 border-border backdrop-blur">
              <CardContent className="p-6">
                <div className="flex items-center gap-2 text-muted-foreground mb-2">
                  <Lock className="w-4 h-4" />
                  <span className="font-mono text-sm uppercase">TVL</span>
                </div>
                <div className="text-2xl font-bold">$142,069</div>
              </CardContent>
            </Card>
            <Card className="bg-card/50 border-border backdrop-blur">
              <CardContent className="p-6">
                <div className="flex items-center gap-2 text-muted-foreground mb-2">
                  <TrendingUp className="w-4 h-4" />
                  <span className="font-mono text-sm uppercase">APR</span>
                </div>
                <div className="text-2xl font-bold text-secondary">69.42%</div>
              </CardContent>
            </Card>
            <Card className="bg-card/50 border-border backdrop-blur">
              <CardContent className="p-6">
                <div className="flex items-center gap-2 text-muted-foreground mb-2">
                  <Users className="w-4 h-4" />
                  <span className="font-mono text-sm uppercase">Stakers</span>
                </div>
                <div className="text-2xl font-bold">1,337</div>
              </CardContent>
            </Card>
            <Card className="bg-card/50 border-border backdrop-blur">
              <CardContent className="p-6">
                <div className="flex items-center gap-2 text-muted-foreground mb-2">
                  <Wallet className="w-4 h-4" />
                  <span className="font-mono text-sm uppercase">Your Stake</span>
                </div>
                <div className="text-2xl font-bold text-primary">{stakedAmount.toLocaleString()}</div>
              </CardContent>
            </Card>
          </div>

          <div className="grid md:grid-cols-3 gap-8">
            {/* Stake Action Card */}
            <Card className="md:col-span-2 bg-card border-border shadow-xl">
              <CardHeader className="border-b border-border/50 pb-0">
                <div className="flex gap-6">
                  <button
                    onClick={() => setActiveTab("stake")}
                    className={`pb-4 font-bold text-lg border-b-2 transition-colors ${
                      activeTab === "stake" ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    Stake
                  </button>
                  <button
                    onClick={() => setActiveTab("unstake")}
                    className={`pb-4 font-bold text-lg border-b-2 transition-colors ${
                      activeTab === "unstake" ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    Unstake
                  </button>
                </div>
              </CardHeader>
              <CardContent className="p-6 space-y-6">
                <div className="space-y-2">
                  <div className="flex justify-between font-mono text-sm text-muted-foreground">
                    <span>Amount</span>
                    <span>Balance: {activeTab === "stake" ? walletBalance.toLocaleString() : stakedAmount.toLocaleString()} $LOSERS</span>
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

                <div className="bg-background/50 rounded-xl p-4 border border-border/50 space-y-3 font-mono text-sm">
                  <div className="flex justify-between text-muted-foreground">
                    <span>Est. Daily Rewards</span>
                    <span className="text-foreground">{amount ? (parseFloat(amount) * 0.0019).toFixed(2) : "0.00"} $LOSERS</span>
                  </div>
                  <div className="flex justify-between text-muted-foreground">
                    <span>Current APR</span>
                    <span className="text-secondary">69.42%</span>
                  </div>
                </div>

                <button
                  onClick={handleAction}
                  className="w-full h-14 bg-primary text-primary-foreground font-bold text-lg rounded-xl hover:bg-primary/90 transition-all flex items-center justify-center gap-2 shadow-[0_0_15px_rgba(139,92,246,0.2)] hover:shadow-[0_0_25px_rgba(139,92,246,0.4)]"
                >
                  {activeTab === "stake" ? "Stake $LOSERS" : "Unstake $LOSERS"}
                  <ArrowRight className="w-5 h-5" />
                </button>
              </CardContent>
            </Card>

            {/* Position Card */}
            <div className="space-y-6">
              <Card className="bg-card border-border shadow-lg">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-lg">
                    <Zap className="w-5 h-5 text-secondary" />
                    Your Position
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-6">
                  <div>
                    <div className="font-mono text-sm text-muted-foreground mb-1 uppercase">Staked Balance</div>
                    <div className="text-3xl font-bold">{stakedAmount.toLocaleString()}</div>
                  </div>
                  
                  <div className="pt-6 border-t border-border/50">
                    <div className="font-mono text-sm text-muted-foreground mb-1 uppercase">Pending Rewards</div>
                    <div className="text-3xl font-bold text-secondary font-mono">
                      {pendingRewards.toFixed(4)}
                    </div>
                  </div>

                  <button
                    onClick={handleClaim}
                    disabled={pendingRewards <= 0}
                    className="w-full h-12 bg-secondary text-secondary-foreground font-bold rounded-lg hover:bg-secondary/90 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  >
                    Claim Rewards
                  </button>
                </CardContent>
              </Card>

              {/* Info Snippet */}
              <div className="bg-muted/30 border border-border/50 rounded-xl p-5 flex gap-4 text-sm text-muted-foreground">
                <Info className="w-5 h-5 text-primary shrink-0" />
                <p className="leading-relaxed">
                  There is no real APR. You are the APR. JK — the pool emits 0.0001% per block, paid in $LOSERS.
                </p>
              </div>
            </div>
          </div>
          
          <div className="text-center font-mono text-xs text-muted-foreground/50 pt-8 border-t border-border/30">
            Staking goes live with the contract. UI shown for preview purposes.
          </div>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
