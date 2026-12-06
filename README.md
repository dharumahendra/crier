# Crier

**Every crypto price call becomes its own prediction market.**

Someone posts "SOL above $60 by 4pm Friday". On Crier that call is a [pm-AMM](https://github.com/sparkfun-labs/pm-amm) market of its own. Followers **Back** it (buy YES) or **Fade** it (buy NO). When time runs out, anyone can settle it from the Pyth price account on Solana. The caller earns 1% of everything traded on their call, and the result goes on a public, on-chain record.

**Live (devnet): https://crier-sol.vercel.app**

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
anyone / keeper ──after end──▶ crier::resolve_call ── reads Pyth PriceUpdateV2 ──CPI──▶ pm_amm::resolve_market
winners ──▶ pm_amm::claim_winnings        caller ──▶ crier::withdraw_fees (80% caller / 20% treasury)
```

- **Program `crier`** (Anchor, `programs/crier`): one PDA per caller is the pm-AMM `market.authority`, so only the program can resolve, and creator fees land in an account the program controls. Resolution reads the Pyth sponsor price account and accepts only a price published inside `[end_ts, end_ts + max_publish_delay]`. Nobody can submit an outcome. Missed windows go stale and are settled by the admin, publicly labelled and not counted on the record.
- **App** (`app/`, Next.js): burner wallet (no extension, funded on the first tap) or Solflare / Phantom / Backpack; Back / Fade / sell / claim; call creation through a relayer that signs only an allowlisted transaction shape; share cards; caller profiles; leaderboard; traction page from chain data.
- **Keeper** (`keeper/`): resolves each call as soon as the Pyth account publishes inside its window, marks stale calls, and posts a "house" call every few hours so there is always something live.
- **Core** (`packages/core`): transaction builders, accrual-aware quotes (mirrors pm-AMM's `compute_accrual`), decoders, relayer allowlist, trade parser. Shared by app, keeper and scripts.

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

Assets: SOL and BTC (the devnet sponsor feeds that update often enough to settle within a 75 s / 150 s window).

## Measured (production, 6 Dec 2026)

| | Profile | Result |
|---|---|---|
| Call page LCP | Pixel 7, 150 ms RTT, 1.6 Mbps, 4× CPU | median 1.07 s |
| Open a shared link with no wallet → trade button usable | same | median 8.3 s (includes devnet funding) |
| Click Back → confirmed (20 trades) | Pixel 7 | p50 0.99 s, p95 3.56 s |

Method: `app/e2e/perf.spec.ts`. UAT findings and fixes: [`docs/uat.md`](docs/uat.md). Live traction: [`/stats`](https://crier-sol.vercel.app/stats).

## Next (not in this submission)

- **Thesis on-chain:** store a hash of the caller's reasoning with the call, so the text cannot be edited after the fact. Needs a new account version; left out to avoid migrating live calls before the deadline.
- **Blinks:** Back/Fade straight from a post on X. The action endpoints are simple, but the public Blinks registry (dial.to) was unreachable during the hackathon, so it could not be demoed.
- **More assets** as devnet Pyth feeds update often enough; mainnet only with legal advice and geofencing.

## Sponsors and integrations

- **pm-AMM** (PREDICTSpark): every call is a pm-AMM market; Crier is its `authority` through a PDA and routes the creator fee to the caller.
- **Pyth**: settlement from the on-chain sponsor price accounts (no Hermes, no off-chain oracle).
- **Solflare**: Wallet Standard connect and an "Open in Solflare" deeplink on every call for mobile.
- **Phoenix**: the live Phoenix perp mark price next to the Pyth price on every call, plus a "Trade SOL perps on Phoenix" link with open interest and max leverage, behind a clear mainnet warning.
- **RPC**: any devnet RPC; a keyed provider such as Helius is recommended for the server (`RPC_URL`).

## Run it locally

Requirements: Node 24, pnpm 9. Program builds need WSL Ubuntu 24.04 (see `docs/setup.md`).

```bash
pnpm install
pnpm --filter @crier/core test          # 80+ unit tests (quotes vs devnet simulation, relayer allowlist, parsers)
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
