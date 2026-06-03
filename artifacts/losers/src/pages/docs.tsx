import React from "react";
import { Link } from "wouter";
import {
  BookOpen,
  FileText,
  Code2,
  Shield,
  Coins,
  Clock,
  Lock,
  Download,
  ExternalLink,
  Github,
  ScrollText,
  Layers,
  AlertTriangle,
  Boxes,
  Trophy,
  Waves,
} from "lucide-react";
import { SiteNav } from "@/components/site-nav";
import { SiteFooter } from "@/components/site-footer";
import { Card, CardContent } from "@/components/ui/card";
import { STREAMER_ADDRESS, sablierStreamUrl } from "@/lib/contracts";

const TOKEN_ADDRESS = "0x68f80416af610aa46d92b31f71B61671548a7777";
const STAKING_ADDRESS = "0x47b0Eaa85f13a985098260907dbe4688218d9d2B";
const LOCKER_ADDRESS = "0x44B59e2010d5a8ba435Fac21996dDF014a554Fb7";
const TEAM_WALLET = "0x137068Ef43370AcE59dB28acFdf1F6130Ef74396";
const EXPLORER = "https://monadexplorer.com/address/";

const sections = [
  { id: "overview", label: "Overview", icon: BookOpen },
  { id: "token", label: "Token", icon: Coins },
  { id: "staking", label: "Staking Protocol", icon: Lock },
  { id: "funding", label: "Reward Funding", icon: Waves },
  { id: "locker", label: "Locker Protocol", icon: Boxes },
  { id: "fees", label: "Fees & Cooldown", icon: Clock },
  { id: "leaderboard", label: "Leaderboard & Directory", icon: Trophy },
  { id: "security", label: "Security", icon: Shield },
  { id: "contracts", label: "Contracts", icon: Code2 },
  { id: "architecture", label: "Architecture", icon: Layers },
  { id: "risks", label: "Risks", icon: AlertTriangle },
  { id: "resources", label: "Resources", icon: ScrollText },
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
            Everything you need to understand the token, the staking protocol,
            and the deployed contracts. Not financial advice. Definitely not
            investment advice. Probably not even good advice.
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
              $LOSERS is a fixed-supply ERC-20 memecoin deployed to Monad
              mainnet, paired with two on-chain primitives: a{" "}
              <b>staking protocol</b> and a token <b>Locker</b>. The premise is
              simple — most retail crypto participants lose money, so the
              protocol takes small fees and recycles them back to the holders
              who stick around.
            </P>
            <P>
              <b>Staking</b> takes a fee on every entry and exit and streams it
              back to active stakers in real time. The <b>Locker</b>{" "}
              (LosersTokenTimeLock) lets any project time-lock any ERC-20 for a
              fixed term, pay a flat 6% fee in $LOSERS, and earn $LOSERS rewards
              back over the life of the lock — with every lock published in a
              public directory so the whole chain can verify it.
            </P>
            <P>
              There is no inflation, no off-chain treasury in the user-money
              path, and no governance that requires you to trust the team. The
              staking contract is a Synthetix-style reward distributor wrapped
              around two recycling fees, a 5-day cooldown, and a per-wallet cap.
              The Locker holds principal and a separate $LOSERS reward reserve,
              returning 100% of locked tokens at unlock — or, if you choose to
              exit before the term ends, your principal minus a 20% early-unlock
              penalty (with the reward forfeited). That is the entire product.
            </P>
            <Callout>
              The token contract is immutable. The staking contract is now owned
              by the <b>LosersRewardStreamer</b> forwarder so rewards can be
              auto-funded trustlessly (see{" "}
              <a href="#funding" className="text-primary hover:underline">
                Reward Funding
              </a>
              ). The team's admin powers are unchanged and still bounded —
              through the forwarder it can only set fees (≤10%), the team
              wallet, the cooldown period, and the per-wallet cap. It cannot
              mint tokens, drain principal, or pause user withdrawals.
            </Callout>
          </Section>

          {/* TOKEN */}
          <Section id="token" title="Token" icon={Coins}>
            <KeyValue
              rows={[
                ["Name", "$LOSERS"],
                ["Symbol", "LOSERS"],
                ["Decimals", "18"],
                ["Total supply", "1,000,000,000"],
                ["Public circulating", "636,000,000 (63.6%)"],
                ["Project bucket (LP)", "364,000,000 (36.4%)"],
                ["Mint authority", "Renounced"],
                ["Transfer tax", "0%"],
                ["Chain", "Monad mainnet"],
              ]}
            />

            <H3>Project bucket allocation (364M)</H3>
            <P>
              The project and team hold 364,000,000 $LOSERS combined. The
              original 325M was acquired at launch to seed liquidity and fund
              the protocol; the team has since grown its stake to 6% of total
              supply (60M) through open-market buys. Percentages below are
              relative to the 1B total supply. An earlier dev allocation has
              been removed; the bucket now funds staking rewards, locked
              liquidity, the burn, and the team only.
            </P>
            <KeyValue
              rows={[
                [
                  "Staking Rewards",
                  "100,000,000 (10.0%) — self-funding staking pool",
                ],
                [
                  "Liquidity Lock",
                  "100,000,000 (10.0%) — project LP, locked on-chain",
                ],
                ["Burn", "104,000,000 (10.4%) — removed from circulation"],
                ["Team Wallet", "60,000,000 (6.0%) — long-term aligned"],
                ["Total", "364,000,000 (36.4%)"],
              ]}
            />
            <P>
              The token is a stock OpenZeppelin ERC-20. There is no transfer
              fee, no rebasing, and no admin function that can change balances
              or pause transfers.
            </P>
          </Section>

          {/* STAKING */}
          <Section id="staking" title="Staking Protocol" icon={Lock}>
            <P>
              The staking contract holds two strictly segregated buckets:{" "}
              <b>principal</b> (active stake + cooldown) and the{" "}
              <b>reward pool</b>. Principal is never touched by reward
              distribution, and reward distribution never touches principal. The
              on-chain invariant is enforced at every state change:
            </P>
            <CodeBlock>{`contractBalance(stakingToken) >= sum(balances) + sum(cooldownBalances) + rewardPool`}</CodeBlock>

            <H3>Lifecycle</H3>
            <ol className="list-decimal pl-5 space-y-2 text-sm text-muted-foreground leading-relaxed">
              <li>
                <b>Approve</b> the staking contract to move $LOSERS on your
                behalf.
              </li>
              <li>
                <b>stake(amount)</b> — pays 2% to the reward pool, credits 98%
                as your active principal.
              </li>
              <li>
                <b>getReward()</b> — claim accrued rewards at any time. Does not
                require unstaking.
              </li>
              <li>
                <b>startCooldown(amount)</b> — moves principal into a 5-day
                cooldown. Stops earning rewards.
              </li>
              <li>
                <b>withdraw()</b> — after the cooldown ends, receives the
                cooldown amount minus 3% (rewards) + 0.5% (team).
              </li>
            </ol>

            <H3>Reward streaming</H3>
            <P>
              Rewards stream linearly using the Synthetix StakingRewards
              pattern. When <Mono>notifyRewardAmount(amount)</Mono> is called,
              the amount is pro-rated over the remaining period and the period
              is extended to the configured duration (default: 7 days). Each
              user accrues a per-share index and can claim at any time.
            </P>
          </Section>

          {/* REWARD FUNDING */}
          <Section
            id="funding"
            title="Reward Funding (Auto-funded via Sablier)"
            icon={Waves}
          >
            <P>
              The staking reward pool used to be topped up by hand — the team
              had to call <Mono>notifyRewardAmount</Mono> whenever rewards
              needed refilling. That meant holders depended on someone being
              awake to keep rewards flowing. That dependency is now gone.
            </P>
            <P>
              The staking contract is owned by a small,{" "}
              <b>permissionless forwarder</b> called{" "}
              <Mono>LosersRewardStreamer</Mono>. A public <b>Sablier Flow</b>{" "}
              stream releases $LOSERS to that forwarder continuously over time.
              Anyone — you, a bot, a stranger — can call the forwarder's{" "}
              <Mono>poke()</Mono> function. <Mono>poke()</Mono> pulls whatever
              $LOSERS the stream has released so far and pushes it straight into
              the staking reward pool via <Mono>notifyRewardAmount</Mono>. No
              team wallet is required, and there's nothing to trust about who
              triggers it.
            </P>

            <H3>How the funding loop works</H3>
            <ol className="list-decimal pl-5 space-y-2 text-sm text-muted-foreground leading-relaxed">
              <li>
                A Sablier Flow stream steadily releases $LOSERS to the streamer
                contract over time.
              </li>
              <li>
                Anyone calls <Mono>poke()</Mono> on the streamer (it's
                permissionless and safe to call at any time — if nothing has
                streamed yet, it simply does nothing).
              </li>
              <li>
                <Mono>poke()</Mono> withdraws the queued $LOSERS from the stream
                and forwards it into the staking reward pool, which restarts the
                linear reward period.
              </li>
              <li>
                Stakers' rewards keep accruing without anyone on the team
                lifting a finger.
              </li>
            </ol>

            <H3>What "trustless" means here</H3>
            <ul className="space-y-2 text-sm text-muted-foreground leading-relaxed">
              <li>
                • The reward token can <b>only</b> leave the streamer one way:{" "}
                <Mono>poke()</Mono> → staking reward pool. There is no function
                that lets anyone divert it elsewhere.
              </li>
              <li>
                • The streamer's emergency token-rescue function explicitly{" "}
                <b>rejects</b> the $LOSERS reward token, so it can't be used as
                a backdoor.
              </li>
              <li>
                • Any optional automation key (a keeper that pokes on a
                schedule) has <b>no</b> special powers beyond calling the same
                public <Mono>poke()</Mono> everyone else can call.
              </li>
            </ul>

            <Callout tone="warning">
              <b>Important — "auto-funded" is not "guaranteed forever."</b> The
              reward stream uses <b>Sablier Flow</b>, which is{" "}
              <b>sender-pausable</b>. Whoever created and funds the stream (the
              sender) can <b>pause it, slow it, or stop topping it up</b> at any
              time. This is different from Sablier <i>Lockup</i> streams, which
              are irrevocable. So while no one needs to be trusted to{" "}
              <i>deliver</i> rewards that are already streaming, the ongoing
              supply of new rewards depends on the stream sender continuing to
              fund it. If the stream is paused, the live status on the staking
              page will show "Stream paused by sender."
            </Callout>

            <H3>Reward distribution schedule</H3>
            <P>
              The project has committed a fixed 2-year reward budget across both
              the staking pool and the Locker reward reserve, distributed via
              separate Sablier Flow streams. The full schedule is publicly
              verifiable on-chain.
            </P>
            <KeyValue
              rows={[
                ["Year 1 — Staking", "30,000,000 $LOSERS"],
                ["Year 1 — Locker", "30,000,000 $LOSERS"],
                ["Year 2 — Staking", "20,000,000 $LOSERS"],
                ["Year 2 — Locker", "20,000,000 $LOSERS"],
                ["Total (2 years)", "100,000,000 $LOSERS"],
              ]}
            />

            {(sablierStreamUrl || STREAMER_ADDRESS) && (
              <P>
                You can verify all of this on-chain:{" "}
                {sablierStreamUrl && (
                  <>
                    <a
                      href={sablierStreamUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-primary hover:underline inline-flex items-center gap-1"
                    >
                      view the live stream / streamer{" "}
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </>
                )}
                {sablierStreamUrl && STREAMER_ADDRESS && ". "}
                The live stream status, release rate, and queued amount are also
                shown on the{" "}
                <Link href="/stake" className="text-primary hover:underline">
                  staking page
                </Link>
                .
              </P>
            )}
          </Section>

          {/* LOCKER */}
          <Section id="locker" title="Locker Protocol" icon={Boxes}>
            <P>
              The $LOSERS Locker (<Mono>LosersTokenTimeLock</Mono>) is a
              standalone contract that time-locks any ERC-20 on Monad for a
              fixed term and proves, on-chain, that the tokens aren't going
              anywhere. It's the cheapest credible lock for meme projects on
              Monad: pay a flat 6% fee on the locked value in $LOSERS, and earn
              $LOSERS rewards back over the life of the lock.
            </P>

            <H3>Lifecycle</H3>
            <ol className="list-decimal pl-5 space-y-2 text-sm text-muted-foreground leading-relaxed">
              <li>
                <b>Pick</b> the token, amount, and a duration (30 / 90 / 180 /
                365 days).
              </li>
              <li>
                <b>Approve</b> the locker to move that token, and approve
                $LOSERS for the fee.
              </li>
              <li>
                <b>createLock</b> — the locker pulls your tokens, collects the
                6% fee in $LOSERS, and mints your lock.
              </li>
              <li>
                <b>withdraw</b> — after <Mono>unlockTime</Mono>, you receive
                100% of your locked tokens plus any $LOSERS reward earned.
              </li>
              <li>
                <b>earlyUnlock</b> (optional) — exit before{" "}
                <Mono>unlockTime</Mono> and receive 80% of your locked tokens
                back; a 20% penalty is taken in the locked token and the $LOSERS
                reward is forfeited.
              </li>
            </ol>

            <H3>Fee & rewards</H3>
            <KeyValue
              rows={[
                ["Lock fee", "6% of locked USD value, paid in $LOSERS"],
                ["Fee split", "3% → reward reserve · 3% → team wallet"],
                [
                  "Locked tokens",
                  "100% returned at unlock — never touched by the lock fee",
                ],
                [
                  "Reward",
                  "fee paid × duration multiplier, paid in $LOSERS from the reward reserve",
                ],
                [
                  "Early unlock",
                  "exit before term for a 20% penalty on principal (10% rewards · 10% team), reward forfeited",
                ],
              ]}
            />

            <H3>Reward multipliers by term</H3>
            <KeyValue
              rows={[
                ["30 days", "0.25× the fee paid"],
                ["90 days", "0.75× the fee paid"],
                ["180 days", "1.5× the fee paid"],
                ["365 days", "3× the fee paid"],
              ]}
            />
            <P>
              Multipliers mirror the contract's default tiers; the owner can
              enable, disable, or adjust tiers but cannot touch locked
              principal. Rewards are paid from a finite $LOSERS reward reserve —
              if the reserve ever runs short, the reward portion is capped at
              what's available, but your locked tokens are always returned in
              full at unlock.
            </P>

            <H3>Early unlock</H3>
            <P>
              Locks are designed to be held to term, but you are not trapped.{" "}
              <Mono>earlyUnlock(lockId)</Mono> lets the owner exit a lock before{" "}
              <Mono>unlockTime</Mono> in exchange for a penalty:
            </P>
            <KeyValue
              rows={[
                ["Penalty", "20% of the locked principal"],
                ["Penalty split", "10% → rewards wallet · 10% → team wallet"],
                ["Paid in", "the locked token itself (not $LOSERS)"],
                [
                  "You receive",
                  "the remaining 80% of your principal, instantly",
                ],
                ["Reward", "forfeited — accrued $LOSERS reward is not paid"],
              ]}
            />
            <P>
              The penalty is taken from the principal in the locked token, so
              the reward reserve is never spent on an early exit. The reward
              split of the penalty flows to <Mono>rewardsWallet</Mono> (for
              $LOSERS locks, the locker streamer, where it compounds back into
              the reserve); the team split flows to the team wallet. Holding to
              maturity always costs zero penalty and pays the full reward —
              early unlock is purely an opt-in escape hatch. Penalty and split
              are on-chain parameters the owner can adjust but cannot raise
              without bound.
            </P>

            <H3>Public directory & owner-editable metadata</H3>
            <P>
              Every lock is listed in the public{" "}
              <Link href="/locks" className="text-primary hover:underline">
                Directory
              </Link>
              , so anyone can verify a project's locked supply at a glance. The
              wallet that owns a lock can attach metadata — a project name, a
              description, and a logo image — by signing a message with that
              wallet (no gas; the edit is gated by the signature, so only the
              lock owner can change it).
            </P>
            <Callout>
              The Locker keeps locked principal and the $LOSERS reward reserve
              strictly separate. Held to term, locked tokens are returned in
              full and the only cost of locking is the up-front 6% fee. Exit
              early and you keep 80% of your principal — the 20% penalty and
              forfeited reward are the price of leaving before the term ends.
            </Callout>
          </Section>

          {/* FEES */}
          <Section id="fees" title="Fees & Cooldown" icon={Clock}>
            <KeyValue
              rows={[
                ["Stake fee", "2.0%  → reward pool"],
                ["Withdraw fee", "3.0%  → reward pool"],
                ["Team fee", "0.5%  → team wallet (on withdrawal only)"],
                ["Total exit cost", "3.5%"],
                ["Round-trip cost", "5.5%  (stake + withdraw, fees only)"],
                ["Cooldown", "5 days"],
                ["Min stake", "1 $LOSERS"],
                [
                  "Max per wallet",
                  "1,000,000 $LOSERS (active + cooldown combined) — temporary anti-whale cap, raises to 5M on 2026-06-11",
                ],
              ]}
            />
            <P>
              All fees are hard-capped at 10% by the contract. The owner can
              adjust within that ceiling but cannot exceed it. The team fee is
              the only fee that does not return to stakers — it covers infra,
              explorer fees, and basic operations.
            </P>
          </Section>

          {/* LEADERBOARD & DIRECTORY */}
          <Section
            id="leaderboard"
            title="Leaderboard & Directory"
            icon={Trophy}
          >
            <P>
              Two public, read-only views make the protocol's state legible
              without a wallet:
            </P>
            <ul className="space-y-2 text-sm text-muted-foreground leading-relaxed">
              <li>
                •{" "}
                <b>
                  <Link
                    href="/leaderboard"
                    className="text-primary hover:underline"
                  >
                    Stakers leaderboard
                  </Link>
                </b>{" "}
                — every staking wallet ranked by active stake, with an estimated
                daily yield computed from the live reward rate. Wallets link to
                MonadExplorer.
              </li>
              <li>
                •{" "}
                <b>
                  <Link href="/locks" className="text-primary hover:underline">
                    Lock directory
                  </Link>
                </b>{" "}
                — every lock created in the Locker, its token, amount, term,
                unlock status, and any owner-supplied metadata.
              </li>
            </ul>
            <P>
              The staking contract has no on-chain enumeration of stakers, so a
              lightweight indexer backfills
              <Mono>Staked</Mono> events into a roster and keeps a cursor at the
              chain head. The Locker does enumerate its own locks on-chain, so
              the directory is read live straight from the contract. Either way,
              live balances, yields, and lock state are always read fresh from
              chain at request time — the index only answers "which wallets
              exist," never "how much," so displayed numbers track the contract.
            </P>
          </Section>

          {/* SECURITY */}
          <Section id="security" title="Security Model" icon={Shield}>
            <ul className="space-y-2 text-sm text-muted-foreground leading-relaxed">
              <li>
                • OpenZeppelin v5 base contracts (<Mono>Ownable</Mono>,{" "}
                <Mono>ReentrancyGuard</Mono>, <Mono>SafeERC20</Mono>).
              </li>
              <li>
                • Fee-on-transfer safe: <Mono>stake()</Mono> credits the
                actually-received amount, not the input.
              </li>
              <li>
                • The per-wallet cap (currently <b>1,000,000 $LOSERS</b>,
                temporary anti-whale measure through 2026-06-11; then 5,000,000)
                is enforced against <Mono>active + cooldown</Mono> combined — no
                bypass via splitting.
              </li>
              <li>
                • <Mono>recoverERC20</Mono> cannot reach the staking token's
                reserved balance (principal + reward pool).
              </li>
              <li>
                • All admin setters are bounded: fees ≤10%, team wallet
                non-zero, max stake non-zero, cooldown unbounded but only
                callable by owner.
              </li>
              <li>• Contract is verified on Sourcify.</li>
            </ul>
            <Callout>
              The staking contract is owned by the <b>LosersRewardStreamer</b>{" "}
              forwarder, which is itself controlled by a single externally-owned
              account (not a multisig). All admin powers still trace back to
              that one EOA, and this is disclosed up front. The forwarder is
              reversible — ownership of staking can be handed back to a normal
              wallet at any time — and a future migration to a multisig is on
              the table without redeploying the staking contract.
            </Callout>
          </Section>

          {/* CONTRACTS */}
          <Section id="contracts" title="Contracts" icon={Code2}>
            <AddressRow label="$LOSERS token" address={TOKEN_ADDRESS} />
            <AddressRow label="LosersStaking" address={STAKING_ADDRESS} />
            <AddressRow
              label="LosersTokenTimeLock (Locker)"
              address={LOCKER_ADDRESS}
            />
            {STREAMER_ADDRESS && (
              <AddressRow
                label="LosersRewardStreamer (reward auto-funder)"
                address={STREAMER_ADDRESS}
              />
            )}
            <AddressRow label="Team wallet" address={TEAM_WALLET} />
            <P className="mt-6">
              All addresses are on Monad mainnet. Verify them on the explorer
              before approving any transaction. If a link or screenshot
              disagrees with the values listed here, trust this page.
            </P>
          </Section>

          {/* ARCHITECTURE */}
          <Section id="architecture" title="Architecture" icon={Layers}>
            <P>
              The frontend is a React + Vite app talking to Monad via wagmi +
              viem + RainbowKit. There is no backend in the user-money path —
              every stake, lock, and withdrawal is a direct wallet→contract
              transaction, so the protocol keeps working even if our servers
              don't.
            </P>
            <P>
              A small read-only service sits beside it purely to make on-chain
              state legible: it indexes staker events for the leaderboard, reads
              the lock directory live from the Locker contract, and stores
              signature-gated lock metadata (name, description, logo image). It
              never holds funds, never signs transactions, and never reports
              balances — live amounts are always read straight from chain.
            </P>
            <CodeBlock>{`Browser (wagmi + viem)
   │
   ├── reads  ──► LosersStaking · LosersTokenTimeLock · $LOSERS ERC-20   (live balances/state)
   ├── writes ─ wallet signer ─► stake / startCooldown / withdraw / getReward · createLock / withdraw
   │
   └── read-only API service
          ├── indexes Staked events → leaderboard roster
          ├── reads LosersTokenTimeLock live → lock directory
          └── stores signature-gated lock metadata (name, description, logo)`}</CodeBlock>
          </Section>

          {/* RISKS */}
          <Section id="risks" title="Risks & Disclosures" icon={AlertTriangle}>
            <ul className="space-y-2 text-sm text-muted-foreground leading-relaxed">
              <li>
                • $LOSERS is a memecoin. No intrinsic value, no cash flows, no
                obligation to anyone.
              </li>
              <li>
                • Smart contracts may contain bugs even when verified. Audit
                work is community-funded.
              </li>
              <li>
                • Monad is a young L1. Network instability, reorgs, or RPC
                outages may affect transactions.
              </li>
              <li>
                • Liquidity is shallow. Slippage on large trades will be
                material.
              </li>
              <li>
                • Single-EOA admin: fees, cooldown, team wallet, and per-wallet
                cap can be changed within their bounds.
              </li>
              <li>
                • Reward funding: rewards are auto-funded from a{" "}
                <b>Sablier Flow</b> stream, which is <b>sender-pausable</b> (not
                irrevocable). The stream's sender can pause, slow, or stop
                topping it up — "auto-funded" does not mean rewards are
                guaranteed forever. See{" "}
                <a href="#funding" className="text-primary hover:underline">
                  Reward Funding
                </a>
                .
              </li>
              <li>
                • Locker: the 6% fee is charged up front and is non-refundable.
                Locked tokens cannot be touched by the team, but you may exit
                before <Mono>unlockTime</Mono> yourself via{" "}
                <Mono>earlyUnlock</Mono> — doing so costs a 20% penalty on the
                principal and forfeits the accrued $LOSERS reward.
              </li>
              <li>
                • Locker rewards are paid from a finite reserve — if it's
                depleted, at unlock you still get 100% of your locked tokens
                back but may receive a reduced or zero $LOSERS reward. (An early
                unlock returns 80% of principal regardless of the reserve.)
              </li>
              <li>
                • Locking does not vet the token itself. A lock proves tokens
                are time-locked; it is not an endorsement of the project that
                locked them.
              </li>
              <li>
                • Past performance is not indicative of future performance. Most
                participants in this asset class lose money.
              </li>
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
                title="Locker app"
                desc="Time-lock any token, pay the fee in $LOSERS, earn rewards."
                href="/locker"
                icon={Boxes}
                internal
              />
              <ResourceCard
                title="Lock directory"
                desc="Browse every lock and verify projects' locked supply."
                href="/locks"
                icon={Boxes}
                internal
              />
              <ResourceCard
                title="Stakers leaderboard"
                desc="Wallets ranked by stake, with estimated daily yield."
                href="/leaderboard"
                icon={Trophy}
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
                title="Explorer — Locker"
                desc="LosersTokenTimeLock contract on Monad mainnet."
                href={`${EXPLORER}${LOCKER_ADDRESS}`}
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

function Section({
  id,
  title,
  icon: Icon,
  children,
}: {
  id: string;
  title: string;
  icon: React.ElementType;
  children: React.ReactNode;
}) {
  return (
    <section id={id} className="scroll-mt-28">
      <div className="flex items-center gap-3 mb-5">
        <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary">
          <Icon className="w-5 h-5" />
        </div>
        <h2 className="text-2xl md:text-3xl font-black uppercase tracking-tight text-foreground">
          {title}
        </h2>
      </div>
      <div className="space-y-4">{children}</div>
    </section>
  );
}

function P({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <p
      className={`text-sm md:text-base text-muted-foreground leading-relaxed ${className}`}
    >
      {children}
    </p>
  );
}

function H3({ children }: { children: React.ReactNode }) {
  return (
    <h3 className="text-lg font-bold text-foreground mt-6 mb-2">{children}</h3>
  );
}

function Mono({ children }: { children: React.ReactNode }) {
  return (
    <code className="px-1.5 py-0.5 rounded bg-muted text-foreground text-[0.85em]">
      {children}
    </code>
  );
}

function CodeBlock({ children }: { children: React.ReactNode }) {
  return (
    <pre className="bg-muted/40 border border-border rounded-xl p-4 text-xs leading-relaxed text-foreground overflow-x-auto">
      <code>{children}</code>
    </pre>
  );
}

function Callout({
  children,
  tone = "default",
}: {
  children: React.ReactNode;
  tone?: "default" | "warning";
}) {
  const toneClass =
    tone === "warning"
      ? "bg-destructive/5 border-destructive/30"
      : "bg-primary/5 border-primary/30";
  return (
    <div
      className={`${toneClass} border rounded-xl p-4 text-sm text-muted-foreground leading-relaxed`}
    >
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
              <tr
                key={i}
                className={
                  i < rows.length - 1 ? "border-b border-border/50" : ""
                }
              >
                <td className="px-5 py-3 text-muted-foreground w-1/3 font-mono">
                  {k}
                </td>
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
        <div className="text-xs uppercase tracking-widest text-muted-foreground mb-1">
          {label}
        </div>
        <div className="font-mono text-xs md:text-sm text-foreground break-all">
          {address}
        </div>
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
  title,
  desc,
  href,
  icon: Icon,
  internal,
  disabled,
  download,
}: {
  title: string;
  desc: string;
  href: string;
  icon: React.ElementType;
  internal?: boolean;
  disabled?: boolean;
  download?: boolean;
}) {
  const inner = (
    <Card
      className={`bg-card border-border h-full ${disabled ? "opacity-50" : "hover:border-primary/40 transition-colors"}`}
    >
      <CardContent className="p-5">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
            <Icon className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="font-bold text-foreground text-sm mb-1">
              {title}
            </div>
            <div className="text-xs text-muted-foreground leading-relaxed">
              {desc}
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
  if (disabled) return inner;
  if (internal) return <Link href={href}>{inner}</Link>;
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      {...(download ? { download: "losers-whitepaper.pdf" } : {})}
    >
      {inner}
    </a>
  );
}
