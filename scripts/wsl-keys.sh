#!/bin/bash
# Create the relayer and keeper keypairs (outside the repo) and fund them from
# the dev wallet on devnet. Idempotent: existing keypairs are kept.
# Usage: wsl -d Ubuntu-24.04 -e bash /mnt/d/Projects/crier/scripts/wsl-keys.sh [relayer_sol] [keeper_sol] [drip_sol]
set -euo pipefail
BIN="$HOME/.local/share/solana/install/active_release/bin"
URL="${RPC_URL:-https://api.devnet.solana.com}"
DIR="$HOME/.config/solana"
DEV="$DIR/crier-dev.json"
RELAYER_SOL="${1:-0}"
KEEPER_SOL="${2:-0}"
DRIP_SOL="${3:-0}"

for name in relayer keeper drip; do
  kp="$DIR/crier-$name.json"
  if [[ ! -f "$kp" ]]; then
    "$BIN/solana-keygen" new --no-bip39-passphrase --silent -o "$kp" >/dev/null
    chmod 600 "$kp"
    echo "created $name"
  fi
done

fund() {
  local to="$1" sol="$2"
  if [[ "$sol" != "0" ]]; then
    "$BIN/solana" transfer -u "$URL" -k "$DEV" --allow-unfunded-recipient "$to" "$sol" >/dev/null
  fi
}
fund "$("$BIN/solana-keygen" pubkey "$DIR/crier-relayer.json")" "$RELAYER_SOL"
fund "$("$BIN/solana-keygen" pubkey "$DIR/crier-keeper.json")" "$KEEPER_SOL"
fund "$("$BIN/solana-keygen" pubkey "$DIR/crier-drip.json")" "$DRIP_SOL"

for name in dev relayer keeper drip; do
  kp="$DIR/crier-$name.json"
  echo "$name $("$BIN/solana-keygen" pubkey "$kp") $("$BIN/solana" balance -u "$URL" "$("$BIN/solana-keygen" pubkey "$kp")")"
done
