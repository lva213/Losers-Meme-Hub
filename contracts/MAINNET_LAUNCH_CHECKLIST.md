# $LOSERS Rewards — Mainnet Launch Checklist (Plain English)

A no-jargon, day-of checklist for turning on auto-funded staking rewards on Monad
**mainnet**. Do the steps in order, top to bottom. Don't skip the "before you start"
section.

> Technical companion: `STREAMER_RUNBOOK.md` has the exact commands for each step.
> This page is the "why / what" overview; that one is the "how".

---

## What this whole thing does (in one breath)

Money (your $LOSERS rewards budget) drips out of your team wallet through a service
called **Sablier**, lands in a small middleman contract we call the **streamer**, and
the streamer automatically pushes it into the **staking rewards pool** so holders keep
earning — without anyone having to press a button every day. A small robot (the
**keeper**) gives it a nudge on a schedule.

---

## Before you start

- [x] **Sablier is live on Monad mainnet.** ✅ Confirmed (checked on-chain
      2026-06-02). The official Sablier Flow contract is:
      `0x95004df5abe86a246664d8f5fb2683f24df768d1` (version **v3.0**, chain ID 143).
      You don't have to deploy anything Sablier-related yourself — just use this
      address. **No more blocker.**
- [ ] Your **team wallet** has enough MON (for gas) and enough $LOSERS (your full
      rewards budget to be streamed).
- [ ] A little **extra MON in the streamer** (or a small per-poke fee set) — this
      Sablier version charges a tiny native fee to release funds, so the keeper
      needs a bit of MON to cover it. (The team handles this in setup; just know
      it's needed so funds actually flow.)

---

## Launch day — the 5 steps

### 1. Put up the middleman (the "streamer")

Deploy the streamer contract.

- ✅ You get back: a **streamer address** (write it down).

### 2. Create the stream

Set up a Sablier stream that pays **into the streamer address from step 1**:

- Paid by: your **team wallet**
- Token: **$LOSERS**
- Rate: your rewards budget ÷ how long you want it to last
- ✅ You get back: a **stream ID** (just a number — write it down).

### 3. Tell the website the number

Save the **stream ID** (and streamer address) into the site's settings.

- ✅ Result: the **"View stream" button on the site now links straight to your
  Sablier stream automatically.** This is how you and holders "find" it — you don't
  build any link by hand.

### 4. Hand over the rewards keys

Give the streamer control of the staking rewards so it's allowed to top up the pool.

- ✅ There's an escape hatch to take control back if you ever need it.

### 5. Turn on the robot (the "keeper") and watch it work

Switch on the keeper so it nudges the streamer on a schedule.

- ✅ **Proof it worked:** the staking **reward pool balance goes up**, and the
  streamer holds **0 $LOSERS** afterward (it forwards everything, keeps nothing).

---

## "How do I find the stream?" — short answer

You don't go hunting for it. **You create it (step 2)**, and the instant you save its
ID into the site (step 3), the **"View stream"** link points right at it.

Until a stream exists on mainnet, that link safely falls back to the contract's
explorer page — so the button **never breaks**, it just shows the contract instead.

---

## Good things to know

- **The stream can be paused.** Because your team wallet is the sender, you (or
  whoever holds it) can pause or top up the stream. "Auto-funded" is **not** the same
  as "locked forever" — be honest with holders about that.
- **Rewards can't be siphoned.** Tokens that enter the streamer can **only** go one
  direction — into the staking pool. They can't be rescued out to a wallet. That's by
  design; keep it that way.
- **It was already rehearsed.** This exact sequence was run successfully on Monad's
  test network against a real Sablier stream — the rewards pool grew as expected. So
  the mechanics are proven; mainnet is just the same dance with real money.

---

## Write these down on the day (for your records)

- Streamer address: `____________________`
- Stream ID: `____________________`
- Ownership-transfer transaction: `____________________`
- Sablier mainnet address + version used: `____________________`

---

## Optional add-on: auto-fund LOCKER rewards too (a second, separate stream)

The Locker (where projects lock tokens and earn $LOSERS) has its own little rewards
pot. You can keep it topped up the **exact same way** — with its **own** Sablier
stream and its **own** middleman, completely separate from staking. Staking is left
untouched.

It's the same 5-step dance as above, just pointed at the Locker:

1. **Put up a second middleman** — the "locker streamer".
   - You get back: a **locker-streamer address**.
2. **Create a second stream** that pays **into the locker-streamer address**, in
   $LOSERS, at whatever rate you want the locker rewards to drip.
   - You get back: a second **stream ID**.
3. **Point the locker streamer at that stream ID.**
4. **Hand the Locker's keys to the locker streamer** (same escape hatch applies — you
   can take control back anytime).
5. **Nudge it** (the keeper can poke this one too).

**Proof it worked:** the Locker's reward reserve goes up, and the locker streamer
holds **0 $LOSERS** afterward.

Why a _second_ stream instead of splitting the first? It keeps the two reward systems
fully independent — a problem with one can never affect the other, and you can dial
each budget up or down on Sablier without touching any contract. Same safety rule
holds: tokens entering the locker streamer can **only** go into the Locker's reward
reserve — they can't be siphoned to a wallet.

> Exact commands live in `STREAMER_RUNBOOK.md` (look for the "Locker reward streamer"
> section). Currently the locker streamer is **built and tested but not yet deployed** —
> deploy it only when you want to start auto-funding locker rewards.

### Locker add-on — write these down (if/when you do it)

- Locker-streamer address: `____________________`
- Locker stream ID: `____________________`
- Locker ownership-transfer transaction: `____________________`
