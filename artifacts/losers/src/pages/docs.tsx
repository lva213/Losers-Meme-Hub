import React from "react";
import { Link } from "wouter";
import {
  BookOpen, FileText, Code2, Shield, Coins, Clock, Lock, Download,
  ExternalLink, Github, ScrollText, Layers, AlertTriangle,
} from "lucide-react";
import { SiteNav } from "@/components/site-nav";
import { SiteFooter } from "@/components/site-footer";
import { Card, CardContent } from "@/components/ui/card";

const TOKEN_ADDRESS    = "0x68f80416af610aa46d92b31f71B61671548a7777";
const STAKING_ADDRESS  = "0x47b0Eaa85f13a985098260907dbe4688218d9d2B";
const TEAM_WALLET      = "0x137068Ef43370AcE59dB28acFdf1F6130Ef74396";
const EXPLORER         = "https://monadscan.com/address/";

const sections = [
  { id: "overview",   label: "Overview",          icon: BookOpen },
  { id: "token",      label: "Token",             icon: Coins },
  { id: "staking",    label: "Staking Protocol",  icon: Lock },
  { id: "fees",       label: "Fees & Cooldown",   icon: Clock },
  { id: "security",   label: "Security",          icon: Shield },
  { id: "contracts",  label: "Contracts",         icon: Code2 },
  { id: "architecture", label: "Architecture",    icon: Layers },
  { id: "risks",      label: "Risks",             icon: AlertTriangle },
  { id: "resources",  label: "Resources",         icon: ScrollText },
];

