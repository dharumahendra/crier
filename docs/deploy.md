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

## After deploy

- Open `/stats` and a call page; check the devnet banner and disclaimer.
- Paste a call link into Telegram or X to check the share card.
- Watch the keeper log for `resolve_ok` after the next call ends.
- Missed windows: `scripts/admin-resolve-stale.ts` (dry run first, then `--apply`), logged in `docs/stale-log.md`.
