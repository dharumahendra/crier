# UAT log

User acceptance testing for Crier on Solana devnet, following spec §10. Scenarios are given to the participant in plain words, with no technical instructions. Any help from the builder counts as a failure.

Live app: https://crier-sol.vercel.app

## Scenario status

| ID | Scenario | Required | Status | Evidence |
|---|---|---|---|---|
| UAT-01 | Make a call and share it | yes | Builder only so far; needs caller participants | E2E `flow.spec.ts` (create → back → sell, about 25 s) |
| UAT-02 | New follower trades within 60 s of opening a link | yes | Builder only so far | Perf: see "Measurements" |
| UAT-03 | Back from Solflare on a phone | yes | **Passed after fix F-01** (6 Dec, iOS Solflare) | Swaps at 11:06:31 and 11:07:06 WIB from `5cMU…aRY8` |
| UAT-04 | Sell part of a position | no | Builder: passes after F-08 (sell 50%, then the rest) | `flow.spec.ts` |
| UAT-05 | Resolve and claim | yes | Passed (keeper resolved in 18 to 49 s; claim through the UI) | `settle.spec.ts`; keeper `resolve_ok` logs, 6 Dec 03:02 and 03:04 UTC |
| UAT-06 | Caller checks and withdraws fees | yes | Passed through the UI (builder) | `settle.spec.ts` |
| UAT-07 | Pick a trustworthy caller | no | Open | `/callers`, `/u/<caller>` |
| UAT-08 | Share to a Telegram group, a friend trades | no | Open | Share card checked (OG image renders) |
| UAT-09 | Trace a result: Pyth update → resolve tx → explorer | yes | Open (needs a reviewer) | Call page "How this call settles" |
| UAT-10 | Follow on Phoenix with real money | no | Builder: warning and correct market page | `ShareBar` |

## Findings

