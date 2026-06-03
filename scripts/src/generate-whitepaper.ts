/**
 * Generates the $LOSERS whitepaper PDF.
 *
 *   pnpm --filter @workspace/scripts run whitepaper
 *
 * Output: artifacts/losers/public/whitepaper.pdf
 *   (served by the web app at /whitepaper.pdf and downloadable from the Docs page)
 */

import { mkdirSync, createWriteStream } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import PDFDocument from "pdfkit";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const OUT_PATH = resolve(
  __dirname,
  "../../artifacts/losers/public/whitepaper.pdf",
);

mkdirSync(dirname(OUT_PATH), { recursive: true });

const PURPLE = "#8b5cf6";
const GREEN = "#22c55e";
const RED = "#ef4444";
const FG = "#0f0f10";
const MUTED = "#52525b";
const RULE = "#e5e7eb";

const doc = new PDFDocument({
  size: "LETTER",
  margins: { top: 72, bottom: 72, left: 72, right: 72 },
  bufferPages: true,
  info: {
    Title: "$LOSERS Whitepaper",
    Author: "$LOSERS",
    Subject: "Stake $LOSERS, Lose Less.",
    Keywords: "monad, defi, staking, losers, memecoin",
  },
});

doc.pipe(createWriteStream(OUT_PATH));

// --- Helpers ---------------------------------------------------------------
const H1 = (s: string) =>
  doc
    .moveDown(0.6)
    .fillColor(FG)
    .font("Helvetica-Bold")
    .fontSize(22)
    .text(s)
    .moveDown(0.3);
const H2 = (s: string) =>
  doc
    .moveDown(0.8)
    .fillColor(PURPLE)
    .font("Helvetica-Bold")
    .fontSize(14)
    .text(s.toUpperCase(), { characterSpacing: 1 })
    .moveDown(0.2)
    .strokeColor(RULE)
    .lineWidth(0.5)
    .moveTo(doc.x, doc.y)
    .lineTo(doc.page.width - doc.page.margins.right, doc.y)
    .stroke()
    .moveDown(0.4);
const P = (s: string) =>
  doc
    .fillColor(FG)
    .font("Helvetica")
    .fontSize(10.5)
    .text(s, { align: "justify", lineGap: 2 })
    .moveDown(0.4);
const Mono = (s: string) =>
  doc.fillColor(MUTED).font("Courier").fontSize(9).text(s).moveDown(0.4);
const Bullet = (items: string[]) => {
  doc
    .fillColor(FG)
    .font("Helvetica")
    .fontSize(10.5)
    .list(items, { bulletRadius: 1.5, lineGap: 2, textIndent: 12 });
  doc.moveDown(0.4);
};

// --- Cover -----------------------------------------------------------------
doc.rect(0, 0, doc.page.width, doc.page.height).fill("#fafafa");
doc
  .fillColor(FG)
  .font("Helvetica-Bold")
  .fontSize(56)
  .text("$LOSERS", 72, 180, { align: "left" });
doc
  .fillColor(PURPLE)
  .font("Helvetica-Bold")
  .fontSize(22)
  .text("Stake. Lose Less.", { align: "left" });
doc.moveDown(2);
doc
  .fillColor(MUTED)
  .font("Helvetica")
  .fontSize(11)
  .text("Whitepaper · v1.1", { align: "left" });
doc.text("Monad Mainnet · 2026", { align: "left" });
doc.moveDown(4);
doc
  .fillColor(FG)
  .font("Helvetica")
  .fontSize(11)
  .text(
    "An honest memecoin on Monad with two on-chain primitives: a self-funding staking pool and a token locker. " +
      "No roadmap to the moon, no fake utility, no DAO. Just contracts that recycle fees back to the people who " +
      "stuck around — and a locker that pays projects to prove their tokens are locked.",
    { align: "left", width: 420, lineGap: 3 },
  );
