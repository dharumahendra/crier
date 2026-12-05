#!/bin/bash
# Dump on-chain programs and Pyth feed accounts from devnet into tests/fixtures.
# Run from the repo root inside WSL: bash scripts/dump-fixtures.sh
set -euo pipefail
export PATH="$HOME/.local/share/solana/install/active_release/bin:$PATH"
URL="${RPC_URL:-https://api.devnet.solana.com}"
OUT="tests/fixtures"
mkdir -p "$OUT"

solana program dump -u "$URL" GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y "$OUT/pm_amm.so"
solana program dump -u "$URL" metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s "$OUT/token_metadata.so"
solana program dump -u "$URL" rec5EKMGg6MxZYaMdyBfgwp4d5rB9T1VQH5pJv5LtFJ "$OUT/pyth_receiver.so"

# Sponsor price feed accounts (PriceUpdateV2, owned by the Pyth Receiver)
solana account -u "$URL" 7UVimffxr9ow1uXYxsr4LHAcV58mLzhmwaeKvJ1pjLiE --output json > "$OUT/sol_feed.json"
solana account -u "$URL" 4cSM2e6rvbGQUFiJbqytoVMi5GgghSMr8LwVrT9VPSPo --output json > "$OUT/btc_feed.json"

# mUSDC mint (copied into LiteSVM, mint authority replaced by the test)
solana account -u "$URL" 3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ --output json > "$OUT/musdc_mint.json"

ls -la "$OUT"
