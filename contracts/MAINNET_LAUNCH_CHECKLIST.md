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

## Before you start (the one real blocker)

- [ ] **Confirm Sablier exists on Monad mainnet.** As of today, Sablier is **not**
      live on Monad mainnet. You have two options, and you must pick one before
      anything below will work:
  - **Wait** for Sablier to officially launch on Monad mainnet, then use their
    official address, **or**
  - **Self-deploy** Sablier's official code to mainnet yourself (a separate,
    deliberate decision — costs gas and means you're running it).
- [ ] You know the **mainnet Sablier address** and its **version** (the version
      changes a small fee detail — the team can handle it, just tell them which).
- [ ] Your **team wallet** has enough MON (for gas) and enough $LOSERS (your full
      rewards budget to be streamed).

If you can't check the first box, stop — there's nothing to "find" or fund yet.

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
