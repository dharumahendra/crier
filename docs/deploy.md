# Deploying Crier (devnet)

Two services: the Next.js app (UI, relayer, drip, snapshot APIs) and the keeper (resolution + house calls). Both talk to Solana **devnet only** and refuse mainnet RPC URLs.

## Keys

Created in WSL by `scripts/wsl-keys.sh` (never in the repo):

| Key | Used by | Holds | Env var |
|---|---|---|---|
| `crier-dev` | admin, upgrade authority | SOL | **never on a server** |
| `crier-relayer` | app `/api/relay` (fee payer + rent for new calls) | SOL only | `RELAYER_SECRET_KEY` |
| `crier-drip` | app `/api/drip` (0.01 SOL per new burner) | SOL only | `DRIP_SECRET_KEY` |
| `crier-keeper` | keeper (resolve, mark stale, house calls) | SOL + mUSDC | `KEEPER_SECRET_KEY` |

The value of each `*_SECRET_KEY` is the JSON byte array from the keypair file: `tr -d ' \n' < ~/.config/solana/crier-relayer.json`.

## App on Vercel

1. Import the GitHub repo. **Root Directory:** `app`. Framework: Next.js. Vercel detects the pnpm workspace and installs `@crier/core` from `packages/core`.
2. Environment variables: everything in `app/.env.example`. Set `NEXT_PUBLIC_SITE_URL` to the production URL (used in share links and Open Graph cards).
3. Rate limits and budgets use in-process memory by default. On Vercel (serverless), add an Upstash Redis database and set `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` so limits hold across instances.
4. A keyed devnet RPC (Helius free tier) in `RPC_URL` avoids the public endpoint's rate limits on the server.

## Keeper on Railway

1. New service from the same repo. **Start command:** `pnpm --filter @crier/keeper start`. Root directory: repo root.
2. Environment variables: `keeper/.env.example`. `PORT` is set by Railway and enables `GET /` health (`watching`, `resolved`, `lastScan`).
3. One instance is enough. A second instance is safe: a lost resolve race fails in preflight and costs nothing (TC-K03).

## Notifier on Railway (Telegram alerts)

