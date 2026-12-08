# Crier: Pitch Video Script (max 4 min)

Narration is in English for the international judges. Part A is clean text to paste into ElevenLabs. Part B is the shot list for recording and editing. Part C maps every use case to the moment that shows it.

---

## Part A. Voice-over (copy into ElevenLabs)

About 640 words, roughly 4:20 at a relaxed pace, so it **must be cut** to fit 4 minutes: use the cut order in the production notes. Blank lines mark pauses and scene changes. Paragraph 16 needs real numbers from `/stats` on recording day; delete it if there is nothing worth saying.

```
Monday, a caller with twenty thousand followers posts: "SOL under fifty by Friday." Friday comes, SOL is at sixty-two. And the post? Deleted. Nobody can prove it was ever wrong.

This happens every day on X and Telegram. Callers can't prove when they're right, so the only way they get paid is selling VIP groups. Followers can't tell who's honest. And if you think a call is wrong, all you can do is argue in the replies.

Crier turns every call into its own prediction market on Solana. Believe the call? Back it. Think it's wrong? Fade it. Pyth settles it on-chain, the caller earns from every trade, and their record can never be deleted.

Here's one call, from post to payout, live on devnet.

I'm the caller. No wallet to install: an instant wallet opens in the browser with test funds, or I connect Solflare or Phantom. I pick SOL, below, fifty dollars, and an expiry. Targets too far from the live price are refused. I seed the market with fifty test dollars, which I get back after settlement, and Crier shows fair opening odds from the live Pyth price.

One signature. Crier's program creates a pm-AMM market for this call and locks the target and deadline on-chain. Crier's relayer pays the rent, so the caller needs almost no SOL.

Every call gets a share card. I post it to X or my Telegram channel. On a phone, the link opens straight inside Solflare.

A follower taps the link and sees the live Pyth price against the target, the odds, and the clock. They believe the call, so they Back it for five dollars. One tap, one signature. Five dollars is the most they can lose. No leverage, no liquidation.

A skeptic thinks the caller is wrong. Instead of arguing in the replies, they Fade it. Every trade moves the odds, so the price becomes the crowd's live verdict on the call. Anyone can sell before expiry.

At expiry, Crier's program reads a Pyth price published in a short window right after the deadline, straight from the chain. Crier's keeper usually does it within minutes, but anyone can press Resolve. No admin picks the winner, and the caller can't change it. If the feed misses the window, anyone can settle it later from the first Pyth price after the deadline, proven on-chain.

Winners claim one mUSDC per winning token.

Back to the caller. Every trade paid them one percent of volume, including the trades that bet against them. Their profile shows the fees to withdraw, the liquidity to collect, and a record of hits and misses written on-chain. Deleting a bad call isn't an option anymore.

A caller who means it can stake on their own call. The program holds the stake: it comes back on a hit, and it's gone on a miss.

And if you trust a caller, you don't have to watch them. Fund a copy vault, choose Back or Fade and how much per call, and every new call they post is traded for you on pm-AMM, by the program, with winnings flowing back to the vault.

Followers browse live calls, rank callers by their edge over the market's own odds, and see every trade on the public stats page. Want real exposure? One click opens the same asset's perp on Phoenix.

So far, [N] wallets have made [M] trades on [K] calls, all on devnet.

This only works on Solana. Each call is a full market, created in one transaction with a network fee of a fraction of a cent. Pyth prices live on-chain, so settlement needs no trusted party. And pm-AMM gives every market liquidity from the first second, even when only five people care about it.

Crier. Make the call. Let them back it, or fade it.

Devnet only. Test funds. Built on pm-AMM, Pyth, and Solflare.
```

---

## Part B. Shot list

### 1. Hook and problem (0:00–0:40)

| Time | Screen | VO |
|---|---|---|
| 0:00 | Mock post from a **clearly fictional** account (made-up handle and avatar, never a real caller): "SOL under $50 by Friday". Cut to a calendar flipping to Friday, SOL $62 on a chart, then the post fades to "This post was deleted" | Paragraph 1 |
| 0:12 | Fast montage: "VIP group: $99/month", a reply-guy argument thread, a "proof" screenshot with a big "?" | Paragraph 2 |
| 0:27 | Landing page, animation "Call it · Back it · Fade it · Settled by Pyth" | Paragraph 3 |
| 0:38 | Transition to demo | Paragraph 4 |

### 2. Demo (0:40–3:15)

| # | Time | Screen | VO |
|---|---|---|---|
| 1 | 0:40–1:10 | Click "Make a call". Wallet chip shows the instant wallet with test mUSDC. Fill form: SOL · Below · $50 · expiry · liquidity 50. Briefly type an absurd target to show "within ±50%", then fix it. Zoom on opening odds. Click "Sign & publish call", call page appears | Paragraphs 5–6 |
| 2 | 1:10–1:22 | Share card (OG), "Post on X", card preview in X/Telegram, "Open in Solflare" | Paragraph 7 |
| 3 | 1:22–1:45 | **Solflare mobile recording.** Open link, call page, Pyth chart vs target. Pick $5, "Back for $5", approve in Solflare, "Backed for $5" | Paragraph 8 |
| 4 | 1:45–2:05 | Desktop, second wallet: Fade $5, odds bar shifts. "Your position", "Sell now" | Paragraph 9 |
| 5 | 2:05–2:30 | A call past expiry: "Awaiting settlement", "Resolve now", "Settled from Pyth". Then flash a stale call on a profile's Stale tab for the last sentence | Paragraph 10 |
| 6 | 2:30–2:38 | Click "Claim", balance goes up | Paragraph 11 |
| 7 | 2:38–2:58 | Caller profile `/u/...`: hit/miss record, fees, "Withdraw", "Liquidity to collect" | Paragraph 12 |
| 8 | 2:58–3:08 | Call page right after creating: "Stake on your call" box, stake 10 mUSDC, badge "10 mUSDC staked" | Paragraph 13 |
| 9 | 3:08–3:22 | Caller profile: copy panel, Back 1 mUSDC per call, deposit, "Copying". Then `/me` showing the vault | Paragraph 14 |
| 10 | 3:22–3:32 | Home feed, `/callers` sorted by edge, `/stats`, "Trade SOL perps on Phoenix" | Paragraph 15 |