doc.moveDown(3);
doc
  .fillColor(MUTED)
  .font("Courier")
  .fontSize(8.5)
  .text("Token:   0x68f80416af610aa46d92b31f71B61671548a7777");
doc.text("Staking: 0x47b0Eaa85f13a985098260907dbe4688218d9d2B");
doc.text("Locker:  0x44B59e2010d5a8ba435Fac21996dDF014a554Fb7");
doc.text("X: @whataloser__");
doc.addPage();

// --- 1. Abstract ----------------------------------------------------------
H1("1. Abstract");
P(
  "$LOSERS is a fixed-supply memecoin and on-chain staking protocol deployed to Monad mainnet. " +
    "It is built around a single observation: most retail crypto participants lose money. The project does not " +
    "pretend otherwise. Instead, it captures that behavior — entries, exits, and impatience — and redirects a slice of it " +
    "to the holders who are willing to lock their bag and wait.",
);
P(
  "There is no inflation, no off-chain treasury, and no governance. The staking contract is a thin wrapper around " +
    "a Synthetix-style reward distributor with two recycling fees and a 5-day cooldown. Nearly every fee paid by a user " +
    "is paid out, line-for-line, to the rest of the stakers; only a small team fee covers infrastructure.",
);
P(
  "Alongside staking, the $LOSERS Locker lets any project time-lock any ERC-20 and earn a $LOSERS reward for doing " +
    "so. Every lock is listed in a public directory, turning \u201cliquidity is locked\u201d from a claim into something " +
    "anyone can verify on-chain.",
);

// --- 2. Why Monad ---------------------------------------------------------
H2("2. Why Monad");
P(
  "Monad is an EVM-compatible L1 with parallel execution and sub-second block times. The result is the cheapest " +
    "venue we have found for high-frequency interactions like staking, unstaking, and reward claims — actions that on " +
    "Ethereum mainnet would cost more than the typical $LOSERS reward.",
);
Bullet([
  "10,000 TPS theoretical throughput",
  "Parallel EVM — no contention on independent state",
  "Full bytecode compatibility (Solidity 0.8.x, Hardhat, Foundry)",
  "Sub-cent gas, enabling small-bag participation",
]);

// --- 3. Token -------------------------------------------------------------
H2("3. Token");
P(
  "$LOSERS is a standard ERC-20 with no transfer fees, no rebasing, and no minting authority. Total supply is " +
    "1,000,000,000 tokens, minted in full at deployment. Of that, 636M circulates publicly and 364M is held by the " +
    "project and team — the original 325M was acquired at launch to seed liquidity and fund the protocol, and the team " +
    "has since grown its stake to 6% of total supply via open-market buys. That project bucket is what powers the rest " +
    "of this document.",
);
Mono(
  [
    "Name                 : $LOSERS",
    "Symbol               : LOSERS",
    "Decimals             : 18",
    "Total Supply         : 1,000,000,000",
    "Public Circulating   : 636,000,000  (63.6%)",
    "Project Bucket (LP)  : 364,000,000  (36.4%)",
    "Mint Authority       : renounced",
    "Transfer Tax         : 0%",
  ].join("\n"),
);

doc.moveDown(0.6);
doc
  .fillColor(FG)
  .font("Helvetica-Bold")
  .fontSize(11)
  .text("Project bucket allocation (364M)")
  .moveDown(0.2);
P(
  "Percentages below are relative to the 1B total supply. The original 325M project bucket was seeded at launch; the " +
    "team has since grown its stake to 6% of supply via open-market buys. An earlier dev allocation has been removed; " +
    "the bucket now funds staking rewards, locked liquidity, the burn, and the team only.",
);
Mono(
  [
    "Staking Rewards : 100,000,000  (10.0%)  — self-funding staking pool",
    "Liquidity Lock  : 100,000,000  (10.0%)  — project LP, locked on-chain",
    "Burn            : 104,000,000  (10.4%)  — removed from circulation, forever",
    "Team Wallet     : 60,000,000   (6.0%)   — long-term aligned, public address",
    "Total           : 364,000,000  (36.4%)",
  ].join("\n"),
);

