#!/bin/bash
# Deploy (or upgrade) the crier program to devnet from the WSL build dir.
# Usage: wsl -d Ubuntu-24.04 -e bash /mnt/d/Projects/crier/scripts/wsl-deploy.sh [check|deploy]
# Devnet only accepts SBPFv3 deployments (SIMD-0500), and the Agave 3.0 CLI
# rejects v3 ELFs locally, so deploys use a separate Agave 4.x CLI.
set -euo pipefail
source "$HOME/.cargo/env"
DEPLOY_CLI_VERSION="${DEPLOY_CLI_VERSION:-4.3.2}"
REL="$HOME/.local/share/solana/install/releases/$DEPLOY_CLI_VERSION/solana-release/bin"
if [[ ! -x "$REL/solana" ]]; then
  # agave-install switches the active release; switch back to the build pin.
  agave-install init "$DEPLOY_CLI_VERSION"
  agave-install init 3.0.14
fi
SOLANA="$REL/solana"
KEYGEN="$REL/solana-keygen"

DST="${CRIER_BUILD_DIR:-$HOME/crier-build}"
URL="${RPC_URL:-https://api.devnet.solana.com}"
WALLET="$HOME/.config/solana/crier-dev.json"
SO="$DST/target/deploy/crier.so"
KP="$DST/target/deploy/crier-keypair.json"
MODE="${1:-check}"

cd "$DST"
SIZE=$(stat -c %s "$SO")
MAXLEN=$((SIZE * 3 / 2)) # 50% headroom for upgrades; extend later if needed
echo "cli: $($SOLANA --version)"
echo "program: $($KEYGEN pubkey "$KP")  size: $SIZE bytes  max-len: $MAXLEN"
echo "wallet: $($KEYGEN pubkey "$WALLET")  balance: $($SOLANA balance -u "$URL" -k "$WALLET")"

if [[ "$MODE" == "deploy" ]]; then
  $SOLANA program deploy -u "$URL" -k "$WALLET" \
    --program-id "$KP" --max-len "$MAXLEN" \
    --with-compute-unit-price 10000 "$SO"
  $SOLANA program show -u "$URL" "$($KEYGEN pubkey "$KP")"
  echo "wallet balance after: $($SOLANA balance -u "$URL" -k "$WALLET")"
fi