| # | Date (WIB) | Found by | Finding | Severity | Fix | Verified |
|---|---|---|---|---|---|---|
| F-01 | 6 Dec 10:55 | User, Solflare (iOS) | Back/Fade failed with "Simulation failed". The page had started funding a test wallet. Solflare then auto-connected, and the test wallet's balance (1,000 mUSDC) arrived late and was shown for the Solflare wallet, which held 0 SOL and 0 mUSDC. The trade button stayed enabled. | High | `e1d5dfd`: only the current address may write wallet state; connected wallets are topped up too; the trade panel checks SOL as well as mUSDC and offers test funds inline | User traded twice at 11:06 and 11:07 |
| F-02 | 6 Dec 10:55 | User, Solflare | Solflare shows "Unknown site" and "Simulation failed" warnings when the wallet is on mainnet: it simulates on its own network, while Crier sends to devnet. | Low | Wallet menu explains it and asks to switch to devnet | User switched to devnet; warnings gone |
| F-03 | 6 Dec 11:30 | Operator (Upstash counters) | Drips went to cloud IPs (AWS us-west) that load pages with JavaScript. They cost 0.01 SOL each from the drip wallet. | Medium | `a0449fe`: funding starts on the first human gesture (tap, click, key, wheel, touch scroll) | `shell.spec.ts` asserts no drip/faucet request before a gesture |
| F-04 | 6 Dec 11:30 | Operator | The drip limit of 3 per IP per hour is too strict on Indonesian mobile carriers, where many users share one IP (CGNAT). | Medium | Raised to 20/h on Vercel; the shared daily budget (Upstash) stays the real cap | Config |
| F-05 | 6 Dec 10:10 | E2E settle run | After collecting liquidity, the "Collect" button stayed visible, because the pm-AMM LP position account is not closed. | Low | `4764f89`: `lpHasPending` checks what is still owed (real devnet fixtures) | E2E asserts the button disappears |
| F-06 | 6 Dec 10:35 | Smoke test of the Vercel deploy | Vercel had no env vars: relayer 503, no SOL drip (new users could not trade), share cards pointed to localhost. | Critical | Env set and redeployed; E2E run against production | 13/13 E2E passed on `crier-sol.vercel.app` |
| F-08 | 6 Dec 12:20 | Review against UAT-04 | Sell always sold the whole position, so `sell half` was impossible. | Medium | `43f0dc5`: 25% / 50% / All picker, re-quoted by simulation | E2E sells half, checks the rest, sells the rest |
| F-09 | 6 Dec 14:10 | E2E regression | After a sell the position kept the old number; the browser read the public devnet RPC directly, which answered 429 or served old balances, and the position was read once. Many Indonesian mobile users share one IP, so a group opening a link at once would hit this. | High | `ce25550`: re-read until it changes, poll every 20 s. `5437801`: browser RPC through `/api/rpc` (keyed RPC, allowlisted methods, keyless fallbacks), confirmations by HTTP polling | E2E asserts no direct public-RPC request from the browser; 19/19 on production |
| F-10 | 6 Dec 14:20 | Code review | The new-call form showed garbled text ("â€¦") in its progress messages. | Low | `5437801` | Visual |
| F-11 | 6 Dec 13:40 | Wallet menu screenshot | "Use your own wallet" opened the menu at the top of the page, off screen on a phone. | Medium | `8f62fe6`: scrolls the menu into view | E2E `toBeInViewport` |
| F-12 | 6 Dec 21:00 | User, Solflare (desktop) | Publishing a call failed: "Expected exactly create_call, the fee account and the deposit." Solflare adds a priority-fee instruction to a transaction no one else has signed yet, and the relayer allowlist saw an extra instruction. The instant wallet was not affected. | High | `b6e0890`: the relayer presigns (`/api/relay/presign`, allowlist + limits, nothing sent), then the wallet signs a tx that already carries another signature and leaves it unchanged; the validator accepts one capped CU limit and one capped price at any position and names unexpected programs | User published a call from Solflare; E2E `flow.spec.ts` passes on production (7 Dec, 33 s) |
| F-13 | 7 Dec 00:50 | E2E regression | New wallets got 0 mUSDC: the shared pm-AMM faucet answered 429 ("hit its daily cap", a global cap shared by every team). The publish and trade buttons stayed on "Setting up your wallet…" with no explanation. | High | `1d81407`: `/api/drip/usdc` sends 100 mUSDC from the drip wallet's stock when the faucet refuses; the keeper claims the faucet hourly for the drip wallet; the buttons show what is missing and offer test funds; relayer defaults 60 calls/day, floor 0.15 SOL | Fallback sent 100 mUSDC to a fresh wallet on production; drip stock refilled by the keeper (800 → 1,800 mUSDC) |
| F-14 | 8 Dec 08:50 | E2E on production after enabling G2 | The G2 UI stayed hidden: `NEXT_PUBLIC_G2` was stored as `﻿1\r\n` because it was piped in from PowerShell. | High | Value re-entered as exactly `1`; `b97cb34`: the flag ignores a BOM and whitespace | `g2.spec.ts` stake and copy pass on production |
| F-15 | 8 Dec 08:50 | E2E on production (B3) | Right after a page load every Follow button read "Follow" until the wallet's list arrived; a click in that gap followed again instead of unfollowing. | Medium | `b97cb34`: Follow buttons are disabled until the list loads | B3 passes on production, desktop and mobile |
| F-16 | 8 Dec 09:00 | E2E on production (copy vault) | One `copy_open` failed with a bare "Simulation failed." and no reason; the rerun passed. | Low | `4dea18d`: the UI shows the RPC's reason and the console keeps the full logs | Rerun passed; watch for a repeat |
| F-17 | 8 Dec 09:30 | Perf run on production (TC-N02) | A fresh wallet got 0 mUSDC after many test wallets from one IP: the mUSDC fallback drip allows 3 per IP per hour (SOL drip was raised to 20 for CGNAT in F-04, mUSDC was not). | Medium | Set `USDC_DRIP_PER_IP_PER_HOUR=20` on Vercel and redeployed (8 Dec) | Env verified as exactly `20` |
| F-18 | 8 Dec 10:00 | Security review (B1) | The keeper paid ~0.006 SOL of rent per copy with no floor: anyone could open many dust vaults and lock the keeper's SOL until settle, starving resolution. | Medium | `427708a`: copies under 1 mUSDC are skipped, at most 20 copies per run, no new copies below 1 SOL keeper balance (`VAULT_MIN_SOL`); settles still run. UI requires ≥ 1 mUSDC per call | Core and keeper tests; G2 E2E passes on production |
| F-19 | 8 Dec 10:00 | Security review (B2) | `/api/copy/vaults` and `/api/me/pnl` ran a getProgramAccounts or signature scan on the keyed RPC per distinct wallet, with no per-IP limit, so rotating wallets could burn the Helius quota. | Medium | `8cf2ab6`: one shared vault scan per 15 s filtered per wallet; per-IP limits of 120/min (vaults) and 60/min (P&L) | 126 requests from one IP on production: 120 × 200, 6 × 429; E2E 13/13 |
| F-20 | 8 Dec 10:40 | Security review (B5, B6) | `/api/wallet-kind` took any label for any wallet, so `/stats` burner/connected counts could be forged; three IPs could hide anyone's take. | Low | `4c99b03`: burner tags are signed by the burner (silent) and outrank unsigned connected tags, which are refused for PDAs; reports are signed, one per wallet, only from wallets holding YES or NO in that call | Production: unsigned report 401, unsigned burner tag 400, PDA tag 400; E2E 19/19 |
| F-21 | 8 Dec 11:10 | Security review (B3) | `copy_execute` was permissionless with a 5% floor from the opening price: a bot could buy, run the copy and sell in one transaction, filling the follower up to 5% worse. | Medium | `a4bd112` (program upgrade, slot 530699048): only `config.keeper` or the vault's follower may execute; the keeper passes `min_output` = exact accrual-aware quote − 1%; the 5% floor stays as the bound even for the keeper. `set_keeper` sets the keeper | LiteSVM: stranger refused in a buy+copy tx, tight min_output fails, follower may execute; devnet smoke: stranger refused, keeper copies |
| F-22 | 8 Dec 11:10 | Security review (B4, B8) | A call that missed the Pyth window needed `admin_resolve_stale`, where the admin chose YES or NO; going Stale also refunded a losing caller's stake. | Medium | `a4bd112`: `admin_resolve_stale` removed; `resolve_call_exact` (permissionless) accepts a fully verified Pyth update only if `prev_publish_time < end_ts <= publish_time`, the unique first price after the deadline, for Open or Stale calls; a Stale call's stake waits for that outcome. Keeper posts it when `PYTH_API_KEY` is set | LiteSVM: later, earlier, partial and forged-owner updates refused; stale call settles once and counts; stake follows the real outcome |
| F-23 | 8 Dec 11:20 | Keeper logs, E2E | Two incidents during the B3/B4 rollout: the Pyth receiver SDK pulled a second `@solana/web3.js` and the keeper crashed at start (down ~25 min, no call missed its window); the drip wallet fell under its 0.2 SOL floor so new burners got no SOL and `copy_open` failed. | High (short) | `5e4a359` + `9610402`: SDK loaded lazily, one web3.js pinned for the workspace; drip wallet topped up to 3.2 SOL and noted in the deploy runbook | Keeper up; `/api/drip` 200; G2 E2E 2/2 |
| F-24 | 8 Dec 11:40 | Security review (B7) | The stake window was a flat 10 minutes, so on a 15–16 minute call the caller could add "conviction" with most of the outcome already visible. | Low | `4de7457` (upgrade, slot 530708175): window = min(10 min, first quarter of the call); UI countdown mirrors it | LiteSVM: 16-min call stakes at 240 s, refused at 241 s; core tests |
| F-25 | 8 Dec 11:40 | Security review (B8) | The sponsor path accepts any price inside `[end_ts, end_ts + window]`, so whoever resolves can wait for a second in-window update. | Low | `4de7457`: `exact_only` config flag closes the sponsor path so only the unique first price settles; keeper then resolves via `resolve_call_exact` right after `end_ts`. Off on devnet until the keeper has `PYTH_API_KEY`, then switched on with `set-keeper.ts --exact-only true` | LiteSVM: with the flag, `resolve_call` refused (`ExactResolutionOnly`), exact path settles; only the admin flips it. Devnet G2 smoke (keeper copies, stranger refused, resolve, settle, close) OK |
| F-26 | 8 Dec 12:30 | Keeper logs, devnet | Follow-up to F-22/F-25 once the keeper had `PYTH_API_KEY`. | – | Keeper settled the two Stale calls from 6 Dec (`BkqX…`, `EiLg…`) with `resolve_call_exact`, `admin_resolved = false`, price `publish_time` = `end_ts`. `exact_only` switched on; the next call (`5z6g2G…`) settled through the exact path ~12 s after expiry. The call page shows the keeper's exact settlement instead of a Resolve button the program would refuse | Keeper `resolve_exact_ok` ×3; config `exact_only = true` |
| F-07 | 6 Dec 10:05 | Keeper logs | Two keepers ran with the same key (local and Railway), so house calls could double. | Low | Local keeper stopped; Railway is the only keeper | Railway logs |

