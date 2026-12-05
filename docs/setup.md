# Development setup

## Toolchain (verified 2026-12-05)

Solana programs are built inside **WSL Ubuntu 24.04**. JS tooling runs on Windows.

| Tool | Version | Notes |
|---|---|---|
| WSL distro | Ubuntu 24.04 (glibc 2.39) | Ubuntu 20.04 (glibc 2.31) **does not work**: `agave-install-init` requires `GLIBC_2.32`–`2.34` |
| Rust | 1.100.1 (rustup, minimal profile) | |
| Solana / Agave CLI | **3.0.14** | Same as pm-AMM. `cargo build-sbf` 3.0.14 uses platform-tools v1.51 |
| Anchor CLI | **1.0.1** via `avm` 1.2.2 | `avm use 1.0.1` switches Agave to 3.1.10; switch back with `agave-install init 3.0.14` |
| Node | 24.x (Windows) | |
| pnpm | 9.15.4 (Windows) | |

### Install (WSL Ubuntu 24.04)

```bash
sudo apt-get install -y build-essential pkg-config libssl-dev libudev-dev curl git
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y --profile minimal
sh -c "$(curl -sSfL https://release.anza.xyz/v3.0.14/install)"
cargo install --git https://github.com/solana-foundation/anchor avm --force --locked
avm install 1.0.1 && avm use 1.0.1
agave-install init 3.0.14   # avm switches Agave to 3.1.10; pin back to 3.0.14
```

### Windows → WSL gotcha

Windows PowerShell 5.1 strips embedded double quotes when passing arguments to `wsl.exe`.
Put multi-step WSL commands in a script file and run `wsl -d Ubuntu-24.04 --cd /mnt/d/Projects/crier -e bash <script>`.

## Dev keypair

- Path (WSL): `~/.config/solana/crier-dev.json`, never committed.
- `solana config set --url https://api.devnet.solana.com --keypair ~/.config/solana/crier-dev.json`
- mUSDC: `POST https://pm-amm-devnet.vercel.app/api/faucet` with `{"wallet":"<pubkey>"}` (1,000 mUSDC/hour). SOL from that faucet may be skipped (`solSkipped: "reserve"`).
- Devnet SOL: `solana airdrop` is often rate-limited; use https://faucet.solana.com instead.

## Test fixtures

`bash scripts/dump-fixtures.sh` (inside WSL, from repo root) dumps into `tests/fixtures/`:

| File | Source |
|---|---|
| `pm_amm.so` | `GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y` |
| `token_metadata.so` | `metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s` |
| `pyth_receiver.so` | `rec5EKMGg6MxZYaMdyBfgwp4d5rB9T1VQH5pJv5LtFJ` |
| `sol_feed.json` / `btc_feed.json` | Sponsor `PriceUpdateV2` accounts (Full verification) |
| `musdc_mint.json` | mUSDC mint `3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ` |

`idls/pm_amm.json` is copied from `sparkfun-labs/pm-amm` (`idl/pm_amm.json`).
