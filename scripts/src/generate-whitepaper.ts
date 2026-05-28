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
const OUT_PATH = resolve(__dirname, "../../artifacts/losers/public/whitepaper.pdf");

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
  doc.moveDown(0.6).fillColor(FG).font("Helvetica-Bold").fontSize(22).text(s).moveDown(0.3);
const H2 = (s: string) =>
  doc.moveDown(0.8).fillColor(PURPLE).font("Helvetica-Bold").fontSize(14).text(s.toUpperCase(), { characterSpacing: 1 }).moveDown(0.2)
    .strokeColor(RULE).lineWidth(0.5).moveTo(doc.x, doc.y).lineTo(doc.page.width - doc.page.margins.right, doc.y).stroke().moveDown(0.4);
const P = (s: string) =>
  doc.fillColor(FG).font("Helvetica").fontSize(10.5).text(s, { align: "justify", lineGap: 2 }).moveDown(0.4);
const Mono = (s: string) =>
  doc.fillColor(MUTED).font("Courier").fontSize(9).text(s).moveDown(0.4);
const Bullet = (items: string[]) => {
  doc.fillColor(FG).font("Helvetica").fontSize(10.5).list(items, { bulletRadius: 1.5, lineGap: 2, textIndent: 12 });
  doc.moveDown(0.4);
};

// --- Cover -----------------------------------------------------------------
doc.rect(0, 0, doc.page.width, doc.page.height).fill("#fafafa");
doc.fillColor(FG).font("Helvetica-Bold").fontSize(56).text("$LOSERS", 72, 180, { align: "left" });
doc.fillColor(PURPLE).font("Helvetica-Bold").fontSize(22).text("Stake. Lose Less.", { align: "left" });
doc.moveDown(2);
doc.fillColor(MUTED).font("Helvetica").fontSize(11).text("Whitepaper · v1.0", { align: "left" });
doc.text("Monad Mainnet · 2026", { align: "left" });
doc.moveDown(4);
doc.fillColor(FG).font("Helvetica").fontSize(11).text(
  "An honest memecoin and self-funding staking primitive on Monad. " +
  "No roadmap to the moon, no fake utility, no DAO. Just a contract that takes 2% on " +
  "entries, 3% on exits, and pipes everything back to the people who stuck around.",
  { align: "left", width: 420, lineGap: 3 }
);
doc.moveDown(3);
doc.fillColor(MUTED).font("Courier").fontSize(8.5).text("Token: 0x68f80416af610aa46d92b31f71B61671548a7777");
doc.text("Staking: 0x47b0Eaa85f13a985098260907dbe4688218d9d2B");
doc.text("X: @whataloser__");
doc.addPage();

// --- 1. Abstract ----------------------------------------------------------
H1("1. Abstract");
P(
  "$LOSERS is a fixed-supply memecoin and on-chain staking protocol deployed to Monad mainnet. " +
  "It is built around a single observation: most retail crypto participants lose money. The project does not " +
  "pretend otherwise. Instead, it captures that behavior — entries, exits, and impatience — and redirects a slice of it " +
  "to the holders who are willing to lock their bag and wait."
);
P(
  "There is no inflation, no off-chain treasury, and no governance. The staking contract is a thin wrapper around " +
  "a Synthetix-style reward distributor with two recycling fees and a 5-day cooldown. Every fee paid by a user is paid " +
  "out, line-for-line, to the rest of the stakers."
);

// --- 2. Why Monad ---------------------------------------------------------
H2("2. Why Monad");
P(
  "Monad is an EVM-compatible L1 with parallel execution and sub-second block times. The result is the cheapest " +
  "venue we have found for high-frequency interactions like staking, unstaking, and reward claims — actions that on " +
  "Ethereum mainnet would cost more than the typical $LOSERS reward."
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
  "1,000,000,000 tokens, minted in full at deployment. Of that, 774M circulates publicly and 226M was acquired by " +
  "the team at launch to seed liquidity and fund the protocol. That 226M project bucket is what powers the rest of " +
  "this document."
);
Mono([
  "Name                 : $LOSERS",
  "Symbol               : LOSERS",
  "Decimals             : 18",
  "Total Supply         : 1,000,000,000",
  "Public Circulating   : 774,000,000  (77.4%)",
  "Project Bucket (LP)  : 226,000,000  (22.6%)",
  "Mint Authority       : renounced",
  "Transfer Tax         : 0%",
].join("\n"));

doc.moveDown(0.6);
doc.fillColor(FG).font("Helvetica-Bold").fontSize(11).text("Project bucket allocation (226M)").moveDown(0.2);
P(
  "Percentages below are relative to the 226M project bucket, not the 1B total supply."
);
Mono([
  "Staking Rewards : 80,000,000   (35.4%)  — 40M now + 40M streamed later",
  "Burn            : 81,000,000   (35.8%)  — removed from circulation, forever",
  "Dev Wallet      : 50,000,000   (22.1%)  — development, infrastructure, operations",
  "Team Wallet     : 15,000,000   (6.6%)   — long-term aligned, public address",
  "Total           : 226,000,000  (100%)",
].join("\n"));