export default function Docs() {
  return (
    <div className="min-h-screen bg-background text-foreground font-mono">
      <SiteNav />

      {/* Hero */}
      <header className="pt-32 pb-12 px-4 md:px-8 border-b border-border/50 bg-muted/10">
        <div className="max-w-6xl mx-auto">
          <div className="flex items-center gap-2 text-xs uppercase tracking-widest text-primary mb-4">
            <BookOpen className="w-4 h-4" /> Docs
          </div>
          <h1 className="text-4xl md:text-6xl font-black uppercase tracking-tight text-foreground mb-4">
            $LOSERS Documentation
          </h1>
          <p className="text-muted-foreground text-base md:text-lg max-w-2xl">
            Everything you need to understand the token, the staking protocol, and the deployed contracts.
            Not financial advice. Definitely not investment advice. Probably not even good advice.
          </p>

          <div className="mt-8 flex flex-wrap gap-3">
            <a
              href="/whitepaper.pdf"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 bg-primary text-primary-foreground font-bold px-5 py-2.5 rounded-lg hover:bg-primary/90 transition-colors"
            >
              <Download className="w-4 h-4" /> Whitepaper (PDF)
            </a>
            <Link
              href="/stake"
              className="inline-flex items-center gap-2 bg-card border border-border text-foreground font-semibold px-5 py-2.5 rounded-lg hover:border-primary/40 transition-colors"
            >
              <Lock className="w-4 h-4" /> Go to staking
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 md:px-8 py-16 grid grid-cols-12 gap-10">
        {/* TOC */}
        <aside className="hidden lg:block col-span-3">
          <div className="sticky top-28">
            <div className="font-mono text-xs uppercase tracking-widest text-muted-foreground mb-3 px-2">
              Contents
            </div>
            <ul className="space-y-1">
              {sections.map(({ id, label, icon: Icon }) => (
                <li key={id}>
                  <a
                    href={`#${id}`}
                    className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground hover:bg-muted/50 rounded-md px-2 py-1.5 transition-colors"
                  >
                    <Icon className="w-3.5 h-3.5" /> {label}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </aside>

        {/* Body */}
        <article className="col-span-12 lg:col-span-9 space-y-16">
          {/* OVERVIEW */}
          <Section id="overview" title="Overview" icon={BookOpen}>
            <P>
              $LOSERS is a fixed-supply ERC-20 memecoin and on-chain staking primitive deployed to Monad mainnet.
              The premise is simple: most retail crypto participants lose money, so the protocol takes a small fee
              on every entry and exit and pays it back, in real time, to the holders who stuck around.
            </P>
            <P>
              There is no inflation, no off-chain treasury, no governance, and no roadmap that requires you to trust
              the team. The staking contract is a Synthetix-style reward distributor wrapped around two recycling
              fees, a 5-day cooldown, and a per-wallet cap. That is the entire product.
            </P>
            <Callout>
              The token contract is immutable. The staking contract is owned by a single EOA whose powers are limited
              to setting fees (≤10%), the team wallet, the cooldown period, and the per-wallet cap. It cannot mint
              tokens, drain principal, or pause user withdrawals.
            </Callout>
          </Section>

          {/* TOKEN */}
          <Section id="token" title="Token" icon={Coins}>
            <KeyValue rows={[
              ["Name",                 "$LOSERS"],
              ["Symbol",               "LOSERS"],
              ["Decimals",             "18"],
              ["Total supply",         "1,000,000,000"],
              ["Public circulating",   "734,000,000 (73.4%)"],
              ["Project bucket (LP)",  "266,000,000 (26.6%)"],
              ["Mint authority",       "Renounced"],
              ["Transfer tax",         "0%"],
              ["Chain",                "Monad mainnet"],
            ]} />

            <H3>Project bucket allocation (266M)</H3>
            <P>
              The team acquired 266,000,000 $LOSERS to seed liquidity and fund the protocol.
              That 266M is split as follows — percentages are relative to the 266M bucket, not the 1B total supply.
            </P>
            <KeyValue rows={[
              ["Staking Rewards", "101,000,000 (38.0%) — 40M now + 61M streamed later"],
              ["Burn",            "100,000,000 (37.6%) — removed from circulation"],
              ["Dev Wallet",      "50,000,000 (18.8%) — development & infrastructure"],
              ["Team Wallet",     "15,000,000 (5.6%) — long-term aligned"],
              ["Total",           "266,000,000 (100%)"],
            ]} />
            <P>
              The token is a stock OpenZeppelin ERC-20. There is no transfer fee, no rebasing, and no admin function
              that can change balances or pause transfers.
            </P>
          </Section>

          {/* STAKING */}
          <Section id="staking" title="Staking Protocol" icon={Lock}>
            <P>
              The staking contract holds two strictly segregated buckets: <b>principal</b> (active stake + cooldown)
              and the <b>reward pool</b>. Principal is never touched by reward distribution, and reward distribution
              never touches principal. The on-chain invariant is enforced at every state change:
            </P>
            <CodeBlock>{`contractBalance(stakingToken) >= sum(balances) + sum(cooldownBalances) + rewardPool`}</CodeBlock>

            <H3>Lifecycle</H3>
            <ol className="list-decimal pl-5 space-y-2 text-sm text-muted-foreground leading-relaxed">
              <li><b>Approve</b> the staking contract to move $LOSERS on your behalf.</li>
              <li><b>stake(amount)</b> — pays 2% to the reward pool, credits 98% as your active principal.</li>
              <li><b>getReward()</b> — claim accrued rewards at any time. Does not require unstaking.</li>
              <li><b>startCooldown(amount)</b> — moves principal into a 5-day cooldown. Stops earning rewards.</li>
              <li><b>withdraw()</b> — after the cooldown ends, receives the cooldown amount minus 3% (rewards) + 0.5% (team).</li>
            </ol>

            <H3>Reward streaming</H3>
            <P>
              Rewards stream linearly using the Synthetix StakingRewards pattern. When <Mono>notifyRewardAmount(amount)</Mono>{" "}
              is called, the amount is pro-rated over the remaining period and the period is extended to the
              configured duration (default: 7 days). Each user accrues a per-share index and can claim at any time.
            </P>
          </Section>

          {/* FEES */}
          <Section id="fees" title="Fees & Cooldown" icon={Clock}>
            <KeyValue rows={[
              ["Stake fee",        "2.0%  → reward pool"],
              ["Withdraw fee",     "3.0%  → reward pool"],
              ["Team fee",         "0.5%  → team wallet (on withdrawal only)"],
              ["Total exit cost",  "3.5%"],
              ["Round-trip cost",  "5.5%  (stake + withdraw, fees only)"],
              ["Cooldown",         "5 days"],
              ["Min stake",        "1 $LOSERS"],
              ["Max per wallet",   "1,000,000 $LOSERS (active + cooldown combined) — temporary anti-whale cap, raises to 5M on 2026-06-11"],
            ]} />
            <P>
              All fees are hard-capped at 10% by the contract. The owner can adjust within that ceiling but cannot
              exceed it. The team fee is the only fee that does not return to stakers — it covers infra, explorer
              fees, and basic operations.
            </P>
          </Section>

          {/* SECURITY */}
          <Section id="security" title="Security Model" icon={Shield}>
            <ul className="space-y-2 text-sm text-muted-foreground leading-relaxed">
              <li>• OpenZeppelin v5 base contracts (<Mono>Ownable</Mono>, <Mono>ReentrancyGuard</Mono>, <Mono>SafeERC20</Mono>).</li>
              <li>• Fee-on-transfer safe: <Mono>stake()</Mono> credits the actually-received amount, not the input.</li>
              <li>• The per-wallet cap (currently <b>1,000,000 $LOSERS</b>, temporary anti-whale measure through 2026-06-11; then 5,000,000) is enforced against <Mono>active + cooldown</Mono> combined — no bypass via splitting.</li>
              <li>• <Mono>recoverERC20</Mono> cannot reach the staking token's reserved balance (principal + reward pool).</li>
              <li>• All admin setters are bounded: fees ≤10%, team wallet non-zero, max stake non-zero, cooldown unbounded but only callable by owner.</li>
              <li>• Contract is verified on Sourcify.</li>
            </ul>
            <Callout>
              The contract is owned by a single externally-owned account, not a multisig. This is disclosed up front.
              A future migration to a multisig is on the table and would not require redeploying the staking contract.
            </Callout>
          </Section>

          {/* CONTRACTS */}
          <Section id="contracts" title="Contracts" icon={Code2}>
            <AddressRow label="$LOSERS token"      address={TOKEN_ADDRESS} />
            <AddressRow label="LosersStaking"      address={STAKING_ADDRESS} />
            <AddressRow label="Team wallet"        address={TEAM_WALLET} />
            <P className="mt-6">
              All addresses are on Monad mainnet. Verify them on the explorer before approving any transaction. If a
              link or screenshot disagrees with the values listed here, trust this page.
            </P>
          </Section>

          {/* ARCHITECTURE */}
          <Section id="architecture" title="Architecture" icon={Layers}>
            <P>
              The frontend is a React + Vite app talking to Monad via wagmi + viem + RainbowKit. All chain reads are
              batched through Multicall3 with retry and timeout tuning to dodge public-RPC rate limits. There is no
              backend in the user-money path — your wallet talks directly to the contract.
            </P>
            <CodeBlock>{`Browser (wagmi + viem)
   │
   ├── reads  ── Multicall3 ──► LosersStaking + $LOSERS ERC-20
   └── writes ─ wallet signer ─► LosersStaking (approve, stake, startCooldown, withdraw, getReward)`}</CodeBlock>
          </Section>

          {/* RISKS */}
          <Section id="risks" title="Risks & Disclosures" icon={AlertTriangle}>
            <ul className="space-y-2 text-sm text-muted-foreground leading-relaxed">
              <li>• $LOSERS is a memecoin. No intrinsic value, no cash flows, no obligation to anyone.</li>
              <li>• Smart contracts may contain bugs even when verified. Audit work is community-funded.</li>
              <li>• Monad is a young L1. Network instability, reorgs, or RPC outages may affect transactions.</li>
              <li>• Liquidity is shallow. Slippage on large trades will be material.</li>
              <li>• Single-EOA admin: fees, cooldown, team wallet, and per-wallet cap can be changed within their bounds.</li>
              <li>• Past performance is not indicative of future performance. Most participants in this asset class lose money.</li>
            </ul>
          </Section>

          {/* RESOURCES */}
          <Section id="resources" title="Resources" icon={ScrollText}>
            <div className="grid sm:grid-cols-2 gap-4">
              <ResourceCard
                title="Whitepaper (PDF)"
                desc="The full long-form: thesis, token, staking math, security, risks."
                href="/whitepaper.pdf"
                icon={FileText}
                download
              />
              <ResourceCard
                title="Staking app"
                desc="Stake, claim, start cooldown, and withdraw."
                href="/stake"
                icon={Lock}
                internal
              />
              <ResourceCard
                title="Explorer — Token"
                desc="$LOSERS ERC-20 on Monad mainnet."
                href={`${EXPLORER}${TOKEN_ADDRESS}`}
                icon={ExternalLink}
              />
              <ResourceCard
                title="Explorer — Staking"
                desc="LosersStaking contract on Monad mainnet."
                href={`${EXPLORER}${STAKING_ADDRESS}`}
                icon={ExternalLink}
              />
              <ResourceCard
                title="X / Twitter"
                desc="Follow @whataloser__ for updates and cope."
                href="https://x.com/whataloser__"
                icon={ExternalLink}
              />
              <ResourceCard
                title="Telegram"
                desc="Join the cult of the honest $LOSER."
                href="https://t.me/+b7t2-IGR8oxjMjFh"
                icon={ExternalLink}
              />
              <ResourceCard
                title="GitHub"
                desc="Contracts, tests, and the frontend (link coming soon)."
                href="#"
                icon={Github}
                disabled
              />
            </div>
          </Section>
        </article>
      </main>

      <SiteFooter />
    </div>
  );
}

// ───────────────────── Bits ─────────────────────

function Section({ id, title, icon: Icon, children }: { id: string; title: string; icon: React.ElementType; children: React.ReactNode; }) {
  return (
    <section id={id} className="scroll-mt-28">
      <div className="flex items-center gap-3 mb-5">
        <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary">
          <Icon className="w-5 h-5" />
        </div>
        <h2 className="text-2xl md:text-3xl font-black uppercase tracking-tight text-foreground">{title}</h2>
      </div>
      <div className="space-y-4">{children}</div>
    </section>
  );
}

function P({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <p className={`text-sm md:text-base text-muted-foreground leading-relaxed ${className}`}>{children}</p>;
}

function H3({ children }: { children: React.ReactNode }) {
  return <h3 className="text-lg font-bold text-foreground mt-6 mb-2">{children}</h3>;
}

function Mono({ children }: { children: React.ReactNode }) {
  return <code className="px-1.5 py-0.5 rounded bg-muted text-foreground text-[0.85em]">{children}</code>;
}

function CodeBlock({ children }: { children: React.ReactNode }) {
  return (
    <pre className="bg-muted/40 border border-border rounded-xl p-4 text-xs leading-relaxed text-foreground overflow-x-auto">
      <code>{children}</code>
    </pre>
  );
}

function Callout({ children }: { children: React.ReactNode }) {
  return (
    <div className="bg-primary/5 border border-primary/30 rounded-xl p-4 text-sm text-muted-foreground leading-relaxed">
      {children}
    </div>
  );
}

function KeyValue({ rows }: { rows: [string, string][] }) {
  return (
    <Card className="bg-card border-border">
      <CardContent className="p-0">
        <table className="w-full text-sm">
          <tbody>
            {rows.map(([k, v], i) => (
              <tr key={i} className={i < rows.length - 1 ? "border-b border-border/50" : ""}>
                <td className="px-5 py-3 text-muted-foreground w-1/3 font-mono">{k}</td>
                <td className="px-5 py-3 text-foreground font-mono">{v}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </CardContent>
    </Card>
  );
}

function AddressRow({ label, address }: { label: string; address: string }) {
  return (
    <div className="bg-card border border-border rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 mb-3">
      <div>
        <div className="text-xs uppercase tracking-widest text-muted-foreground mb-1">{label}</div>
        <div className="font-mono text-xs md:text-sm text-foreground break-all">{address}</div>
      </div>
      <a
        href={`${EXPLORER}${address}`}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-2 bg-muted text-foreground text-xs font-semibold px-3 py-2 rounded-md hover:bg-muted/70 transition-colors shrink-0"
      >
        <ExternalLink className="w-3.5 h-3.5" /> Explorer
      </a>
    </div>
  );
}

function ResourceCard({
  title, desc, href, icon: Icon, internal, disabled, download,
}: { title: string; desc: string; href: string; icon: React.ElementType; internal?: boolean; disabled?: boolean; download?: boolean }) {
  const inner = (
    <Card className={`bg-card border-border h-full ${disabled ? "opacity-50" : "hover:border-primary/40 transition-colors"}`}>
      <CardContent className="p-5">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
            <Icon className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="font-bold text-foreground text-sm mb-1">{title}</div>
            <div className="text-xs text-muted-foreground leading-relaxed">{desc}</div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
  if (disabled) return inner;
  if (internal) return <Link href={href}>{inner}</Link>;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" {...(download ? { download: "losers-whitepaper.pdf" } : {})}>
      {inner}
    </a>
  );
}