1. Create a bot with @BotFather (its own bot, not the keeper's alert bot).
2. New service `@crier/notifier` from the same repo, root directory = repo root. **Start command:** `pnpm --filter @crier/notifier start`, `RAILPACK_BUILD_CMD=true`. Watch paths: `/notifier/**`, `/packages/core/**`, `/package.json`, `/pnpm-lock.yaml`, `/pnpm-workspace.yaml`, `/railpack.json`.
3. Variables: `notifier/.env.example`: `TELEGRAM_BOT_TOKEN`, the **same** `UPSTASH_REDIS_REST_URL`/`TOKEN` as Vercel (links and follows live there), `RPC_URL`, `SITE_URL`. No Solana keys.
4. On Vercel set `TELEGRAM_BOT_USERNAME` (without `@`): the portfolio then shows "Notify me on Telegram".
5. Run exactly one instance: Telegram allows one `getUpdates` poller per bot.

## G2: caller stake and copy-back vaults (program upgrade, 2026-12-08)

- **Program:** upgraded in place on devnet (slot 530619748, 421,120 bytes; the data account was auto-extended from 392,220). The upgrade only adds instructions and account types (`Stake`, `CopyVault`, `CopyPosition`) and appends error codes, so existing calls, profiles and config are untouched.
- **Keeper:** the same `@crier/keeper` service cranks `copy_execute`, `copy_settle` and `settle_stake` every scan (`VAULT_JOBS=0` turns it off). It pays rent for each copy position and the trader's YES/NO accounts (about 0.006 SOL), refunded at settlement.
- **App:** set `NEXT_PUBLIC_G2=1` on Vercel and redeploy to show the stake box (call page), the copy panel (caller profile), the vault list (`/me`) and the G2 line on `/stats`.
- **Smoke test:** `scripts/g2-smoke.ts` (results in `docs/devnet-smoke.md`).

**Rollback.** User funds now sit in program accounts (stake vaults, copy trader accounts), so never roll the program back while any exist:
1. Turn the UI off (`NEXT_PUBLIC_G2=` empty) so no new stakes or vaults open.
2. Let open calls end; the keeper settles stakes and copy positions. Followers close their vaults (or keep `copy_withdraw` working by not rolling back).
3. Check nothing is left: `fetchStakes` and `fetchCopyVaults` from `@crier/core` return empty.
4. Only then build the previous program (`git checkout a9e6376 -- programs/`, `wsl-anchor.sh build`) and run `wsl-deploy.sh deploy`.
A bug that needs a fix rather than a rollback is fixed forward: same upgrade path, accounts stay compatible as long as fields are only appended.

## Current setup (2026-12-06)

- **App on Vercel:** https://crier.trade (project `app`, root directory `app`; `www.crier.trade` 308-redirects to the apex; `crier-sol.vercel.app` still serves the same deployment so older links keep working). DNS for `crier.trade` is at Hostinger: `A @ 76.76.21.21`, `CNAME www cname.vercel-dns.com`. Production env: `NEXT_PUBLIC_SITE_URL`, `RPC_URL` (Helius devnet), `RPC_FALLBACK_URLS`, `RELAYER_SECRET_KEY`, `DRIP_SECRET_KEY`. Rate limits and daily budgets are shared across instances through Upstash Redis (`UPSTASH_REDIS_REST_URL`/`TOKEN`, free plan).
- **Keeper on Railway:** service `@crier/keeper` with `HOUSE_CALLS=1`. It costs about $0.05/day (~160 MB RAM).
- Moved to a new Railway account on 7 Dec 2026 (project `crier-project`, id `1d2ff5f4-…`). Only the keeper moved; the app runs on Vercel. Nothing to migrate besides config: calls, caller records and fees live on-chain, and the keeper is stateless (house-call pacing is read from chain).

## Railway reference

Project `crier-project`, service `@crier/keeper`, root directory = repo root.

- `railpack.json` forces the Node provider (the root `Cargo.toml` otherwise makes Railpack pick Rust, and `pnpm` is missing).
- Auto-deploy: the keeper tracks `main` on GitHub once the repo is connected (`serviceConnect` mutation; the Railway account needs GitHub access to the repo first). Watch paths live in the service settings (config-as-code `railway.json` is deprecated): `/keeper/**`, `/packages/core/**`, `/package.json`, `/pnpm-lock.yaml`, `/pnpm-workspace.yaml`, `/railpack.json`. Set them with `railway api` (`serviceInstanceUpdate` with `input.watchPatterns`); pass variables via `--variables @file.json`, because Windows PowerShell 5.1 strips the inner quotes of `--var` JSON.
- `@crier/keeper`: start `pnpm --filter @crier/keeper start`, variables `KEEPER_SECRET_KEY`, `RPC_URL`, `RPC_FALLBACK_URLS`, `HOUSE_CALLS=1`, `HOUSE_INTERVAL_MIN`, `RAILPACK_BUILD_CMD=true` (no build step; runs with `tsx`).
- Run only one keeper with `HOUSE_CALLS=1`: two keepers on the same key can both create a house call in the same scan. Extra resolve-only keepers are harmless.
- Manual deploy from a clean tree: `git archive HEAD` to a temp dir (extract with Windows `tar.exe`; Git's GNU tar cannot read `C:` paths), then `railway up <dir> --path-as-root -s <service>`.

## After deploy

- Open `/stats` and a call page; check the devnet banner and disclaimer.
- Paste a call link into Telegram or X to check the share card.
- Watch the keeper log for `resolve_ok` after the next call ends.
- Missed windows: no admin step. With `PYTH_API_KEY` set on the keeper, it posts the first Pyth update after `end_ts` (Benchmarks, then Hermes; `Authorization: Bearer`) through the Pyth Receiver and calls `resolve_call_exact`. `scripts/missed-calls.ts` lists calls waiting for it.
- Copy keeper: `config.keeper` must equal the keeper wallet, or copies pause (`vault_copies_paused reason=not_config_keeper`). Set with `CRIER_KEYPAIR=<admin> pnpm tsx scripts/set-keeper.ts <keeper pubkey>`.
- Drip SOL: `/api/drip` stops below 0.2 SOL in the drip wallet (`7JZe…3E`). Top it up from the dev wallet; the keeper refills only its mUSDC.
- Upgrades: run `scripts/wsl-predeploy-check.sh <name>` first (size vs program space, live binary dumped to `~/crier-backup/` for rollback).

## SOL runway (measured 2026-12-06 from on-chain history)

| Wallet | Pays for | Cost each | Balance | Lasts |
|---|---|---|---|---|
| keeper `6tvC…oT3b` | house calls (rent + fees); resolves cost ~0.000005 | 0.0307 SOL per house call | 2.47 SOL, stops house calls below 0.3 | `HOUSE_INTERVAL_MIN=240` → 6 calls/day → ~11.8 days (past 15 Dec). At 180 min it ran out around 14 Dec |
| relayer `9x6m…UcWu` | rent for user-created calls | 0.0300 SOL per call | 2.79 SOL | ~93 user calls |
| drip `7JZe…3E` | 0.01 SOL to each new wallet (after a human gesture) | 0.01 SOL | 1.83 SOL, floor 0.2 | ~163 new wallets; daily cap 1.5 SOL |

| drip `7JZe…3E` (mUSDC) | 100 mUSDC to a new wallet, only when the pm-AMM faucet refuses (`/api/drip/usdc`) | 100 mUSDC + ~0.002 SOL token account rent | 1,800 mUSDC on 7 Dec | The keeper claims 1,000 mUSDC from the faucet every 61 min for the drip wallet and itself (`FAUCET_REFILL`, default both; empty disables) |

Per call measured on 7 Dec (tx `3Jyh…iKc`): relayer 0.02997 SOL, caller 0.000703 SOL (their LP position account).

The devnet RPC airdrop is closed (410) (refused on 6 Dec), so top-ups come from https://faucet.solana.com (GitHub sign-in) or from the dev wallet. Re-measure with a read-only script that sums each wallet's balance changes per transaction kind.