// --- 4. Staking -----------------------------------------------------------
H2("4. Staking Protocol");
P(
  "The staking contract holds two segregated balance buckets: principal (active + cooldown) and a reward pool. " +
  "Principal is never touched by reward distribution and reward distribution never touches principal. The invariant " +
  "is enforced at the contract level: the staking contract's $LOSERS balance is always greater than or equal to the " +
  "sum of all principal plus the reward pool."
);

doc.fillColor(FG).font("Helvetica-Bold").fontSize(11).text("Fee schedule").moveDown(0.2);
Mono([
  "Stake fee       : 2.0%   → reward pool",
  "Withdraw fee    : 3.0%   → reward pool",
  "Team fee        : 0.5%   → team wallet (on withdrawal)",
  "Cooldown        : 5 days",
  "Min stake       : 1 $LOSERS",
  "Max per wallet  : 5,000,000 $LOSERS (active + cooldown)",
].join("\n"));

P(
  "Total exit cost is 3.5% (3.0% recycled to the remaining stakers + 0.5% to the team wallet that covers infra and " +
  "explorer fees). Total round-trip cost for a holder who stakes and later exits is 5.5%, all of which is paid in " +
  "$LOSERS and which is mostly redistributed to other stakers."
);

doc.fillColor(FG).font("Helvetica-Bold").fontSize(11).text("Reward streaming").moveDown(0.2);
P(
  "Rewards are distributed using the Synthetix StakingRewards pattern: a reward rate (tokens per second) is set when " +
  "the team or any holder calls notifyRewardAmount(amount). The contract pro-rates the new amount over the remaining " +
  "duration and resets the period to the configured duration (default: 7 days). Each user accrues a per-share index " +
  "and can claim at any time without unstaking."
);

doc.fillColor(FG).font("Helvetica-Bold").fontSize(11).text("Cooldown").moveDown(0.2);
P(
  "To unstake, a user first calls startCooldown(amount). The amount is moved from the active balance into a cooldown " +
  "balance and stops earning rewards. After 5 days the user can call withdraw() to receive their tokens minus the " +
  "3.0% reward fee and the 0.5% team fee. There is no early exit. The cooldown protects honest stakers from " +
  "drive-by farmers."
);

// --- 5. Security ----------------------------------------------------------
H2("5. Security Model");
Bullet([
  "OpenZeppelin v5 base contracts (Ownable, ReentrancyGuard, SafeERC20).",
  "Fee-on-transfer safe: stake() measures actually-received tokens, not the input amount.",
  "Per-wallet cap (5M $LOSERS) is enforced on the sum of active + cooldown balances, " +
    "so the cooldown bucket cannot be used as a bypass.",
  "All admin setters (fees, cooldown, team wallet, max stake) are hard-capped: fees ≤10%, " +
    "team wallet cannot be the zero address, max stake cannot be zero.",
  "recoverERC20 cannot touch the staking token's reserved balance (principal + reward pool).",
  "Contract is verified on Sourcify.",
]);

// --- 6. Roadmap -----------------------------------------------------------
H2("6. Roadmap");
P(
  "The roadmap is intentionally minimal. The product is a token and a staking contract, both of which already exist " +
  "on mainnet. Anything past that is community-driven."
);
Bullet([
  "Phase 0 — Launch on Monad. Mint 1B supply, seed 226M project bucket, burn 81M, renounce mint authority. (Done)",
  "Phase 1 — Staking goes live. Self-funding reward pool, 5-day cooldown, per-wallet cap. (Done)",
  "Phase 2 — Liquidity & exchange listings. Aggregator integrations, basic analytics dashboard.",
  "Phase 3 — Community treasury for marketing and partnerships, funded by the 0.5% team fee.",
  "Phase 4 — Whatever you want, because we have renounced control and the contract speaks for itself.",
]);

// --- 7. Risks -------------------------------------------------------------
H2("7. Risks & Disclosures");
Bullet([
  "$LOSERS is a memecoin. It has no intrinsic value, no cash flows, and no obligation to anyone.",
  "Smart contracts may contain bugs even when verified. Audit work is community-funded.",
  "Monad is a young chain. Network instability, reorgs, or RPC outages may affect transactions.",
  "Liquidity is shallow. Slippage on large trades will be material.",
  "Past performance, especially of memecoins, is not indicative of future performance. " +
    "Most participants in this asset class lose money. That is, in fact, the point of the name.",
]);

doc.moveDown(2);
doc.fillColor(RED).font("Helvetica-Bold").fontSize(10).text(
  "Nothing in this document is financial, investment, legal, or tax advice. Do not buy $LOSERS with money you cannot " +
  "afford to lose. Seriously.",
  { align: "left", lineGap: 2 }
);

// --- Footer page numbers --------------------------------------------------
const range = doc.bufferedPageRange();
for (let i = 0; i < range.count; i++) {
  doc.switchToPage(i);
  const w = doc.page.width;
  const h = doc.page.height;
  doc.fillColor(MUTED).font("Helvetica").fontSize(8)
    .text(`$LOSERS Whitepaper v1.0`, 72, h - 50, { lineBreak: false })
    .text(`${i + 1} / ${range.count}`, w - 100, h - 50, { width: 50, align: "right", lineBreak: false });
}

doc.end();
console.log(`Wrote ${OUT_PATH}`);
