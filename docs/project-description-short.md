# Crier

**Every call gets a receipt, and its own market.**

Crier turns a crypto price call into a live prediction market on Solana. A caller posts "SOL below $50 by Friday 4pm ET", followers Back it or Fade it with one tap, and Pyth settles it on-chain with no one able to override the result. The caller earns from every trade and builds a record that can't be deleted.

## Talk is free

Thousands of price calls go out daily on X and in Telegram signal groups, many behind paid VIP access. None can be verified: screenshots get faked, wrong calls disappear, and win rates are self-reported. Honest callers can't prove their edge, and followers can only argue in the replies or trade the asset with leverage.

## How it works

**Call.** A caller picks SOL or BTC, Above or Below, a target and an expiry, and signs once. That creates a pm-AMM market at fair opening odds, records the Pyth price, and locks the terms on-chain.

**Back or Fade.** A follower opens the link, sees the live Pyth price against the target, and buys YES or NO for $1, $5 or $20. Max loss is the stake: no leverage, no liquidation. They can sell any time before expiry.

**Settle.** After the deadline, anyone can press Resolve. Winners claim 1 mUSDC per winning token.

## Nobody decides the winner

Crier's program, not the caller, owns each market through a per-caller PDA. Its `resolve_call` accepts no outcome from the caller: it reads Pyth's sponsored price account at an address pinned in config, requires full verification and a publish time inside a short window after the deadline (75 s for SOL, 150 s for BTC), and a tie goes to NO. No Hermes, no API key, no permission. If no price lands, the call is settled by an admin after 24 hours, labelled publicly and left out of the caller's record.

## Callers get paid

pm-AMM charges 2% per swap: half to its DAO, half to the market authority, which is the caller's PDA. So every call pays its caller 1% of its volume. Their profile tracks calls won and lost on-chain, and the leaderboard ranks callers by calls that hit.

## The social layer

- **Skin in the game:** a caller can lock mUSDC on their own call; it comes back on a hit and goes to the treasury on a miss.
- **Copy-back vaults:** a follower funds a vault per caller (amount per call, max open, Back or Fade) and it trades each new call on pm-AMM by itself through a program PDA. Withdraw any time.
- **Follow, thesis and takes, edge and contrarian scores, ladders, a portfolio with Claim all, and a weekly season.**

## How Crier makes money

Two streams are live: a 20% treasury share of caller fees (0.2% of volume, tunable in config), and house calls posted by Crier's keeper, whose full caller fee goes to Crier.

## Under a minute from link to trade

- An instant browser wallet with 1,000 test mUSDC; Solflare, Phantom and Backpack also connect.
- A relayer pays the network fee and market rent, so a caller needs almost no SOL; they only seed the market with mUSDC liquidity (min 50), which they collect after settlement.
- An OG share card per call, a Solflare deeplink for mobile, and Phoenix's perp mark price with a "Trade on Phoenix" hand-off.

## Under the hood

- One atomic transaction creates the ATA, calls `create_call` (CPI into pm-AMM) and deposits liquidity, so a call never exists without liquidity.
- Opening odds come from Pyth spot, target, time and volatility, checked on-chain so the first LP can't be drained.
- The relayer co-signs only an allowlist of four instructions, simulates first and rate-limits.
- Quotes replay pm-AMM's accrual, which the plain SDK recipe can miss by about 31% on quiet markets.
- Tested with LiteSVM, Vitest and Playwright.

## Why pm-AMM and Solana

A caller's market may only draw a few dozen traders. Order books stay empty and LMSR needs subsidies, while pm-AMM is designed for binaries on price at time T and has liquidity from the first second. Solana makes one market per call cheap, Pyth price accounts are readable on-chain, and Solflare opens a link straight to a signable page.

Pyth resolvers are common on pm-AMM devnet (about 2,700 price markets of 8,274 as of Dec 5, 2026), but none we sampled belonged to a person. Crier's edge is the social layer: one call, one caller, their fees, their record.

## What is live

On Solana devnet: program `H4LQaHTtecbi9vJ5MCuEb4ZKJqfZFcsKGsP9utXgSd8r` on pm-AMM, a web app with feed, call pages, the make-a-call flow, profiles, stake and copy vaults, leaderboard, portfolio and a public stats page, plus a relayer and a keeper that resolves calls and cranks the vaults. SOL and BTC markets. Built on open-source pm-AMM, `@pm-amm/sdk` and its burner kit.

## What comes next

**Product:** X handle linking, a Telegram bot that turns posts into markets, stocks and gold via Pyth, Phoenix order routing (the hedge size is already shown), caller liquidity vaults, and mainnet only after legal advice, with geofencing.

**Revenue:** Caller Pro subscriptions for signal-group admins, a reputation API and embeddable caller score, and perp referrals. We built the record first on purpose: none of these sell until callers have history to show.

*Live on Solana devnet today with test funds. Mainnet is next: pm-AMM and Pyth already run there, so Crier ships the same code, with geofencing, once legal review is done.*
