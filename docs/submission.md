# Submission kit

Everything needed to submit Crier and record the demo. Numbers marked _update_ must be refreshed from https://crier-sol.vercel.app/stats right before submitting.

- Live app (devnet): https://crier-sol.vercel.app
- Repo: https://github.com/dharumahendra/crier
- Video: _link after upload_
- Tracks: Main track; Bounty "Best use of the pm-AMM" (PREDICTSpark)

## One-liner

Every crypto price call becomes its own prediction market: followers back it or fade it, Pyth settles it on-chain, and the caller earns from the flow.

## Short description (≤ 280 chars)

Crier turns a price call like "SOL above $60 by 4pm" into its own pm-AMM market on Solana. Followers Back or Fade from a shared link in under 60 seconds, the Pyth price account settles it permissionlessly, and the caller earns 1% of volume plus a public on-chain record.

## Problem

Crypto Twitter and Telegram run on price calls, and nobody keeps score. Callers get attention whether they are right or wrong. Followers who agree or disagree have no way to put a number on it, and there is no honest record of who is actually good.

## Solution

Each call is a market of its own:

- **Market:** a pm-AMM pool per call. Back buys YES, Fade buys NO, and the odds are the crowd's live view of the call.
- **Income:** Crier's program is the pm-AMM `market.authority` through a PDA per caller, so the 1% creator fee on every trade goes to the caller (80%, with 20% to a treasury).
- **Record:** hits and misses are written by the program when Pyth settles the call. Calls that miss the price window are settled by an admin, labelled publicly, and not counted on the record.

Distribution is a link: anyone who opens it gets a funded devnet test wallet and can trade without installing anything, or connect Solflare, Phantom or Backpack.

## How it uses pm-AMM (bounty)

- pm-AMM is the core of the product. Every call is created by CPI to `initialize_market` plus `deposit_liquidity` in one transaction from the Crier program. Every Back, Fade and sell is a pm-AMM `swap`, and every payout is `claim_winnings` / `claim_lp_residuals`.
- The caller PDA is `market.authority`. Only the program can resolve, and only from a Pyth price published inside `[end_ts, end_ts + max_publish_delay]`, so no one can submit an outcome.
- Quotes mirror pm-AMM's accrual (`compute_accrual`). Reserves are stored as of `last_accrual_ts`, and the naive SDK recipe drifts by up to about 31% on idle markets; Crier's `quoteBuy` matches devnet simulations.
- Sells are quoted by simulating the swap, because the SDK's estimator is USDC-in only.
- On-chain traction (devnet, _update_ from https://crier-sol.vercel.app/stats): **_N_ independent trades from _N_ wallets** (plus _N_ trades by the Crier team and by callers on their own calls, labelled). Every trade is listed on `/stats` with its explorer link and downloadable as JSON from `/api/stats/trades`, with the team's wallets named, so the numbers can be checked against the chain.

## Why Solana

- A new market per call is only practical when creating one costs cents. Crier creates the mint pair, vault, metadata and liquidity deposit in a single transaction (about 1.1 KB of 1,232 bytes, 0.8–0.9M CU), paid by a relayer.
- Trades confirm fast enough to feel like a like button. Measured on production from a phone: click to confirmed **p50 0.99 s**, p95 3.56 s over 20 trades.
- Pyth publishes signed prices into Solana accounts that a program reads directly, so settlement needs no oracle committee, no off-chain resolver and no API key.
- Wallets like Solflare open links in their in-app browser, which makes a shared call link a complete onboarding flow.

## What was built during the hackathon

- Anchor program `crier`: create, resolve from Pyth, withdraw fees, caller profiles, stale path. Tested with LiteSVM. Deployed to devnet as SBPFv3.
- Next.js app: feed, call page with live Pyth chart, Back/Fade/sell/claim, call creation through an allowlisted relayer, caller profiles, leaderboard, traction page, share cards, Solflare deeplink, Phoenix context.
- Keeper: resolves calls as soon as Pyth publishes inside the window, marks stale calls, posts house calls every 3 hours.
- Shared core package: transaction builders, accrual-aware quotes, decoders, relayer allowlist, trade parser.
- Measured performance (production, throttled phone): call page LCP median 1.07 s; brand-new visitor to usable trade button median 8.3 s.

Open source used, disclosed in the README: pm-AMM program and `@pm-amm/sdk`, the pm-AMM burner wallet kit (adapted), Pyth receiver accounts, Anchor, wallet adapter, Lightweight Charts, Next.js.

## Limits (honest)

- Devnet only, test tokens. Binary payouts on prices resemble binary options. A mainnet version needs legal advice, geofencing and licensing.
- Assets: SOL and BTC only, the devnet sponsor feeds that update often enough.
- Calls that miss the Pyth window need an admin settlement, which is logged publicly in `docs/stale-log.md`.

## Sponsors

pm-AMM (core), Pyth (settlement), Solflare (wallet + in-app browser deeplink), Phoenix (perp mark price, open interest and a clearly labelled "trade perps" link), Helius (RPC).

---

## Demo video script (≤ 3:00)

Record on the phone (Solflare browser) and the desktop. Keep the devnet banner visible.

| Time | Screen | Say |
|---|---|---|
| 0:00–0:15 | X/Telegram post with a Crier share card | "Crypto runs on price calls, and nobody keeps score. Crier turns every call into its own market." |
| 0:15–0:40 | Desktop: `/new`. Pick SOL, "above", the suggested target, 4 hours. Publish. | "I make a call. One transaction creates a pm-AMM market for it. A relayer pays the rent, and I seed the liquidity." |
| 0:40–1:10 | Phone: open the link in Solflare. The wallet funds itself. Tap Fade 5. Confirm. | "A follower opens my link. No install, no faucet hunting. They fade me in a few seconds." |
| 1:10–1:30 | Call page: odds bar moves, Pyth line, Phoenix mark, share bar | "The odds are the crowd's view of my call. The dark line is the Pyth account that will settle it." |
| 1:30–2:00 | A call that just ended: keeper resolves it, "Call hit/missed", then Claim | "When time is up, the keeper settles it from Pyth within seconds. Anyone can, it's permissionless. Winners claim." |
| 2:00–2:25 | `/u/<me>`: record, fees, Withdraw. Then `/callers` | "Every trade paid me 1%. My record is written by the program, so followers know who to trust." |
| 2:25–2:50 | `/stats`, then Solana Explorer showing a swap and a resolve | "Everything here is on-chain: calls, trades, volume, fees, all on pm-AMM." |
| 2:50–3:00 | Logo + URL | "Crier. Back it or fade it. crier-sol.vercel.app" |

## Posts to share (copy and edit)

**X (English)**

> I just made a call on Crier: SOL above $X by 4pm NY.
> Think I'm wrong? Fade me. It's a real on-chain market (Solana devnet, test money, no install).
> [link]

**Telegram / Discord (English)**

> Built for the Solana Perps & Prediction Markets hackathon: every price call becomes its own prediction market. Open this on your phone and back or fade my call with test dollars. Takes under a minute, no wallet needed. Tell me what confused you 🙏
> [link]

**Telegram / Discord (Bahasa Indonesia)**

> Lagi ikut hackathon Solana: setiap call harga jadi prediction market sendiri. Buka link ini di HP, terus Back (setuju) atau Fade (nggak setuju) call-ku pakai dolar test. Kurang dari 1 menit, nggak perlu install wallet. Kalau ada yang bingung, kabari ya 🙏
> [link]
