# Crier

**Every call gets a receipt, and its own market.**

Crier turns a crypto price call into a live prediction market on Solana. A caller posts "SOL below $50 by Friday 4pm ET", and followers Back it or Fade it with one tap. Pyth settles the call from on-chain data, nobody can override the result, and the caller earns from every trade and builds a record that can't be deleted.

## Talk is free

Thousands of price calls go out every day on X and in Telegram signal groups, and many of them sit behind paid VIP subscriptions. You can't verify any of them. Screenshots get faked, wrong calls disappear, and win rates are whatever the caller says they are. Trackers like signaltrack.io show that people want proof, but they scrape posts after the fact.

Both sides lose. An honest caller can't prove their edge or earn from it except by selling access. A follower who doubts a call can only argue in the replies. A follower who believes one has to go trade the asset itself, with leverage and liquidation risk.

The timing matters too. Kalshi cut DFlow's API access on July 3, 2026, and prediction markets in Solflare went dark with it. A market that lives in a Solana program can't be switched off by an upstream API.

## What Crier does

Three roles, one market per call:

**Call.** A caller picks SOL or BTC, Above or Below, a target and an expiry, and signs once. That transaction creates a pm-AMM market, records the Pyth price at the moment of the call, and locks the target and deadline on-chain. The market opens at fair odds, not 50/50.

**Back or Fade.** A follower opens the link from X or Telegram, sees the live Pyth price against the target, and buys YES (Back) or NO (Fade) for $1, $5 or $20. The most they can lose is what they put in: no leverage, no margin, no liquidation. They can sell any time before expiry at the live price.

**Settle.** After the deadline, Crier's keeper posts the first Pyth price published at or after it. Crier's program checks that it really is the first one, picks the winner, and settles the market. Winners claim 1 mUSDC per winning token.

## Who decides the winner

Nobody does, and that includes Crier.

The caller never owns their market. Crier's program does, through a per-caller PDA, so the only way a market can resolve is through Crier's `resolve_call_exact`, and that instruction accepts no outcome from whoever calls it. It works the outcome out itself from a signed Pyth price update:

- The update must be fully verified by Pyth's receiver program on Solana, for the feed pinned to that asset in Crier's config.
- It must be the first price at or after the deadline: published at or after it, while the price before it was published earlier. Exactly one update qualifies, so whoever resolves can't wait around for a better price.
- YES wins if the price is past the target in the called direction. A tie goes to NO.

Crier's keeper fetches that update from Pyth and settles each call within about a minute of its deadline. The instruction needs no permission: anyone holding the same signed update gets the same result. There is no admin override. The instruction that once let an admin settle a missed call has been removed from the program, and the few calls settled that way before are labelled and left out of callers' records.

## How the caller gets paid

pm-AMM charges 2% on the USDC side of every swap. Half goes to the pm-AMM DAO, and half goes to the market's authority, which is the caller's PDA. So **every call pays its caller 1% of its trading volume**, automatically, with nobody in between. When the caller withdraws, 80% goes to them and 20% to Crier's treasury.

The same PDA keeps the caller's on-chain profile: calls made, won and lost, open calls and fees withdrawn. The leaderboard ranks callers by calls that hit, read straight from the chain. A caller can't delete a miss, and since every trade is on-chain, a caller who trades against their own call can be seen by anyone.

## The social layer

A market alone is a resolver. What makes Crier a product is the person behind each call:

- **Skin in the game.** A caller can lock mUSDC on their own call while it is young: the first 10 minutes, or the first quarter of a short call, so nobody stakes once the answer is in sight. If the call hits, the stake comes back. If it misses, the stake goes to the treasury. The program holds the stake; nobody can move it early, and it waits for the real outcome even if settlement runs late.
- **Copy-back vaults.** A follower funds a vault for a caller they trust, with simple rules: how much per call, how many open at once, Back or Fade. When that caller posts, Crier's keeper places the vault's trade on pm-AMM through a program PDA. Only the keeper or the follower can trigger it, with a minimum output taken from a live quote and a floor the program enforces itself, so nobody can sandwich the copy. Winnings flow back into the vault, and the follower can pause or withdraw at any time.
- **Follow, thesis and takes.** Follow callers to filter the board, read the caller's reasoning on each call, and reply with a short take. Only wallets holding a position can report a take, one signed report each, so a take can't be buried by bots.
- **Scores beyond hit rate.** Edge measures how much more often a caller is right than the market expected when each call opened; the contrarian score counts calls that hit while the market gave them under 50%. A record card image is ready to share.
- **Ladders, portfolio, season.** One form posts 2–4 calls at different targets. `/me` shows every position, P&L, and a one-tap Claim all. A weekly season ranks callers.

