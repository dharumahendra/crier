#!/bin/bash
# Before an upgrade: compare the new .so with the deployed program's space,
# show the upgrade wallet balance, and dump the live binary for rollback.
# Usage: wsl -d Ubuntu-24.04 -e bash /mnt/d/Projects/crier/scripts/wsl-predeploy-check.sh <backup-name>
set -euo pipefail
source "$HOME/.cargo/env"
S="$HOME/.local/share/solana/install/releases/4.3.2/solana-release/bin/solana"
URL="${RPC_URL:-https://api.devnet.solana.com}"
PID=H4LQaHTtecbi9vJ5MCuEb4ZKJqfZFcsKGsP9utXgSd8r
NAME="${1:-before-upgrade}"
echo "new so bytes: $(stat -c %s "$HOME/crier-build/target/deploy/crier.so")"
"$S" program show -u "$URL" "$PID"
echo "upgrade wallet: $("$S" balance -u "$URL" -k "$HOME/.config/solana/crier-dev.json")"
mkdir -p "$HOME/crier-backup"
"$S" program dump -u "$URL" "$PID" "$HOME/crier-backup/crier-$NAME.so"
echo "backup bytes: $(stat -c %s "$HOME/crier-backup/crier-$NAME.so") at ~/crier-backup/crier-$NAME.so"