// --- 4. Staking -----------------------------------------------------------
H2("4. Staking Protocol");
P(
  "The staking contract holds two segregated balance buckets: principal (active + cooldown) and a reward pool. " +
    "Principal is never touched by reward distribution and reward distribution never touches principal. The invariant " +
    "is enforced at the contract level: the staking contract's $LOSERS balance is always greater than or equal to the " +
    "sum of all principal plus the reward pool.",
);

doc
  .fillColor(FG)
  .font("Helvetica-Bold")
  .fontSize(11)
  .text("Fee schedule")
  .moveDown(0.2);
Mono(
  [
    "Stake fee       : 2.0%   → reward pool",
    "Withdraw fee    : 3.0%   → reward pool",
    "Team fee        : 0.5%   → team wallet (on withdrawal)",
    "Cooldown        : 5 days",
    "Min stake       : 1 $LOSERS",
    "Max per wallet  : 1,000,000 $LOSERS (active + cooldown) — temporary anti-whale cap, raises to 5M on 2026-06-11",
  ].join("\n"),
);

P(
  "Total exit cost is 3.5% (3.0% recycled to the remaining stakers + 0.5% to the team wallet that covers infra and " +
    "explorer fees). Total round-trip cost for a holder who stakes and later exits is 5.5%, all of which is paid in " +
    "$LOSERS and which is mostly redistributed to other stakers.",
);

doc
  .fillColor(FG)
  .font("Helvetica-Bold")
  .fontSize(11)
  .text("Reward streaming")
  .moveDown(0.2);
P(
  "Rewards are distributed using the Synthetix StakingRewards pattern: a reward rate (tokens per second) is set when " +
    "notifyRewardAmount(amount) is called. The contract pro-rates the new amount over the remaining duration and resets " +
    "the period to the configured duration (default: 7 days). Each user accrues a per-share index and can claim at any " +
    "time without unstaking.",
);

doc
  .fillColor(FG)
  .font("Helvetica-Bold")
  .fontSize(11)
  .text("Auto-funded rewards (Sablier Flow)")
  .moveDown(0.2);
P(
  "The reward pool used to be refilled by hand: the team had to call notifyRewardAmount whenever rewards ran low, so " +
    "holders depended on someone being awake to keep rewards flowing. That dependency is gone. The staking contract is " +
    "now owned by a small, permissionless forwarder called LosersRewardStreamer. A public Sablier Flow stream releases " +
    "$LOSERS to that forwarder continuously over time, and anyone — you, a bot, a stranger — can call the forwarder's " +
    "poke() function to push the streamed tokens into the reward pool. No team wallet is required, and there is nothing " +
    "to trust about who triggers it.",
);
Bullet([
  "A Sablier Flow stream steadily releases $LOSERS to the streamer contract over time.",
  "Anyone calls poke() on the streamer — it is permissionless and safe to call at any time; if nothing has streamed " +
    "yet, it simply does nothing.",
  "poke() withdraws the queued $LOSERS from the stream and forwards it into the staking reward pool via " +
    "notifyRewardAmount, which restarts the linear reward period.",
  "Stakers' rewards keep accruing without anyone on the team lifting a finger.",
]);
P(
  "The design is trustless by construction: the reward token can only leave the streamer one way — poke() into the " +
    "staking reward pool — and the streamer's emergency token-rescue function explicitly rejects the $LOSERS reward " +
    "token, so it cannot be used as a backdoor. Any optional automation key (a keeper that pokes on a schedule) has no " +
    "special powers beyond calling the same public poke() everyone else can.",
);
doc
  .fillColor(RED)
  .font("Helvetica-Bold")
  .fontSize(10.5)
  .text(
    "Important — \u201cauto-funded\u201d is not \u201cguaranteed forever.\u201d",
    { lineGap: 2 },
  )
  .moveDown(0.2);