## How Crier makes money

Crier earns only when its callers do. Two revenue streams are live today:

- **Treasury share.** When a caller withdraws, 20% of their fees go to Crier's treasury, which works out to 0.2% of all volume on Crier markets. The split is a config parameter, so it can be tuned without redeploying.
- **House calls.** Crier's keeper posts its own SOL and BTC calls so the board is never empty, and the whole caller fee on those markets goes to Crier.

The bigger revenue comes once the record exists (see *What comes next*).

## Built so a stranger trades in under a minute

Our product metric is seconds from clicking a link to the first trade, with a target under 60.

- **No install.** The first tap opens an instant wallet in the browser, funded with 1,000 test mUSDC from the pm-AMM faucet (or 100 from Crier's own stock when the shared faucet hits its daily cap) and a little devnet SOL. Solflare, Phantom and Backpack connect too.
- **Trade from the front page.** The landing board shows live calls with their Back/Fade split, and Back or Fade on any row opens the call with that side ready.
- **Calls cost the caller almost nothing.** Crier's relayer pays the network fee and the market's rent (about 0.05 SOL). The caller pays only the rent for their own liquidity position.
- **Share card on every call.** Each call gets an OG card that previews in X and Telegram, plus a one-tap "Post on X".
- **Opens inside Solflare.** On mobile, a Solflare deeplink opens the call straight in Solflare's browser, ready to sign.
- **Phoenix next to every call.** The call page shows Phoenix's mainnet perp mark price for context, and a "Trade SOL perps on Phoenix" button (behind a real-money warning) for anyone who wants real exposure.

## Under the hood

- **One atomic transaction per call.** Creating the authority's token account, `create_call` (which CPIs into pm-AMM `initialize_market`) and the caller's `deposit_liquidity` land together. A call never exists without liquidity, and the first swap already routes fees to the caller. The transaction takes about 1.1 KB of the 1,232-byte limit and 0.8 to 0.9M CU.
- **The PDA as market authority.** pm-AMM uses the market authority as signer and rent payer, so the caller PDA holds no data and is owned by the System Program. `create_call` tops it up with lamports and signs for it with `invoke_signed`. The CPI depth is crier → pm-AMM → Metaplex → System, inside the runtime limit.
- **Fair opening odds.** The opening price is Φ(d) from the Pyth spot price, the target, the time to expiry and a per-feed volatility. It's computed off-chain, and the program checks it: within 3% to 97%, and on the correct side of 50% for the direction. Arbitrageurs can't drain the opening LP.
- **Guardrails at creation.** Only allowlisted feeds, a Pyth price no older than 180 s, an expiry between 15 minutes and 30 days, a target within ±50% of spot, and at most 10 open calls per caller.
- **A relayer that can only do one thing.** It co-signs transactions made only of ComputeBudget, idempotent ATA creation, `crier::create_call` and `pm_amm::deposit_liquidity`. It presigns before the caller signs (so Solflare doesn't rewrite the transaction), re-checks everything, simulates before sending, and rate-limits per wallet, per IP and per day. Relayer and keeper keys live only in server environment variables.
- **Accurate quotes.** pm-AMM stores reserves as of the last accrual. Crier's quoter replays the accrual before pricing a swap, where the plain SDK recipe can be off by about 31% on a market that has been quiet for a while.
- **One price, one outcome.** Each Pyth update carries the publish time of the price before it, so the program can prove an update is the first after the deadline. An older path that accepted any sponsor-feed price within 75–150 s of the deadline is closed by a config flag, because a resolver could wait for a second price inside that window.
- **Read from the chain, in public.** The feed, profiles, leaderboard and the public stats page are built from on-chain accounts and transactions, cached on the server. An instant-wallet tag needs the wallet's own signature, so outside-trader counts can't be inflated by relabeling. Helius is the primary RPC, with failover to public devnet endpoints.
- **Vaults the program guards.** Caller stakes and copy-back vaults hold follower funds in PDAs. Each movement of funds has its own instruction and a LiteSVM test. Settling and returning stakes are permissionless cranks; copy trades run only from Crier's keeper or the follower.
- **Tested at every layer.** LiteSVM tests for the program, Vitest for the TypeScript packages, Playwright for end-to-end flows against the live app, and a devnet smoke test of the whole copy-and-stake lifecycle.

## Why pm-AMM, and why Solana

A caller's market might only interest a few dozen people. An order book would sit empty without a market maker. LMSR needs a subsidy per market. Constant-product pricing breaks near 0 and 1, and parimutuel has no live odds and no early exit. pm-AMM was designed for exactly this shape, a binary on price at time T. It has liquidity from the first second and loss to arbitrage spread evenly over the market's life, and the liquidity shrinks as the deadline approaches and the answer becomes clear.

Solana is what makes one market per call affordable. A complete market with its liquidity is created in one transaction: the network fee is a fraction of a cent, and the account rent (about 0.03 SOL, paid by Crier's relayer) is the only real cost. Pyth prices are verified on Solana by Pyth's receiver program, and each update records when the previous price was published, which is what lets a program prove it settled on the first price after the deadline. And wallets like Solflare can open a link straight to a signable page, which is how a call posted in Telegram becomes a trade.

## Why this isn't just another price resolver

We checked pm-AMM on devnet before building (Dec 5, 2026). Of 8,274 markets, about 2,700 were price markets, and 407 had another program's PDA as authority. Pyth resolvers are common. None of the markets we sampled were tied to a person. Crier's edge is the social layer: **one call belongs to one caller**, the fees go to that caller, and their record follows them.

## What is live

On Solana devnet now:

- Program `crier` at `H4LQaHTtecbi9vJ5MCuEb4ZKJqfZFcsKGsP9utXgSd8r`, built on pm-AMM `GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y`.
- Web app: a landing page with a live board you can Back or Fade from, a caller spotlight and a receipt of the latest settlement; live call feed and trade tape, call pages with the Pyth chart, Back, Fade, Sell and Claim, a make-a-call form (single or ladder), caller profiles with fee withdrawal, stake and copy vaults, a leaderboard, a weekly season, a portfolio with Claim all, and a public stats page.
- Relayer and keeper (settles every call from the first Pyth price after its deadline, places copy-vault trades, runs the stake and vault cranks, and posts scheduled house calls marked "House" so the board is never empty).
- SOL and BTC markets, the two feeds that publish reliably on devnet.
- Traction reported honestly: instant wallets, connected wallets and outside traders are counted separately, with the methodology published on the stats page.

Built on open source and disclosed in the repo: pm-AMM (`sparkfun-labs/pm-amm`), `@pm-amm/sdk` and the pm-AMM burner kit.

## What comes next

**Product**

- **Callers bring their identity:** link an X handle, and a Telegram bot that turns a posted call into a market.
- **More markets:** stocks and gold through Pyth, plus more crypto as feeds allow.
- **Deeper Phoenix integration:** today the call page sizes the perp that would hedge your position; next is placing that order from the page.
- **Caller liquidity vaults,** so followers can back a caller's markets as LPs, and a bonus for callers who hit, paid from forfeited stakes.
- **Mainnet,** after legal advice, with geofencing, a second oracle and a dispute window. Binary markets on price are regulated like binary options in many places, so Crier stays on devnet until that's settled.

**Revenue: selling the record**

Every resolved call adds to a verified history of who called what and how it ended. That history is what the next products sell:

- **Caller Pro:** a subscription for signal-group admins, with follower analytics, a verified badge, custom share cards, a Telegram bot and higher open-call limits. It's the VIP model callers already sell, now with proof behind it.
- **Reputation data:** an API and an embeddable caller score for signal platforms, KOL agencies, exchanges and trading bots.
- **Referrals:** perp hand-offs like "Trade on Phoenix" carry referral codes, so followers who want real exposure still earn Crier something.

We built the record first on purpose: a subscription or a data feed is worth nothing until there are callers with history to show.

*Live on Solana devnet today with test funds. Mainnet is next: pm-AMM and Pyth already run there, so Crier ships the same code, with geofencing, once legal review is done.*