## Measurements

See `target/perf.json` after `PERF=1 E2E_BASE_URL=… pnpm --filter @crier/app e2e e2e/perf.spec.ts --project=mobile`. Results are copied below when taken.

| Test | Profile | Result |
|---|---|---|
| TC-N01: call page LCP (target < 2.5 s) | Pixel 7, 150 ms RTT, 1.6 Mbps, 4× CPU | **median 1.07 s** (runs 2.45, 0.70, 1.07 s) |
| TC-N01: open link with a brand-new wallet → trade button usable (target: first trade < 60 s) | same | **median 8.3 s** (max 11.1 s), including devnet funding |
| TC-N02: click Back → confirmed, 20 trades (target p50 < 2 s) | Pixel 7, normal network | **p50 0.99 s, p95 3.56 s** |

Taken 6 Dec 2026 ~11:50 WIB against https://crier-sol.vercel.app, call `AjJdSbbi…`. The 20 test trades (1 mUSDC each) come from a test wallet and appear in `/stats`.

## Wave 2 (community): how to run it

1. Share a live call link in a group with this message: "Open this on your phone and bet 5 test dollars that the call is wrong. No install needed. Tell me what confused you."
2. Ask each participant the five questions in spec §10.6 and add a row per finding above.
3. Sign-off (spec §10.7) before submitting.