P(
  "The reward stream uses Sablier Flow, which is sender-pausable. Whoever created and funds the stream (the sender) " +
    "can pause it, slow it, or stop topping it up at any time. This is different from Sablier Lockup streams, which are " +
    "irrevocable. So while no one needs to be trusted to deliver rewards that are already streaming, the ongoing supply " +
    "of new rewards depends on the stream sender continuing to fund it. If the stream is paused, the live status on the " +
    "staking page will show \u201cStream paused by sender.\u201d",
);

doc
  .fillColor(FG)
  .font("Helvetica-Bold")
  .fontSize(11)
  .text("Reward distribution schedule")
  .moveDown(0.2);
P(
  "The project has committed a fixed 2-year reward budget across both the staking pool and the Locker reward reserve, " +
    "distributed via separate Sablier Flow streams. The full schedule is publicly verifiable on-chain.",
);
Mono(
  [
    "Year 1 — Staking : 30,000,000 $LOSERS",
    "Year 1 — Locker  : 30,000,000 $LOSERS",
    "Year 2 — Staking : 20,000,000 $LOSERS",
    "Year 2 — Locker  : 20,000,000 $LOSERS",
    "Total (2 years)  : 100,000,000 $LOSERS",
  ].join("\n"),
);

doc
  .fillColor(FG)
  .font("Helvetica-Bold")
  .fontSize(11)
  .text("Cooldown")
  .moveDown(0.2);
P(
  "To unstake, a user first calls startCooldown(amount). The amount is moved from the active balance into a cooldown " +
    "balance and stops earning rewards. After 5 days the user can call withdraw() to receive their tokens minus the " +
    "3.0% reward fee and the 0.5% team fee. There is no early exit. The cooldown protects honest stakers from " +
    "drive-by farmers.",
);

// --- 5. Locker ------------------------------------------------------------
H2("5. The $LOSERS Locker");
P(
  "The LosersTokenTimeLock contract lets anyone lock any ERC-20 for a fixed term and receive a $LOSERS reward in " +
    "exchange. It is a second, independent primitive: it never touches the staking contract's balances, and locked " +
    "principal is returned in full at unlock — the only cost of locking to term is an up-front fee. Holders who need " +
    "out before the term ends can exit early for a penalty (see below); the team can never move locked principal.",
);

doc
  .fillColor(FG)
  .font("Helvetica-Bold")
  .fontSize(11)
  .text("How a lock works")
  .moveDown(0.2);
Bullet([
  "Pick a token, an amount, and a term (30 / 90 / 180 / 365 days).",
  "Pay a flat 6% fee, charged in $LOSERS on the USD value of the locked tokens.",
  "The locked tokens are held by the contract until unlockTime.",
  "At unlock, withdraw 100% of the locked tokens plus the $LOSERS reward earned.",
  "Or exit early via earlyUnlock: receive 80% of your tokens back, pay a 20% penalty in the locked token (10% to the rewards wallet, 10% to the team), and forfeit the $LOSERS reward.",
]);

doc
  .fillColor(FG)
  .font("Helvetica-Bold")
  .fontSize(11)
  .text("Fee & reward")
  .moveDown(0.2);
Mono(
  [
    "Lock fee         : 6.0% of value  (paid in $LOSERS)",
    "Fee split        : 3.0% → reward reserve · 3.0% → team wallet",
    "Reward           : fee paid × the term multiplier, paid in $LOSERS",
    "Term multipliers : 30d 0.25×  ·  90d 0.75×  ·  180d 1.5×  ·  365d 3×",
    "Early unlock     : -20% of principal (10% rewards · 10% team), reward forfeited",
  ].join("\n"),
);

