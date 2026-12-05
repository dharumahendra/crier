#!/bin/bash
# Build/test the Anchor workspace inside WSL on the native Linux filesystem
# (cargo on /mnt/d is very slow). Usage from Windows:
#   wsl -d Ubuntu-24.04 -e bash /mnt/d/Projects/crier/scripts/wsl-anchor.sh [build|test|unit|all] [test filter]
#   build: anchor build (+ copy IDL/types/Cargo.lock back)
#   unit:  cargo test --lib (pure Rust unit tests, no .so needed)
#   test:  cargo test (unit + LiteSVM integration; needs a prior build)
set -euo pipefail
source "$HOME/.cargo/env"
export PATH="$HOME/.local/share/solana/install/active_release/bin:$PATH"

SRC="${CRIER_SRC:-/mnt/d/Projects/crier}"
DST="${CRIER_BUILD_DIR:-$HOME/crier-build}"
PROGRAM_KEYPAIR="$HOME/.config/solana/crier-program.json"
MODE="${1:-all}"
FILTER="${2:-}"

mkdir -p "$DST"
rsync -a --delete \
  --exclude target --exclude node_modules --exclude .git --exclude .next \
  "$SRC/" "$DST/"

cd "$DST"
mkdir -p target/deploy
# Keep the program id stable: use the keypair kept outside the repo.
cp "$PROGRAM_KEYPAIR" target/deploy/crier-keypair.json

if [[ "$MODE" == "build" || "$MODE" == "all" ]]; then
  # Devnet (Agave 4.5) activated SIMD-0500 (slot 528,768,000): new deployments
  # must be SBPFv3. v3 needs platform-tools >= v1.52 (we pin v1.58).
  # --arch must not reach the host-side IDL build, so build the IDL separately.
  cargo build-sbf --manifest-path programs/crier/Cargo.toml \
    --arch "${SBPF_ARCH:-v3}" --tools-version "${SBPF_TOOLS:-v1.58}" \
    --sbf-out-dir target/deploy
  mkdir -p target/idl target/types
  anchor idl build -p crier -o target/idl/crier.json -t target/types/crier.ts
  cp Cargo.lock "$SRC/Cargo.lock"
  mkdir -p "$SRC/target/idl" "$SRC/target/types"
  cp target/idl/*.json "$SRC/target/idl/" 2>/dev/null || true
  cp target/types/*.ts "$SRC/target/types/" 2>/dev/null || true
  # Committed copy for the TS packages (target/ is gitignored).
  mkdir -p "$SRC/packages/core/src/idl"
  cp target/idl/crier.json target/types/crier.ts "$SRC/packages/core/src/idl/"
fi
if [[ "$MODE" == "unit" ]]; then
  cargo test -p crier --lib -- --nocapture $FILTER
fi
if [[ "$MODE" == "test" || "$MODE" == "all" ]]; then
  cargo test -p crier -- --nocapture --test-threads=1 $FILTER
fi
