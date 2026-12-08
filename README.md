<a id="top"></a>

<h1 align="center">Crier</h1>

<p align="center">
  <strong>Every crypto price call becomes its own prediction market.</strong><br>
  Back it or fade it. The price settles it. The caller gets paid, and the record stays.
</p>

<p align="center">
  <a href="https://crier.trade"><strong>Open the app ↗</strong></a>
  &nbsp; · &nbsp;
  <a href="https://crier.trade/stats">Live traction ↗</a>
  &nbsp; · &nbsp;
  <a href="#11-what-works-today">What works today</a>
  &nbsp; · &nbsp;
  <a href="#10-run-it-locally">Run it locally</a>
</p>

<p align="center">
  <sub>SOLANA DEVNET &nbsp; / &nbsp; PM-AMM &nbsp; / &nbsp; PYTH &nbsp; / &nbsp; ANCHOR &nbsp; / &nbsp; NEXT.JS</sub>
</p>

> Solana **devnet** only. Test tokens (mUSDC), no real money. Built for the Solana Foundation *Perps and Prediction Markets* hackathon.

---

Someone posts *"SOL above $150 by 4pm Friday"*. On Crier that call is a
[pm-AMM](https://github.com/sparkfun-labs/pm-amm) market of its own, created in
**one transaction**. Followers **Back** it (buy YES) or **Fade** it (buy NO).
When time runs out, the first Pyth price published after the deadline settles it,
verified on Solana, and anyone can submit it. The caller earns **0.8% of every
trade** on their call, and the hit or miss is written to their on-chain record by
the program, not by them.

| One call, on chain | |
| :--- | :--- |
| Accounts created per call | Call record, pm-AMM market, YES and NO mints, vault, token metadata, first liquidity |
| Transaction size | 1,067–1,156 of 1,232 bytes |
| Compute | 777k–920k of 1.4M CU |
| Rent, paid by Crier's relayer | ~0.03 SOL; the caller pays nothing |
| Click Back → confirmed (mid-range phone) | p50 0.99 s, p95 3.56 s |
| Who can settle | Anyone, with the one valid Pyth price. No admin path exists. |

<details>
<summary><strong>Contents</strong></summary>

| | Chapter | |
| :--- | :--- | :--- |
| 01 | [The problem](#01-the-problem) | Price calls with no score kept |
| 02 | [Who it is for](#02-who-it-is-for) | Callers, followers, communities |
| 03 | [How it works](#03-how-it-works) | Architecture and the life of a call |
| 04 | [Traction](#04-traction) | Counted from the chain, our own wallets excluded |
| 05 | [The social layer](#05-the-social-layer) | Record, stake, copy vaults, thesis |
| 06 | [Business model](#06-business-model) | How Crier earns, and what it costs |
| 07 | [Engineering decisions](#07-engineering-decisions) | Twelve choices and the incidents behind them |
| 08 | [Why Solana](#08-why-solana) | What the design needs from the chain |
| 09 | [Roadmap](#09-roadmap) | From devnet to a product |
| 10 | [Run it locally](#10-run-it-locally) | Install, test, run |
| 11 | [What works today](#11-what-works-today) | Observed, not observed, absent |

</details>

---

<a id="01-the-problem"></a>

## 01 · The problem

Crypto Twitter and Telegram run on price calls, and nobody keeps score.

A caller with twenty thousand followers posts "SOL under $50 by Friday". Friday
comes, SOL is at $62, and the post is deleted. Callers get attention whether they
are right or wrong. Good callers cannot prove they are good, so the only way they
earn is selling access to private groups. Followers cannot tell who is honest,
and someone who thinks a call is wrong can only argue in the replies.

Crier turns each call into three things:

- **a market**: the crowd's odds on the call, live, with real positions behind them;
- **an income stream** for the caller: the pm-AMM creator fee goes to them, so a
  caller is paid for the flow they bring, not for selling a group;
- **a record**: hits and misses written by the program from the settlement price.

---

<a id="02-who-it-is-for"></a>

## 02 · Who it is for

| User | What they get | Where |
| :--- | :--- | :--- |
| **Caller**: an analyst or KOL on X, a Telegram group admin | A call that is a link anyone can trade in one tap, 0.8% of the volume it brings, and a public record they cannot edit | `/new`, `/u/<caller>` |
| **Follower** | A way to put a number on conviction: Back or Fade from a shared link with no install, or copy a caller automatically | `/c/<call>`, copy vaults |
| **Community** | A leaderboard of callers ranked by results, not by follower count, and a weekly season | `/callers`, `/season` |

The first trade is designed to take under a minute from a cold link: a wallet is
created in the browser and funded on the first tap, or Solflare, Phantom and
Backpack connect through Wallet Standard. Measured on a throttled Pixel 7 profile,
the trade button is usable **8.3 s** (median) after the link opens.

---

<a id="03-how-it-works"></a>

## 03 · How it works

```mermaid
flowchart LR
  subgraph Users
    C[Caller]
    F[Follower]
  end
  subgraph Vercel["Web app · Next.js"]
    UI[crier.trade]
    API[API routes<br/>relay · drip · snapshot · social]
  end
  subgraph Railway["Services"]
    K[Keeper<br/>settle · house calls · vault crank]
    N[Notifier<br/>Telegram bot]
  end
  subgraph Solana["Solana devnet"]
    CR[Crier program]
    PM[pm-AMM]
    PY[Pyth Receiver]
  end
  C --> UI --> API
  F --> UI
  API -- co-signs create tx --> CR
  F -- Back / Fade swap --> PM
  CR -- CPI --> PM
  CR -- reads --> PY
  K -- first price after deadline --> PY
  K -- resolve_call_exact --> CR
  N -- reads --> Solana
```

### The life of a call

```
caller ──/new──▶ relayer (pays rent) ──▶ crier::create_call ──CPI──▶ pm_amm::initialize_market
                                               │                       + deposit_liquidity (caller)
followers ──Back/Fade──▶ pm_amm::swap ─────────┘   2% fee: 1% pm-AMM DAO, 1% caller (via PDA)
anyone / keeper ──after end──▶ crier::resolve_call_exact ── verified Pyth PriceUpdateV2 ──CPI──▶ pm_amm::resolve_market
winners ──▶ pm_amm::claim_winnings        caller ──▶ crier::withdraw_fees (80% caller / 20% treasury)
```

| Part | What it does |
| :--- | :--- |
| **Program `crier`** (Anchor, `programs/crier`) | One PDA per caller is the pm-AMM `market.authority`, so only the program can resolve and creator fees land in an account the program controls. Settlement takes a fully verified Pyth `PriceUpdateV2` and accepts it only if `prev_publish_time < end_ts <= publish_time`, which exactly one price satisfies. 18 instructions; no instruction accepts an outcome from its caller. |
| **App** (`app/`, Next.js) | Burner wallet or Solflare / Phantom / Backpack; Back / Fade / sell / claim; call creation through a relayer that signs only an allowlisted transaction shape; share cards; caller profiles; leaderboard; traction page from chain data. |
| **Keeper** (`keeper/`) | Fetches the first Pyth update after each deadline from Pyth Benchmarks/Hermes, posts it through the Pyth Receiver and calls `resolve_call_exact`. Posts a "house" call every few hours so there is always something live, and cranks the vaults (`copy_execute`, `copy_settle`, `settle_stake`). Stateless: anyone with a Pyth API key can do the same job. |
| **Notifier** (`notifier/`, [@crier_trade_bot](https://t.me/crier_trade_bot)) | Telegram cards for followed callers' new calls, calls ending, and settled RIGHT / WRONG with Claim now / Open call buttons. A wallet links with a signed one-time code from `/me`. It holds no Solana key. |
| **Core** (`packages/core`) | Transaction builders, accrual-aware quotes, decoders, the relayer allowlist, the trade parser. Shared by the app, the keeper, the notifier and the scripts. |

### Where each key lives

| Key | Used by | Can do |
| :--- | :--- | :--- |
| admin | never on a server | config, upgrades |
| relayer | `/api/relay` | pay fees and rent for an allowlisted `create_call` transaction, nothing else |
| drip | `/api/drip` | send 0.01 test SOL (and test mUSDC) to a new wallet after a human gesture |
| keeper | keeper service | settle, post house calls, run copies (the only executor besides the follower) |

---

<a id="04-traction"></a>

## 04 · Traction

Counted from the chain by `scripts/traction.ts`: every successful pm-AMM swap on a
market created by a Crier call. Live numbers: [`/stats`](https://crier.trade/stats).

Recounted 8 Dec 2026, 19:47 UTC (451 transactions read):

| | Calls | Trades | Volume (mUSDC) | Traders |
|---|---|---|---|---|
| Everything | 129 (128 settled, 70 callers) | 175 | 1,725.71 | 60 |
| Excluding the Crier team's wallets | 56 callers | 119 | 1,504.15 | 47 |
| of which independent (not the caller on their own call) | | 52 | 1,209.58 | 21 |

Creator fees generated on these markets: about 17.3 mUSDC (1% of volume), of which
80% goes to callers and 20% to the treasury.

"Crier team's wallets" are the wallets in `BUILDER_WALLETS` (house caller, service
and test wallets), listed publicly at
[`/api/stats/trades`](https://crier.trade/api/stats/trades). End-to-end test
wallets were identified by their "E2E" thesis text; test wallets that never posted
a thesis cannot be told apart from users, so the non-team numbers are an upper
bound.

---

<a id="05-the-social-layer"></a>

## 05 · The social layer

Resolving a market from Pyth is the easy part; the point of Crier is the person
behind the call.

| Feature | What it does | Where |
|---|---|---|
| **Caller record and score** | Hits, misses, edge against the crowd's opening odds and a contrarian score, from on-chain results only. A shareable record card image. | `/u/<caller>`, `/callers` |
| **Skin in the game** | The caller can lock mUSDC on their own call in its first 10 minutes (or first quarter, for a short call) with `crier::stake_on_call`. It comes back on a hit and goes to the treasury on a miss. Settled permissionlessly. | call page |
| **Copy-back vaults** | A follower funds a vault per caller with rules `{amount per call, max open, back or fade}`. When that caller posts, the keeper runs `crier::copy_execute`, which swaps on pm-AMM with the vault's PDA as the trader. Winnings return to the vault; the follower can pause or withdraw at any time. | caller profile, `/me` |
| **Thesis and takes** | The caller's reasoning, whose SHA-256 is written into the call account at creation, so the text shown can be checked and never edited. Short signed replies from traders, labelled with the side they hold, with Agree / Disagree votes. | `/new`, call page |
| **Ladder calls** | One form posts 2–4 calls on the same asset and expiry at different targets, shown as a price ladder. | `/new` |
| **If you had copied** | Each profile simulates backing every call of that caller at its opening odds over 7d / 30d / all time, in mUSDC, before anyone opens a vault. | `/u/<caller>` |
| **Follow, portfolio, Claim all** | Follow callers and filter the board to them; every position with P&L from cost basis; one tap to claim every win. | everywhere, `/me` |
| **Telegram alerts** | Cards with buttons for calls you hold or callers you follow. | `@crier_trade_bot` |
| **Season** | A weekly league for callers and traders with a test-mUSDC prize pool (500 / 250 / 100). | `/season` |

### How the vaults move money

```
caller ──stake_on_call──▶ stake PDA ["stake", call] ──after resolve──▶ settle_stake: hit → caller, miss → treasury
follower ──copy_open / copy_deposit──▶ vault PDA ["copy", follower, caller]
keeper ──copy_execute(call, min_output)──▶ trader PDA signs pm_amm::swap
                                           min_output = keeper's exact quote − 1%, never below opening price + 5%
keeper ──copy_settle──▶ pm_amm::claim_winnings into the vault; rent goes back to whoever paid it
follower ──copy_withdraw / copy_close──▶ mUSDC back to the follower
```

Funds held by the program only move along these paths, and every path has a
LiteSVM test (`programs/crier/tests/stake.rs`, `copy.rs`).

---

<a id="06-business-model"></a>

## 06 · Business model

### What earns money today (on chain, live on devnet)

| Source | Rate | How it is enforced |
| :--- | :--- | :--- |
| **Treasury share of creator fees** | 20% of the caller's 1% = **0.2% of all volume** | `withdraw_fees` splits every withdrawal by `config.fee_split_bps` (2000) |
| **Forfeited stakes** | 100% of a caller's stake on a missed call | `settle_stake` pays a miss to the treasury |

The other 1% of each trade goes to the pm-AMM DAO, and 0.8% goes to the caller.
Crier never holds traders' funds: swaps go straight to pm-AMM.

```mermaid
pie title Fee on 100 mUSDC of volume (2 mUSDC)
  "pm-AMM DAO" : 1.0
  "Caller" : 0.8
  "Crier treasury" : 0.2
```

### What it costs

| Cost | Amount (measured on devnet) | Who pays |
| :--- | :--- | :--- |
| Rent and Metaplex fees for a new market | ~0.030 SOL per call | the relayer, so the caller starts with zero SOL |
| A caller's LP position account | ~0.0007 SOL | the caller |
| Settling a call | transaction fees only; the posted Pyth update account is closed and its rent refunded | the keeper (or anyone) |
| A copy position | ~0.006 SOL, refunded at settlement | the keeper |
| Keeper hosting | ~$0.05 per day | Crier |

**Break-even per call.** At 0.2% of volume, the treasury recovers a call's 0.03 SOL
rent once the call trades **15 SOL worth of volume**. Calls that do not reach it are
a customer acquisition cost. `create_call` already accepts the caller as the
payer, so sponsored creation can be limited (for example to a caller's first calls)
without a program change.

<a id="where-it-can-grow-not-built"></a>

### Where it can grow (not built)

These are directions, not features of this submission:

- **Creator tools for callers with an audience**: verified links between a wallet
  and an X or Telegram handle, a profile page that serves as their public track
  record, and embeds for their groups.
- **Copy-vault performance share**: a share of a vault's profit for the caller
  being copied, so a good record earns beyond the trading fee.
- **Volume from distribution**: Blinks on X and Telegram cards bring trades to the
  call without a visit to the site, and every trade pays the same fee.

Anything with real money needs legal advice first: binary payouts on prices
resemble binary options. See [Legal](#legal).

---

<a id="07-engineering-decisions"></a>

## 07 · Engineering decisions

Each of these is a fork the project actually stood at. The incident numbers
(F-xx) refer to [`docs/uat.md`](docs/uat.md).

<details>
<summary><strong>1. A data-less PDA is the market authority</strong></summary>

pm-AMM pays its creator fee to whoever is the market's `authority`, and only the
authority can resolve. Crier makes that authority a PDA derived from
`["authority", caller]`. Fees land in an account only the program can move for
that caller, only the program can settle, and because the program settles, it also
writes the caller's record.

The PDA must hold **no data and stay owned by the System Program**, because
pm-AMM's `initialize_market` uses the authority as the rent payer. `create_call`
tops it up with exactly the missing lamports before the CPI
(`programs/crier/src/authority.rs`).

</details>

<details>
<summary><strong>2. Exactly one price can settle a call, and no admin can</strong></summary>

The first version read the sponsor Pyth account inside a short window after the
deadline. Two problems came out of review: whoever resolved could wait for a second
in-window update and choose (F-25), and a call that missed the window needed
`admin_resolve_stale`, where an admin picked YES or NO (F-22).

`resolve_call_exact` replaced both. It accepts a fully verified `PriceUpdateV2` for
the call's feed only if `prev_publish_time < end_ts <= publish_time`. Exactly one
update satisfies that, Pyth keeps it forever, and anyone can post it. The admin
path was deleted, and `config.exact_only` closes the old window path on devnet.
After the switch, the keeper settled the two calls that had gone stale and the
next call settled ~12 s after expiry (F-26).

</details>

<details>
<summary><strong>3. The relayer signs a shape, not a request</strong></summary>

The relayer pays rent for new calls, so it is the one server key that could be
drained. It co-signs only a transaction that is exactly `create_call` + the fee
account + the caller's deposit, with the relayer only as fee payer, after rate
limits (5 per wallet and 20 per IP per hour, a daily budget, a balance floor) and a
successful simulation.

Solflare broke this on day two: it adds a priority-fee instruction to any
transaction no one else has signed yet, so the allowlist saw an extra instruction
(F-12). The fix is a presign step: the relayer signs first (`/api/relay/presign`,
nothing sent), the wallet then leaves the transaction unchanged, and the validator
accepts one capped compute-budget instruction at any position.

</details>

<details>
<summary><strong>4. Markets open at a fair price, and the program checks it</strong></summary>

A call opened at 50/50 would hand free money to the first trader whenever the
target is far from spot. The app prices the opening YES as
`Φ(ln(spot / target) / (σ · √τ))` with each asset's volatility, clamped to 3–97%.

The program re-checks what it can without floating point: the odds must be inside
3–97%, on the right side of 50% given the live Pyth spot, the target within ±50% of
spot, and the expiry between 15 minutes and 30 days (`pricing_check.rs`).

</details>

<details>
<summary><strong>5. Quotes replay pm-AMM's accrual</strong></summary>

pm-AMM stores reserves as of `last_accrual_ts` and accrues them to the current
time at the start of every swap, because liquidity shrinks as `L₀ · √(T − t)`. The
plain SDK recipe skips that step, and on a market that had been quiet for a while
its quote was off by up to 31%. `quoteBuy` in `packages/core/src/quote.ts` replays
the accrual first, and its tests compare against devnet simulations.

</details>

<details>
<summary><strong>6. A whole market fits in one transaction</strong></summary>

Creating a call means the Call account, a pm-AMM market, two mints, a vault, two
Metaplex metadata accounts, the authority's fee account and the caller's first
liquidity. Done in one transaction it lands at 1,067–1,156 of 1,232 bytes and
777k–920k CU. One transaction means a call either exists with liquidity or does
not exist at all, and the relayer never pays for half a market.

</details>

<details>
<summary><strong>7. A copy vault cannot be sandwiched</strong></summary>

`copy_execute` started out permissionless with a 5% floor from the opening price.
A bot could buy, run someone's copy, and sell in one transaction, filling the
follower up to 5% worse (F-21). Now only `config.keeper` or the vault's own
follower can execute, the keeper passes `min_output` = its exact quote − 1%, and
the 5% floor stays as the outer bound. Copies run only in a call's first 10
minutes, so a vault cannot be used on a call whose result is already clear.

Devnet smoke: a stranger's `copy_execute` is refused with `NotCopyExecutor`; the
keeper's goes through.

</details>

<details>
<summary><strong>8. Conviction only counts early</strong></summary>

A stake is meant to say "I believe this when it is still uncertain". A flat
10-minute window let a caller stake on a 15-minute call with most of the outcome
visible (F-24). The window is now the first 10 minutes or the first quarter of the
call, whichever is shorter.

</details>

<details>
<summary><strong>9. The first tap gets a wallet</strong></summary>

Every second between a link and a trade loses people. A burner wallet is created
in the browser and funded with test SOL and mUSDC on the first human gesture.
Funding on page load was abused by cloud crawlers (F-03). When the shared pm-AMM
faucet hit its global daily cap, new wallets got nothing, so a drip wallet now
holds its own mUSDC stock as a fallback (F-13).

</details>

<details>
<summary><strong>10. The browser never talks to the public RPC</strong></summary>

Many Indonesian mobile users share one IP. A group opening the same link hit the
public devnet RPC's rate limit and saw stale balances (F-09). The browser now reads
through `/api/rpc`, a proxy to a keyed RPC with an allowlist of read methods, and
confirms by HTTP polling.

</details>

<details>
<summary><strong>11. Only SOL and BTC</strong></summary>

On devnet, the ETH and JUP sponsor feeds update too rarely, and JTO, BONK and WIF
were stale. A call page that shows an old price is worse than a short asset list,
so the MVP ships two assets and the feed list lives in the config account, ready for
more.

</details>

<details>
<summary><strong>12. Traction is counted against ourselves</strong></summary>

The bounty weighs on-chain traction most, which is exactly the number a builder is
tempted to inflate. `/stats` and `scripts/traction.ts` split every trade into
builder, self (a caller on their own call) and independent, publish the builder
wallet list, and call the non-team figure an upper bound.

</details>

---

<a id="08-why-solana"></a>

## 08 · Why Solana

| The design needs | Solana gives |
| :--- | :--- |
| A new market per call | Mint pair, vault, metadata and liquidity in one transaction for a few cents of rent |
| A 5 mUSDC Back from a Telegram link to feel instant | Sub-second confirmation, a fee under a cent |
| Settlement without a trusted resolver | Pyth signed prices verified on-chain by the Pyth Receiver; no oracle committee |
| Fees routed to a person | Crier calls pm-AMM through CPI and is its authority through a PDA |

---

<a id="09-roadmap"></a>

## 09 · Roadmap

| Phase | Goal | Work |
| :--- | :--- | :--- |
| **Now: devnet** (done) | Prove the loop with real people | Call → trade → exact settlement → claim → fees; record, stake, copy vaults, Telegram, season |
| **Next: devnet, growth** | Callers who make a second call | Onboard callers with an audience; Blinks once a public registry is reachable; Telegram events for copy filled / skipped; stake bonus economics |
| **Before mainnet** | Safe to hold real money | Legal advice and geofencing; an external audit of `programs/crier`; real USDC as collateral (pm-AMM is already deployed on mainnet at the same address); per-caller accounting for the rent subsidy |
| **Mainnet** | A product that stands alone | More assets as Pyth feeds allow; verified social handles; caller creator tools and copy-vault performance share ([business model](#where-it-can-grow-not-built)) |

---

<a id="10-run-it-locally"></a>

## 10 · Run it locally

Requirements: Node 24, pnpm 9. Program builds need WSL Ubuntu 24.04 (see `docs/setup.md`).

```bash
pnpm install
pnpm --filter @crier/core test          # quotes vs devnet simulation, relayer allowlist, parsers, vault planner
cp app/.env.example app/.env.local      # fill RELAYER_SECRET_KEY / DRIP_SECRET_KEY (devnet keys)
pnpm --filter @crier/app dev            # http://localhost:3000
pnpm --filter @crier/app e2e            # Playwright on devnet: create a call, back it, sell
KEEPER_SECRET_KEY='[...]' pnpm --filter @crier/keeper start
```

Program tests (LiteSVM) and deploys: `scripts/wsl-anchor.sh`, `scripts/wsl-deploy.sh`. Hosting: `docs/deploy.md`.

### Tests

| Layer | Tool | Tests |
| :--- | :--- | :--- |
| Program | LiteSVM, against the deployed pm-AMM, Pyth Receiver and Metaplex binaries | ~56 integration + ~10 unit |
| Shared core | Vitest | ~127 |
| App | Vitest | ~130 |
| Keeper, notifier | Vitest | ~23 |
| End to end | Playwright on live devnet (create, back, sell, settle, vaults, perf) | ~26 |

### Repository map

```
crier/
├── programs/crier     Anchor program (Rust) + LiteSVM tests
├── packages/core      shared TypeScript: builders, quotes, decoders, allowlist
├── app/               Next.js app + API routes (relayer, drip, RPC proxy, social)
├── keeper/            settlement, house calls, vault crank
├── notifier/          Telegram bot
├── scripts/           devnet ops: config, smoke tests, traction count, deploy helpers
└── docs/              setup, deploy, UAT log, devnet smoke runs
```

---

<a id="11-what-works-today"></a>

## 11 · What works today

Everything below ran on Solana **devnet** with test tokens.

<details open>
<summary><strong>Observed on chain</strong></summary>

| What | Evidence |
| :--- | :--- |
| Create → Back → Fade → resolve → claim → withdraw fees, end to end | Smoke run 5 Dec in [`docs/devnet-smoke.md`](docs/devnet-smoke.md): create `36ztfRCp…` 1,156 B, 777,066 CU, 0.030 SOL relayer cost; winner paid 4.635903 mUSDC; fees split 80/20; profile won 1 |
| Stake and copy vault, a call that hit | G2 smoke 7 Dec: copy filled at the keeper's quote, `copy_settle` returned 4.346452 mUSDC (1 mUSDC copy won 2.346452), stake returned to the caller (+2) |
| Stake and copy vault, a call that missed | G2 smoke 8 Dec: stake forfeited (caller +0), copy lost its 1 mUSDC, idle 2 mUSDC returned |
| A stranger cannot run someone's copy | G2 smoke 8 Dec: `NotCopyExecutor` |
| Exact settlement, including calls that had gone stale | F-26: two stale calls settled by `resolve_call_exact` with `publish_time` = `end_ts`; the next call settled ~12 s after expiry |
| Real users on their own wallets | Solflare on iOS traded twice after fix F-01; a user published a call from Solflare desktop after F-12 |
| Traction | [Traction](#04-traction), recounted from the chain |

</details>

<details>
<summary><strong>Built, not observed end to end</strong></summary>

- **Outside-user scenarios.** Picking a trustworthy caller (UAT-07), a friend
  trading from a shared Telegram group link (UAT-08), and an outside reviewer
  tracing a result from Pyth to the explorer (UAT-09) are open in the UAT log.
- **Stake on a stale call.** A stake waits for the exact outcome of a stale call.
  That is covered by LiteSVM tests, not by a recorded devnet run.
- **Fade vaults.** Both devnet smoke runs used Back vaults; Fade vaults are covered
  by LiteSVM tests.
- **Phoenix hedge.** The call page sizes a Phoenix perp that would offset the
  visitor's position, but Crier is on devnet and Phoenix on mainnet, so the hedge
  is a hint, never a transaction.
- **Mainnet.** Nothing has run on mainnet.

</details>

<details>
<summary><strong>Deliberately absent</strong></summary>

- **No mainnet and no real money.** Binary payouts on prices need legal advice,
  geofencing and licensing first.
- **No admin resolution.** It existed and was removed ([decision 2](#07-engineering-decisions)).
- **No token.** Fees are paid in the market's collateral.
- **No database for money.** Calls, positions, fees, stakes and records live on
  chain. Redis holds only rate limits, follows and signed takes.
- **No Blinks.** The public registry (dial.to) was unreachable during the
  hackathon, so they could not be demoed.

</details>

<details>
<summary><strong>Open engineering work</strong></summary>

- **Stake bonus.** A hit returns the stake and a miss forfeits it; paying hit
  callers a bonus from the forfeited pool needs an economic design first.
- **Rent subsidy accounting.** The relayer pays ~0.03 SOL per call, capped by rate
  limits and a daily budget, but not tracked per caller.
- **More Telegram events.** Copy filled / skipped and season reminders need event
  sources the notifier does not have yet.
- **`/stats` after a deploy.** Each serverless instance parses at most 60 new
  transactions per refresh, so the page is partial for a while; `scripts/traction.ts`
  has no such budget.
- **No external audit** of `programs/crier`.

</details>

---

## Sponsors and integrations

- **pm-AMM** (PREDICTSpark): every call is a pm-AMM market; Crier is its `authority` through a PDA and routes the creator fee to the caller.
- **Pyth**: settlement from a verified Pyth price update (Benchmarks/Hermes, posted through the Pyth Receiver and checked by the program); the sponsor price accounts give the live price on every page.
- **Solflare**: Wallet Standard connect and an "Open in Solflare" deeplink on every call for mobile.
- **Phoenix**: the live Phoenix perp mark price next to the Pyth price on every call, plus a "Trade SOL perps on Phoenix" link with open interest and max leverage, behind a clear mainnet warning, and the hedge hint above.
- **RPC**: any devnet RPC; a keyed provider such as Helius is recommended for the server (`RPC_URL`).

## Deployed (devnet)

| | Address |
|---|---|
| Crier program | [`H4LQaHTtecbi9vJ5MCuEb4ZKJqfZFcsKGsP9utXgSd8r`](https://explorer.solana.com/address/H4LQaHTtecbi9vJ5MCuEb4ZKJqfZFcsKGsP9utXgSd8r?cluster=devnet) |
| Config | `8XFkeHmvtPZWrUTXehnpkruQtSMaC2FGZiz6Z3dr79Qd` |
| pm-AMM | `GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y` |
| Pyth Receiver | `rec5EKMGg6MxZYaMdyBfgwp4d5rB9T1VQH5pJv5LtFJ` |
| Pyth SOL/USD account | `7UVimffxr9ow1uXYxsr4LHAcV58mLzhmwaeKvJ1pjLiE` |
| Pyth BTC/USD account | `4cSM2e6rvbGQUFiJbqytoVMi5GgghSMr8LwVrT9VPSPo` |

## Open source used (disclosure)

- [pm-AMM](https://github.com/sparkfun-labs/pm-amm) program (deployed by PREDICTSpark) and [`@pm-amm/sdk`](https://www.npmjs.com/package/@pm-amm/sdk); the burner wallet is adapted from the pm-AMM burner kit (`app/src/wallet/burner.ts`).
- Pyth Solana Receiver; Anchor; `@solana/web3.js`; Solana wallet adapter; TradingView Lightweight Charts; Next.js.

<a id="legal"></a>

## Legal

Binary payouts on prices resemble binary options, which are regulated in the US (CFTC) and prohibited in some countries, including Indonesia. Crier is a devnet prototype with valueless test tokens. Any mainnet version would need legal advice, geofencing and licensing first. Nothing here is financial advice.

## License

MIT

<p align="center">
  <br>
  <strong>Crier</strong><br>
  <sub>Every call, its own market.</sub><br><br>
  <a href="https://hackathons.solana.com/hackathons/perps-and-prediction-markets">Built for Perps and Prediction Markets ↗</a>
  &nbsp; · &nbsp;
  <a href="#top">Back to top ↑</a>
</p>