P(
  "Rewards are paid from a finite $LOSERS reward reserve — topped up by the 3% reward-reserve half of every lock fee — " +
    "so longer terms earn a higher multiplier on the same fee. If the reserve ever runs short the reward portion is " +
    "capped at what's available, but locked tokens are always returned in full at unlock (or principal minus the early-unlock penalty if you exit before maturity). Every lock is published in a public " +
    "Directory, and the wallet that owns a lock can attach signature-gated metadata — a name, a description, and a logo " +
    "image — so projects can prove their locked supply at a glance.",
);

// --- 6. Security ----------------------------------------------------------
H2("6. Security Model");
Bullet([
  "OpenZeppelin v5 base contracts (Ownable, ReentrancyGuard, SafeERC20).",
  "Fee-on-transfer safe: stake() measures actually-received tokens, not the input amount.",
  "Per-wallet cap (currently 1M $LOSERS, a temporary anti-whale measure that raises to 5M on 2026-06-11) is " +
    "enforced on the sum of active + cooldown balances, so the cooldown bucket cannot be used as a bypass.",
  "All admin setters (fees, cooldown, team wallet, max stake) are hard-capped: fees ≤10%, " +
    "team wallet cannot be the zero address, max stake cannot be zero.",
  "recoverERC20 cannot touch the staking token's reserved balance (principal + reward pool).",
  "Contract is verified on Sourcify.",
]);

// --- 7. Roadmap -----------------------------------------------------------
H2("7. Roadmap");
P(
  "The roadmap is intentionally minimal. The product is a token, a staking contract, and a locker — all of which " +
    "already exist on mainnet. Anything past that is community-driven.",
);
Bullet([
  "Phase 0 — Launch on Monad. Mint 1B supply, seed 325M project bucket at launch, burn 104M, renounce mint authority. (Done)",
  "Phase 1 — Staking goes live. Self-funding reward pool, 5-day cooldown, per-wallet cap. (Done)",
  "Phase 2 — The $LOSERS Locker. Time-lock any token for a flat 6% fee, earn rewards back, listed in a public directory. (Done)",
  "Phase 3 — Liquidity & exchange listings. Aggregator integrations, basic analytics dashboard. (In progress)",
  "Phase 4 — Community treasury for marketing and partnerships, funded by the 0.5% team fee.",
  "Phase 5 — Whatever you want, because we have renounced control and the contracts speak for themselves.",
]);

// --- 8. Risks -------------------------------------------------------------
H2("8. Risks & Disclosures");
Bullet([
  "$LOSERS is a memecoin. It has no intrinsic value, no cash flows, and no obligation to anyone.",
  "Smart contracts may contain bugs even when verified. Audit work is community-funded.",
  "Monad is a young chain. Network instability, reorgs, or RPC outages may affect transactions.",
  "Liquidity is shallow. Slippage on large trades will be material.",
  "Past performance, especially of memecoins, is not indicative of future performance. " +
    "Most participants in this asset class lose money. That is, in fact, the point of the name.",
]);

doc.moveDown(2);
doc
  .fillColor(RED)
  .font("Helvetica-Bold")
  .fontSize(10)
  .text(
    "Nothing in this document is financial, investment, legal, or tax advice. Do not buy $LOSERS with money you cannot " +
      "afford to lose. Seriously.",
    { align: "left", lineGap: 2 },
  );

// --- Footer page numbers --------------------------------------------------
const range = doc.bufferedPageRange();
for (let i = 0; i < range.count; i++) {
  doc.switchToPage(i);
  const w = doc.page.width;
  const h = doc.page.height;
  doc
    .fillColor(MUTED)
    .font("Helvetica")
    .fontSize(8)
    .text(`$LOSERS Whitepaper v1.1`, 72, h - 50, { lineBreak: false })
    .text(`${i + 1} / ${range.count}`, w - 100, h - 50, {
      width: 50,
      align: "right",
      lineBreak: false,
    });
}

doc.end();
console.log(`Wrote ${OUT_PATH}`);