### 3. Traction, why Solana, close (3:15–3:55)

| Screen | VO |
|---|---|
| `/stats` headline numbers, burner and connected wallets shown separately | Paragraph 16 |
| Simple diagram: Call → pm-AMM market → Pyth → caller fee | Paragraph 17 |
| Crier logo, URL, GitHub | Paragraph 18 |
| Small text on screen | Paragraph 19 |

---

## Part C. Use case coverage

| Actor | Use case | Spec | Paragraph / segment |
|---|---|---|---|
| Caller | Start with no wallet install, or connect Solflare/Phantom | FR-20, 21 | P5 · seg 1 |
| Caller | Create a call in one signature, guarded target, seeded liquidity | US-01, FR-05, 26 | P5–6 · seg 1 |
| Caller | Share a tradable link with a preview card, opens in Solflare | US-02, FR-32, 33 | P7 · seg 2 |
| Caller | See and withdraw creator fees | US-03, FR-29 | P12 · seg 7 |
| Caller | On-chain hit/miss record on a public profile | US-04, FR-10 | P12 · seg 7 |
| Caller | Collect leftover liquidity after settlement | FR-28 | P5, P12 · seg 7 |
| Follower | Back for $5 in a couple of taps, no wallet install | US-05, FR-24 | P8 · seg 3 |
| Follower | Live Pyth price vs target, odds, time left | US-06, FR-23 | P8 · seg 3 |
| Skeptic | Fade a call instead of arguing in replies | FR-24 | P9 · seg 4 |
| Follower | Sell before expiry | US-07, FR-25 | P9 · seg 4 |
| Anyone / keeper | Resolve permissionlessly from on-chain Pyth | US-09, FR-08, 27, 53 | P10 · seg 5 |
| System | Stale path: no price in window, never counts toward the record | FR-16 | P10 · seg 5 |
| Follower | Claim winnings | US-08, FR-28 | P11 · seg 6 |
| Visitor | Browse the feed, filter by asset or ending soon | FR-22 | P13 · seg 8 |
| Caller | Stake on their own call | B1 | P13 · seg 8 |
| Follower | Copy a caller automatically with a vault | D2 | P14 · seg 9 |
| Visitor | Rank callers on the leaderboard by edge | US-11, FR-30, B5 | P15 · seg 10 |
| Visitor | Public traction stats | FR-31 | P15–16 · seg 10 |
| Follower | Open the same asset's perp on Phoenix | US-10, FR-34, 35 | P15 · seg 10 |

Left out on purpose: admin config and the relayer's allowlist and rate limits (not user-facing; covered in the README), and house calls (visible on screen as "Crier house", not worth airtime).

---

## Production notes

- **Prepare a call early.** Minimum expiry is 15 minutes. Create one SOL call about 20 minutes before recording, with a Back trade already placed from the wallet that will claim, for segments 5–6. Segment 1 can use a fresh call and be cut in editing.
- **Beat the keeper for segment 5.** The keeper resolves a call within minutes of expiry, after which "Resolve now" is gone. Record the button within the first minute after expiry, or fall back to showing a call the keeper already settled (that matches the "keeper usually does it" line).
- **Solflare footage you need to record:** (a) open the call link from X/Telegram on your phone and see it open in Solflare's browser, (b) tap Back $5, Solflare approve screen, confirmation. Raw ~40 s, trim to ~25 s.
- **Caller profile (segment 7):** use a caller with at least one resolved call, fees above zero, and ideally "Liquidity to collect" showing, so the numbers are not empty.
- **Hook visuals:** the opening post must be visibly fictional. No real caller's name, handle, avatar or screenshot.
- **Traction numbers (paragraph 14):** take them from `/stats` on recording day. Never round up or invent. If they are small, drop the paragraph rather than show weak numbers.
- **If over 4 minutes, cut in this order:** the stale sentence in paragraph 10, "Anyone can sell before expiry" with the Sell now shot, the Phoenix sentence, then the feed/leaderboard sentence. Keep hook, Back, Fade, Resolve, Claim, the caller's profile, stake and copy vault: they are the story (the last two are what no other pm-AMM resolver has).
- **Stake and copy shots (segments 8–9):** the stake box only shows to the caller, within 10 minutes of creating the call; record it right after segment 1. Copy needs a caller other than the recording wallet; "Crier house" works.
- **Must stay visible:** devnet banner in the UI and the devnet disclaimer at the end.
- **ElevenLabs tip:** generate per paragraph, not in one block, so you can retime each clip against the footage.
