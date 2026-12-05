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

### Devnet requires SBPFv3 (found 2026-12-05)

Devnet runs Agave 4.5 and activated **SIMD-0500 "Disable deployment of SBPF v0, v1 and v2"**
(feature `B8JJXCy5amZyWG9r7EnUYLwzXSXTxG7GZ1qZ1qggo83g`, slot 528,768,000). Old programs such as
pm-AMM (v0) keep running, but **new deployments must be SBPFv3**. Symptom: `solana program deploy`
fails at the final step with `invalid account data for instruction` and the simulation log
`Detected sbpf_version required by the executable which are not enabled`.

| Step | How |
|---|---|
| Build | `cargo build-sbf --arch v3 --tools-version v1.58` (platform-tools v1.51 has no v3 `core`/`std`). `scripts/wsl-anchor.sh` does this; the IDL is built separately with `anchor idl build` because `--arch` breaks the host-side IDL build |
| Test | LiteSVM **0.18.3** (Agave 4.3 runtime). LiteSVM 0.10 rejects the v3 ELF with `InvalidAccountData` |
| Deploy | Agave **4.3.2** CLI (the 3.0.14 CLI refuses v3 ELFs locally). `scripts/wsl-deploy.sh` installs it next to 3.0.14 and calls it by path |

Release profile uses `opt-level = "z"` (binary 261 KB; with 50% headroom the programdata account costs 1.01 SOL on devnet, measured).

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

## Devnet deployment

| Item | Value |
|---|---|
| Program | `H4LQaHTtecbi9vJ5MCuEb4ZKJqfZFcsKGsP9utXgSd8r` (upgrade authority = dev wallet) |
| Config PDA | `8XFkeHmvtPZWrUTXehnpkruQtSMaC2FGZiz6Z3dr79Qd` (admin + treasury = dev wallet) |
| Feeds | SOL σ 8367 bps, delay 75 s · BTC σ 7803 bps, delay 150 s (30-day realized vol, Coinbase daily closes 2026-11-05..12-05) |

```powershell
# from Windows; the keypair stays in WSL
$env:CRIER_KEYPAIR = '\\wsl.localhost\Ubuntu-24.04\home\<user>\.config\solana\crier-dev.json'
pnpm --filter @crier/scripts init-config            # add --update to change params
powershell -File scripts/run-smoke.ps1              # detached E2E smoke, log in target/smoke.log
```

Create tx (create_call + authority ATA + deposit_liquidity) measured on devnet: **1156 B** of the
1232 B limit and **~777k CU** (pm-AMM `deposit_liquidity` is heavy), so set the CU limit to 1.4M.
Keep market names short; a longer name or extra instruction needs an address lookup table.
