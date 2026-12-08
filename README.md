# Crier

**Every crypto price call becomes its own prediction market.**

Someone posts "SOL above $60 by 4pm Friday". On Crier that call is a [pm-AMM](https://github.com/sparkfun-labs/pm-amm) market of its own. Followers **Back** it (buy YES) or **Fade** it (buy NO). When time runs out, anyone can settle it with the first Pyth price published after the deadline, verified on Solana. The caller earns 1% of everything traded on their call, and the result goes on a public, on-chain record.

**Live (devnet): https://crier.trade**

> Solana **devnet** only. Test tokens (mUSDC), no real money. Built for the Solana Foundation *Perps and Prediction Markets* hackathon.

## Why

Crypto Twitter and Telegram run on price calls, and nobody keeps score. Callers get attention whether they are right or wrong, and followers have no way to put a number on their conviction. Crier turns each call into:

- **a market**: the crowd's odds on the call, live;
- **an income stream** for the caller: the pm-AMM creator fee goes to them, so good callers are paid for the flow they bring;
- **a record**: hits and misses are written by the program, not by the caller.

## How it works

```
caller ──/new──▶ relayer (pays rent) ──▶ crier::create_call ──CPI──▶ pm_amm::initialize_market
                                               │                       + deposit_liquidity (caller)
followers ──Back/Fade──▶ pm_amm::swap ─────────┘   2% fee: 1% pm-AMM DAO, 1% caller (via PDA)
anyone / keeper ──after end──▶ crier::resolve_call_exact ── verified Pyth PriceUpdateV2 ──CPI──▶ pm_amm::resolve_market
winners ──▶ pm_amm::claim_winnings        caller ──▶ crier::withdraw_fees (80% caller / 20% treasury)
```

- **Program `crier`** (Anchor, `programs/crier`): one PDA per caller is the pm-AMM `market.authority`, so only the program can resolve, and creator fees land in an account the program controls. Resolution uses `resolve_call_exact`: it takes a fully verified Pyth `PriceUpdateV2` posted through the Pyth Receiver (`rec5EKMGg6MxZYaMdyBfgwp4d5rB9T1VQH5pJv5LtFJ`) for the call's feed and accepts it only if `prev_publish_time < end_ts <= publish_time`, which exactly one price satisfies. Nobody can submit an outcome and there is no admin resolution. On devnet the config sets `exact_only`, which closes the older path that read the sponsor price account inside a short window after the deadline.
- **App** (`app/`, Next.js): burner wallet (no extension, funded on the first tap) or Solflare / Phantom / Backpack; Back / Fade / sell / claim; call creation through a relayer that signs only an allowlisted transaction shape; share cards; caller profiles; leaderboard; traction page from chain data.
- **Keeper** (`keeper/`): fetches the first Pyth update after each deadline from Pyth Benchmarks/Hermes, posts it through the Pyth Receiver and calls `resolve_call_exact` (anyone with a Pyth API key can do the same), posts a "house" call every few hours so there is always something live, and cranks the vaults (`copy_execute`, `copy_settle`, `settle_stake`). Resolution and settlement are permissionless. `copy_execute` is the one exception: only the keeper named in the config, or the vault's own follower, may run it, so nobody can wrap a copy between their own buy and sell.
- **Notifier** (`notifier/`, bot [@crier_trade_bot](https://t.me/crier_trade_bot)): Telegram cards for followed callers' new calls, calls ending, and settled RIGHT / WRONG with Claim now / Open call buttons; Mute 24h and Unlink from the chat. A wallet links with a signed one-time code from `/me`. It holds no Solana key.
- **Core** (`packages/core`): transaction builders, accrual-aware quotes (mirrors pm-AMM's `compute_accrual`), decoders, relayer allowlist, trade parser. Shared by app, keeper and scripts.

## The social layer

Resolving a market from Pyth is the easy part; the point of Crier is the person behind the call. On top of the market:

| Feature | What it does | Where |
|---|---|---|
| **Caller record and score** | Hits, misses, edge against the crowd's odds and a contrarian score, written from on-chain results only. A shareable record card image. | `/u/<caller>`, `/callers` |
| **Skin in the game** | The caller can lock mUSDC on their own call within 10 minutes of creating it (`crier::stake_on_call`). It comes back if the call hits; if it misses, it goes to the treasury. The keeper settles it permissionlessly. | call page |
| **Copy-back vaults** | A follower funds a vault per caller with rules `{amount per call, max open, back or fade}`. When that caller posts a call, the keeper runs `crier::copy_execute`, which swaps on pm-AMM with the vault's PDA as the trader. Winnings return to the vault on settle; the follower can pause or withdraw at any time. | caller profile, `/me` |
| **Follow** | Follow callers and filter the live board to them. | everywhere |
| **Thesis and takes** | The caller's reasoning, whose SHA-256 is signed into the call account at creation, so the text shown can be checked and never edited (the page shows "matches the on-chain hash"). Short signed replies from traders, labelled with the side they hold, with Agree / Disagree votes and Top / New / Backers / Faders tabs. | `/new`, call page |
| **Ladder calls** | One form posts 2–4 calls on the same asset and expiry at different targets, shown as a price ladder. | `/new` |
| **If you had copied** | Each profile simulates backing every call of that caller at its opening odds over 7d / 30d / all time, so a follower sees the record in mUSDC before opening a vault. | `/u/<caller>` |
| **Portfolio and Claim all** | Every position, P&L from cost basis, and one tap to claim every win, with a retry for any claim that fails. | `/me` |
| **Telegram alerts** | Linked from `/me`; cards with buttons for calls you hold or callers you follow. | `@crier_trade_bot` |
| **Recent trades and season** | The latest trades on each call; a weekly league for callers and traders with a test-mUSDC prize pool. | call page, `/season`, `/callers` |

## How the vaults work on-chain

```
caller ──stake_on_call──▶ stake PDA ["stake", call] ──after resolve──▶ settle_stake: hit → caller, miss → treasury
follower ──copy_open / copy_deposit──▶ vault PDA ["copy", follower, caller]
keeper ──copy_execute(call, min_output)──▶ trader PDA signs pm_amm::swap
                                           min_output = keeper's exact quote − 1%, never below opening price + 5%
keeper ──copy_settle──▶ pm_amm::claim_winnings into the vault; rent goes back to whoever paid it
follower ──copy_withdraw / copy_close──▶ mUSDC back to the follower
```

Funds held by the program only move along these paths, and every path has a LiteSVM test (`programs/crier/tests/stake.rs`, `copy.rs`). Copies run only inside the first 10 minutes of a call, so a vault cannot be used to trade on a call whose outcome is already clear.

## Why Solana

Every call is a new market: a mint pair, a vault, metadata and a liquidity deposit in **one transaction**, paid for by a relayer for a few cents of rent. Trades settle in under a second for a fraction of a cent, which is what makes a 5 mUSDC Back from a Telegram link feel instant. Pyth publishes signed prices into Solana accounts that a program can read directly, so settlement needs no oracle committee and no trusted resolver.

## Deployed (devnet)

| | Address |
|---|---|
| Crier program | [`H4LQaHTtecbi9vJ5MCuEb4ZKJqfZFcsKGsP9utXgSd8r`](https://explorer.solana.com/address/H4LQaHTtecbi9vJ5MCuEb4ZKJqfZFcsKGsP9utXgSd8r?cluster=devnet) |
| Config | `8XFkeHmvtPZWrUTXehnpkruQtSMaC2FGZiz6Z3dr79Qd` |
| pm-AMM | `GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y` |
| Pyth SOL/USD account | `7UVimffxr9ow1uXYxsr4LHAcV58mLzhmwaeKvJ1pjLiE` |
| Pyth BTC/USD account | `4cSM2e6rvbGQUFiJbqytoVMi5GgghSMr8LwVrT9VPSPo` |

Assets: SOL and BTC (the devnet sponsor feeds that update often enough for a live price on every page).

## Measured (production, 6 Dec 2026)

| | Profile | Result |
|---|---|---|
| Call page LCP | Pixel 7, 150 ms RTT, 1.6 Mbps, 4× CPU | median 1.07 s |
| Open a shared link with no wallet → trade button usable | same | median 8.3 s (includes devnet funding) |
| Click Back → confirmed (20 trades) | Pixel 7 | p50 0.99 s, p95 3.56 s |

Method: `app/e2e/perf.spec.ts`. UAT findings and fixes: [`docs/uat.md`](docs/uat.md). Live traction: [`/stats`](https://crier.trade/stats).

## Traction (devnet, 8 Dec 2026 15:10 UTC)

Counted from the chain by `scripts/traction.ts`: every successful pm-AMM swap on a market created by a Crier call.

| | Calls | Trades | Volume (mUSDC) | Traders |
|---|---|---|---|---|
| Everything | 124 (110 settled, 69 callers) | 166 | 1,673 | 58 |
| Excluding the Crier team's wallets | 55 callers | 110 | 1,452 | 45 |
| of which independent (not the caller on their own call) | | 43 | 1,157 | 19 |

"Crier team's wallets" are the 19 wallets in `BUILDER_WALLETS` (house caller, service and test wallets) (listed at [`/api/stats/trades`](https://crier.trade/api/stats/trades)). End-to-end test wallets were identified by their "E2E" thesis text; test wallets that never posted a thesis cannot be told apart from users, so the non-team numbers are an upper bound. Creator fees paid to callers so far: about 16.7 mUSDC.

## Next (not in this submission)

- **Stake bonus:** today a hit returns the stake and a miss forfeits it; paying a hit caller a bonus from the forfeited pool needs an economic design first.
- **Blinks:** Back/Fade straight from a post on X. The action endpoints are simple, but the public Blinks registry (dial.to) was unreachable during the hackathon, so it could not be demoed.
- **More assets** as devnet Pyth feeds update often enough; mainnet only with legal advice and geofencing.
- **More Telegram events:** copy filled / skipped and season reminders need event sources the notifier does not have yet.

## Sponsors and integrations

- **pm-AMM** (PREDICTSpark): every call is a pm-AMM market; Crier is its `authority` through a PDA and routes the creator fee to the caller.
- **Pyth**: settlement from a verified Pyth price update (Benchmarks/Hermes, posted through the Pyth Receiver and checked by the program); the sponsor price accounts give the live price on every page.
- **Solflare**: Wallet Standard connect and an "Open in Solflare" deeplink on every call for mobile.
- **Phoenix**: the live Phoenix perp mark price next to the Pyth price on every call, plus a "Trade SOL perps on Phoenix" link with open interest and max leverage, behind a clear mainnet warning. A hedge hint sizes the Phoenix perp that offsets the visitor's position (option delta from the Pyth price and time left); there is no atomic hedge, since Crier is on devnet and Phoenix on mainnet.
- **RPC**: any devnet RPC; a keyed provider such as Helius is recommended for the server (`RPC_URL`).

## Run it locally

Requirements: Node 24, pnpm 9. Program builds need WSL Ubuntu 24.04 (see `docs/setup.md`).

```bash
pnpm install
pnpm --filter @crier/core test          # 120+ unit tests (quotes vs devnet simulation, relayer allowlist, parsers, vault planner)
cp app/.env.example app/.env.local      # fill RELAYER_SECRET_KEY / DRIP_SECRET_KEY (devnet keys)
pnpm --filter @crier/app dev            # http://localhost:3000
pnpm --filter @crier/app e2e            # Playwright on devnet: create a call, back it, sell
KEEPER_SECRET_KEY='[...]' pnpm --filter @crier/keeper start
```

Program tests (LiteSVM) and deploys: `scripts/wsl-anchor.sh`, `scripts/wsl-deploy.sh`. Hosting: `docs/deploy.md`.

## Open source used (disclosure)

- [pm-AMM](https://github.com/sparkfun-labs/pm-amm) program (deployed by PREDICTSpark) and [`@pm-amm/sdk`](https://www.npmjs.com/package/@pm-amm/sdk); the burner wallet is adapted from the pm-AMM burner kit (`app/src/wallet/burner.ts`).
- Pyth Solana Receiver price accounts; Anchor; `@solana/web3.js`; Solana wallet adapter; TradingView Lightweight Charts; Next.js.

## Legal

Binary payouts on prices resemble binary options, which are regulated in the US (CFTC) and prohibited in some countries, including Indonesia. Crier is a devnet prototype with valueless test tokens. Any mainnet version would need legal advice, geofencing and licensing first. Nothing here is financial advice.

## License

MIT
