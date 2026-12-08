# Crier: Rencana Implementasi

> **Untuk agen (Claude Code):** kerjakan task **berurutan**, satu per satu. Setiap task: tulis test yang gagal → jalankan → implementasi minimal → jalankan sampai hijau → commit. Centang checkbox (`- [x]`) saat selesai. Jangan lompat ke fase berikutnya sebelum **gate** fase sekarang lulus. Sumber kebenaran desain: [`docs/superpowers/specs/2026-12-05-crier-design.md`](../specs/2026-12-05-crier-design.md) (selanjutnya "spec"). Konteks proyek: [`CLAUDE.md`](../../../CLAUDE.md).

**Tujuan:** Crier live di Solana devnet sebelum **Rab 9 Des 2026 03:00 WIB** (deadline submit 04:00 WIB = Sel 8 Des 16:00 ET): caller membuat call harga SOL/BTC → market pm-AMM dengan PDA Crier sebagai authority → follower Back/Fade → keeper meresolve dari akun price feed sponsor Pyth → pemenang claim → caller menarik fee.

**Arsitektur singkat:** program Anchor `crier` (CPI ke pm-AMM) + paket TS `core` (PDA, harga wajar, builder transaksi) + Next.js `app` (UI, relayer, OG image, webhook) + worker `keeper` + Supabase sebagai cache. Detail: spec §4.

**Stack (terverifikasi 5 Des 2026):** Anchor 1.0.1, Solana 3.0.14 (sama dengan pm-AMM), `@pm-amm/sdk` + `@anchor-lang/core` + `@solana/web3.js` v1 (satu salinan) + `@solana/spl-token`, `pyth-solana-receiver-sdk`, LiteSVM, Next.js 15, Tailwind, Supabase, Vitest, Playwright.

**Konstanta devnet (jangan diganti tanpa cek ulang):**

| Nama | Nilai |
|---|---|
| pm-AMM program | `GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y` |
| mUSDC mint (6 desimal) | `3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ` |
| pm-AMM DAO (fee 50%) | `4qXyczAr5DuBVaHUwmZT5Xt6hgQ6RwqBYcFGtrv8QEph` |
| Metaplex Token Metadata | `metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s` |
| Pyth Receiver | `rec5EKMGg6MxZYaMdyBfgwp4d5rB9T1VQH5pJv5LtFJ` |
| SOL/USD feed account (sponsor, shard 0) | `7UVimffxr9ow1uXYxsr4LHAcV58mLzhmwaeKvJ1pjLiE` · feed id `ef0d8b6fda2ceba41da15d4095d1da392a0d2f8ed0c6c7bc0f4cfac8c280b56d` |
| BTC/USD feed account | `4cSM2e6rvbGQUFiJbqytoVMi5GgghSMr8LwVrT9VPSPo` · feed id `e62df6c8b4a85fe1a67db44dc12de5db330f7ac66b72dc658afedf0f4a415b43` |
| Faucet pm-AMM | `POST https://pm-amm-devnet.vercel.app/api/faucet` body `{"wallet":"<pubkey>"}` (1.000 mUSDC, 1×/jam) |
| Burner kit | `https://predict-pm-amm.dev/burner/burner.ts`, `.../useBurnerWallet.ts` |

**Fakta yang membentuk desain (spec §12):**
1. `initialize_market` memakai `authority` sebagai **Signer dan payer** → Caller authority PDA `["authority", caller]` harus **tanpa data, owner System Program, berisi lamport**. `create_call` men-top-up lamport-nya dari fee payer sebelum CPI.
2. Hermes butuh API key → resolusi **hanya** dari akun price feed sponsor (alamat di `Config`), 1 transaksi, tanpa Hermes.
3. Feed sponsor devnet: SOL update ±40 s, BTC ±60–100 s. ETH/JUP terlalu jarang → MVP hanya SOL & BTC. Window publikasi: SOL 75 s, BTC 150 s.
4. dial.to mati (503) → Blinks P2, distribusi lewat link + kartu OG + deeplink Solflare.
5. SDK pm-AMM sudah menurunkan `creator_usdc` dengan `allowOwnerOffCurve = true`; `send.swap` jalan untuk market ber-authority PDA.

---

## Struktur repo target

```
D:\Projects\crier\
├─ CLAUDE.md
├─ package.json / pnpm-workspace.yaml
├─ programs/crier/                 # Anchor program
│  ├─ Cargo.toml
│  └─ src/{lib.rs, state.rs, errors.rs, events.rs, price.rs, pricing_check.rs,
│          instructions/{init_config,update_config,create_call,resolve_call,
│                        withdraw_fees,mark_stale,admin_resolve_stale}.rs}
├─ idls/pm_amm.json                # IDL pm-AMM untuk declare_program!
├─ tests/                          # Rust integration test LiteSVM
│  └─ fixtures/{pm_amm.so, token_metadata.so, pyth_receiver.so, sol_feed.json, btc_feed.json}
├─ packages/core/                  # TS: konstanta, PDA, harga wajar, builder tx, decoder
├─ app/                            # Next.js: UI, /api/relay, /api/og, /api/helius
├─ keeper/                         # worker Node: resolve + house call
├─ supabase/migrations/
└─ docs/
```

---

## Fase 0 · Fondasi & spike (Sab 5 Des malam) — GATE: TC spike hijau

### T0.1 Repo & monorepo
- [x] `git init`, `.gitignore` (node_modules, target, .env*, *.json keypair, .anchor, test-ledger).
- [x] `pnpm-workspace.yaml` dengan `packages/*`, `app`, `keeper`.
- [x] Commit: `chore: init monorepo`.

### T0.2 Toolchain (WSL Ubuntu)
Program dibangun di WSL karena `cargo build-sbf` tidak berjalan baik di Windows native.
- [x] Di WSL: pasang Rust (rustup), Solana CLI **3.0.14** (installer resmi Anza `https://release.anza.xyz`), Anchor **1.0.1** via `avm`.
- [x] Verifikasi: `solana --version`, `anchor --version`, `cargo build-sbf --version`.
- [x] Jika platform-tools gagal karena versi glibc di Ubuntu 20.04, pasang distro WSL Ubuntu 24.04 dan ulangi. Catat hasilnya di `docs/setup.md`. (20.04 gagal: GLIBC_2.34 → pakai Ubuntu 24.04.)
- [x] Buat keypair dev (`~/.config/solana/crier-dev.json`), isi devnet SOL lewat faucet pm-AMM / faucet.solana.com. **Jangan** commit keypair. (Keypair `EDdHdMPdEExj7rV5QLs3LkN6AjjkVtkgaBMewgGUWDZd` + 1.000 mUSDC sudah ada; SOL devnet belum, airdrop kena rate limit.)

### T0.3 Fixture dari devnet
- [x] `solana program dump -u devnet GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y tests/fixtures/pm_amm.so`
- [x] Sama untuk `metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s` → `token_metadata.so`, `rec5EKMGg6MxZYaMdyBfgwp4d5rB9T1VQH5pJv5LtFJ` → `pyth_receiver.so`.
- [x] `solana account -u devnet 7UVimffxr9ow1uXYxsr4LHAcV58mLzhmwaeKvJ1pjLiE --output json > tests/fixtures/sol_feed.json` (dan BTC). (Semua lewat `scripts/dump-fixtures.sh`.)
- [x] Salin IDL pm-AMM ke `idls/pm_amm.json` (dari repo `sparkfun-labs/pm-amm` folder `idl/`, atau `anchor idl fetch` jika tersedia on-chain).
- [x] Mint mUSDC lokal di LiteSVM: buat mint dengan alamat mUSDC lewat `set_account` (data mint dengan mint authority test) supaya builder TS dan program memakai alamat yang sama. (pm-AMM menerima mint SPL apa pun; saldo test di-set langsung lewat `set_token_account`.)

### T0.4 Spike: CPI dengan PDA authority di LiteSVM
Pola ini sudah terbukti di chain (spec §12.1); spike memastikan **kode kita** benar sebelum membangun di atasnya.
- [x] `anchor init`-style skeleton `programs/crier` dengan satu instruksi sementara `spike_create(market_id)` yang: transfer lamport dari `payer` ke PDA `["authority", caller]` → CPI `pm_amm::initialize_market` dengan `invoke_signed`.
- [x] Test Rust (LiteSVM): load 3 `.so`, jalankan `spike_create`, lalu `deposit_liquidity` (caller), `swap` (user lain, `creator_usdc` = ATA off-curve PDA), majukan clock melewati `end_ts`, jalankan `spike_resolve` (CPI `resolve_market`).
- [x] Assert: `market.authority == pda`, PDA owner = System Program & data 0, ATA PDA menerima 1% dari swap, `market.resolved == true`.
- [x] **Gate:** test hijau → **GO** (5 Des 2026). Angka terukur: create 143k CU; relayer membayar ±0,041 SOL; metadata 607 B/akun + **protocol fee Metaplex 0,01 SOL per metadata** (2× per market, ikut ditanggung top-up).
- [x] Commit: `test: spike PDA authority CPI into pm-AMM`.

Petunjuk kode (sesuaikan dengan IDL yang di-generate):
```rust
declare_program!(pm_amm); // membaca idls/pm_amm.json

let seeds: &[&[u8]] = &[b"authority", caller.key.as_ref(), &[bump]];
anchor_lang::system_program::transfer(
    CpiContext::new(system_program.to_account_info(), Transfer { from: payer, to: authority_pda }),
    topup_lamports,
)?;
pm_amm::cpi::initialize_market(
    CpiContext::new_with_signer(pm_amm_program, pm_amm::cpi::accounts::InitializeMarket { authority: authority_pda, /* market, mints, vault, metadata, programs */ }, &[seeds]),
    market_id, end_ts, name, initial_price_bps,
)?;
```

---

## Fase 1 · Program `crier` (Min 6 Des) — GATE: semua TC-P P0 hijau + deploy devnet

Untuk semua task: test di `tests/` (LiteSVM). Nomor TC mengacu ke spec §9.1.

### T1.1 State, error, event
- [x] `state.rs`: `Config` (+ `FeedEntry { feed_id: [u8;32], symbol: [u8;8], price_account: Pubkey, sigma_bps: u32, max_publish_delay: i64 }`, maks 16), `CallerProfile`, `Call`, enum `Direction`, `CallStatus`, `Outcome`. Field sesuai spec §4.2. (+ `Config.collateral_mint`, `CallerProfile.calls_admin_resolved`, `Call.created_publish_time/initial_price_bps/resolved_expo/resolved_publish_time`.)
- [x] `errors.rs`: `StalePrice, FeedNotAllowed, WrongPriceAccount, EndTooSoon, EndTooFar, TargetOutOfBand, TooManyOpenCalls, BadInitialPrice, NotExpired, AlreadyResolved, FeedMismatch, OutsideWindow, InsufficientVerification, NotStale, Unauthorized` (+ `MathOverflow, InvalidConfig, WrongCollateralMint, CallStale, NoFees, InvalidTarget`).
- [x] `events.rs`: `CallCreated, CallResolved, FeesWithdrawn`.
- [x] Commit.

### T1.2 Modul harga (fungsi murni, unit test dulu)
- [x] `price.rs`: `normalize(price, expo, target_expo) -> Result<i128>` (checked), `outcome(direction, price, target) -> Outcome` (seri = NO), `read_feed(account, feed_entry, now) -> PriceView` yang mengecek owner Pyth Receiver, alamat = `price_account`, `feed_id`, `VerificationLevel::Full`. (Nama aktual: `to_common_expo`, `outcome`, `read_price`; `pyth-solana-receiver-sdk` 2.0.0 kompatibel anchor 1.x.)
- [x] `pricing_check.rs`: validasi `initial_price_bps` (300–9700 + konsistensi arah, spec §4.4).
- [x] Unit test: TC-P11–P14, P21 (eksponen beda), nilai ekstrem overflow, aturan konsistensi arah.
- [x] Commit.

### T1.3 `init_config` / `update_config`
- [x] Test TC-P24 (non-admin ditolak) + happy path.
- [x] Implementasi. Commit.

> T1.3–T1.7 di-commit sebagai satu commit (`feat(program): ...`) karena instruksinya saling bergantung di `lib.rs`; test ditulis per TC di `programs/crier/tests/{config,create_call,resolve_call,withdraw_fees,stale}.rs`.

### T1.4 `create_call`
Urutan langkah: spec §4.3. Akun: `caller` (signer), `payer` (signer, relayer), `config`, `caller_authority` (PDA tanpa data, `SystemAccount`), `caller_profile` (`init_if_needed`), `call` (`init`, seeds `["call", pm_market]`), `price_account`, semua akun `initialize_market` pm-AMM, program pm-AMM/Metaplex/System/Token, `rent`.
- [x] Test dulu: TC-P01, P02, P03, P04, P05, P06, P07, P08 (P1), P28 (top-up), plus `WrongPriceAccount`. (+ FeedMismatch, Partial, BadInitialPrice, WrongCollateralMint, caller bayar sendiri.)
- [x] Top-up = Σ rent-exempt (Market 443 B, 2 Mint 82 B, TokenAccount 165 B, 2 × (Metadata ≤ 679 B + fee Metaplex 10.000.000 lamport)) + rent-exempt 0 B − saldo PDA, dihitung `Rent::get()`. Terukur di spike: metadata aktual 607 B; surplus (679−607) tetap tinggal di PDA dan mengurangi top-up call berikutnya. Fungsi `required_authority_lamports` di `instructions/spike.rs` dipindah ke modul bersama.
- [x] Implementasi sampai hijau. Commit. (Biaya relayer terukur: call pertama 0,0449 SOL, call berikutnya 0,0416 SOL.)

### T1.5 `resolve_call`
- [x] Test dulu: TC-P10–P20, P25 (alur penuh + claim lewat pm-AMM `claim_winnings`).
- [x] Buat helper test yang menulis akun `PriceUpdateV2` sintetis (owner Pyth Receiver) di alamat feed dengan `publish_time` dan harga yang diatur, berbasis fixture JSON. (Diserialisasi lewat tipe SDK `PriceUpdateV2`.)
- [x] Implementasi: window `[end_ts, end_ts + feed.max_publish_delay]`, CPI `resolve_market` ditandatangani PDA, update `Call` + `CallerProfile`, emit event. Commit.
- Catatan: `claim_winnings` pm-AMM = **settle**: membakar semua token YES+NO, membayar sisi menang 1:1, menutup token account kosong; argumen `amount` diabaikan. Pihak kalah bisa memanggilnya (payout 0). UI cukup satu tombol "Settle/Claim".

### T1.6 `withdraw_fees`
- [x] Test TC-P22, P23. Transfer dari ATA PDA (signer PDA) → treasury `fee_split_bps`, sisa → caller. Commit.

### T1.7 `mark_stale` & `admin_resolve_stale`
- [x] Test TC-P26, P27. Implementasi. Commit.

### T1.8 Deploy devnet
- [x] `anchor build` (WSL), `anchor deploy -u devnet`. Simpan program ID di `packages/core/src/constants.ts` dan `Anchor.toml`.
  - Temuan: devnet (Agave 4.5) mengaktifkan **SIMD-0500**, sehingga deploy baru wajib **SBPFv3**. Build `cargo build-sbf --arch v3 --tools-version v1.58`, test LiteSVM 0.18.3, deploy dengan CLI Agave 4.3.2 (detail di `docs/setup.md`). Deploy slot 529.795.482, biaya ±1,01 SOL.
- [x] Skrip `scripts/init-config.ts`: SOL (delay 75 s), BTC (delay 150 s), `max_create_age` 180, `fee_split_bps` 2000, `void_after` 86400, `max_open_calls` 10, `sigma_bps` dari realized vol 30 hari (hitung sekali, tulis nilai di skrip). → SOL 8367, BTC 7803 (di `packages/core/src/constants.ts`). Config `8XFkeHmv…` admin terverifikasi.
- Catatan T2.3: tx create (create_call + ATA + deposit) = **1156/1232 B** dan **777k CU**. Margin byte tipis, jadi nama market harus pendek; jika butuh instruksi tambahan, pakai address lookup table.
- [x] Skrip `scripts/smoke-devnet.ts`: buat call SOL 16 menit → swap kecil → tunggu → resolve → claim. Simpan signature di `docs/devnet-smoke.md`.
- [x] **Gate:** smoke sukses di devnet (5 Des 2026 23:22 WIB). Create + deposit 1 tx (relayer 0,030 SOL), creator fee 1% masuk ATA PDA, feed publish 23 s setelah `end_ts` (window 75 s) → resolve YES permissionless, settle, withdraw 80/20, LP residual. Commit.
  - Catatan T3.3: `claim_lp_residuals` mengirim token YES/NO ke caller, jadi caller perlu `claim_winnings` sesudahnya untuk mengubah sisi menang menjadi mUSDC. UI "tarik sisa LP" = residuals + settle dalam satu tx.

---

## Fase 2 · Paket `core` (Min 6 Des malam)

### T2.1 Konstanta, PDA, decoder
- [x] `constants.ts` (tabel di atas + program ID crier), `pda.ts` (`callerAuthority`, `callerProfile`, `callPda`, `configPda`, ATA off-curve authority), `decode.ts` (decode `Call`, `CallerProfile`, `PriceUpdateV2` dari akun feed). (+ `accounts.ts`: `decodeConfig`, `callPhase` untuk UI; `validate.ts`: cermin cek `create_call` dengan buffer waktu.)
- [x] Vitest (snapshot akun devnet asli dari smoke). Commit.

### T2.2 Harga wajar
- [x] `fairPrice.ts`: `initialPriceBps({spot, target, endTs, now, sigma, direction})` = Φ(ln(S/K)/(σ√τ)) (Below = 1 − …), clamp 300–9700. Test: S = K → 5000 ±100 (TC-P09), arah konsisten dengan `pricing_check.rs`.
- [x] Commit.

### T2.3 Builder transaksi
- [x] `buildCreateCallIxs({caller, payer, asset, direction, target, endTs, liquidityUsdc, name})`: ComputeBudget 1,4M + `create_call` + create-ATA idempotent PDA (payer relayer) + `deposit_liquidity`. `pickMarketId` = acak 53-bit (aman sebagai number JS), cek PDA market belum terpakai. Target disimpan dalam sen (expo −2), nama default ≤ 32 byte.
- [x] `buildResolveIx`, `buildMarkStaleIx`, `buildWithdrawFeesIxs`, `buildBuyIxs` (Back/Fade), `buildSettleIxs`, `buildLpExitIxs` (residuals + settle). Semua mengembalikan instruksi (bukan tx) dan tidak memanggil RPC.
- [x] Test snapshot (13) + `scripts/verify-builders.ts` mensimulasikan semuanya di devnet (create 921k CU/1067 B, swap 697k CU). Commit.
- **Temuan kuotasi:** reserve pm-AMM tersimpan per `last_accrual_ts`, dan swap meng-accrue dulu. Resep SDK (`estimateSwapOutput` langsung ke reserve) meleset **+31%** di market yang diam berhari-hari, sehingga swap dengan slippage 1% akan selalu gagal (6007). `quoteBuy` meniru `compute_accrual` dan cocok dengan simulasi on-chain < 0,1 bps (18 swap). Kuotasi jual (YES→USDC) belum ada; kerjakan di T3.3 bila fitur jual diambil.

---

## Revisi 5 Des 23:50 WIB (setelah Fase 2, lebih cepat 1 hari)

**Scope: maksimal.** MVP §7.1 + semua P1 §7.2. Urutan tetap: alur inti dulu, P1 sesudah gate Fase 3.

**Jadwal baru:**

| Waktu | Target |
|---|---|
| Min 6 Des | T3.1–T3.4 (app, Back/Fade/jual, relayer + form), T4.1 keeper (wajib hidup sebelum call nyata pertama) |
| Sen 7 Des pagi | T3.5–T3.8, gate E2E Playwright, deploy Vercel + Railway |
| Sen 7 Des siang | **Soft launch** (user sebagai caller pertama + komunitas pm-AMM/Solana) |
| Sel 8 Des | P1 (leaderboard, Phoenix mark price, house call), perbaikan dari feedback, README, video |
| Rab 9 Des ≤ 03:00 WIB | Submit |

**Keputusan operasional:**
- [x] **Kunci terpisah** (`scripts/wsl-keys.sh`, di `~/.config/solana/`, tidak pernah di repo): `crier-relayer` `9x6mop9vqjYzDWTEQhXwBaL7P7K2vDERw5YK2YDVUcWu` (3 SOL, **tanpa token account**, hanya fee payer/rent `create_call`), `crier-keeper` `6tvCZY9cmf8LcthyNegoi3LfTKF9TDL2Sn5TaMxaoT3b` (1,5 SOL, resolve + house call). Wallet dev tetap admin + upgrade authority dan tidak pernah dipasang di server.
- **Anggaran SOL:** 1 call = 0,030–0,045 SOL rent yang tidak kembali. Relayer punya batas global harian (`RELAYER_DAILY_CALLS`, default 60 sejak 7 Des; awalnya 40) dan berhenti bila saldo < 0,15 SOL (awalnya 0,5). House call maks 2 per 4 jam.
- **Indexer disederhanakan:** tanpa Supabase/Helius webhook. Data dibaca langsung dari chain (`getProgramAccounts` program crier, `getSignaturesForAddress` per market) dengan cache di server. Upstash Redis untuk rate limit relayer + teks alasan (thesis); fallback memori lokal saat dev.

## Fase 3 · Aplikasi web (Min 6 – Sen 7 Des) — GATE: E2E caller → follower → resolve → claim di devnet

### T3.1 Scaffold
- [x] `app/` Next.js 15 + TS + Tailwind. Banner devnet + disclaimer di layout (TC-N05).
- [x] Ambil burner kit pm-AMM (`burner.ts`, `useBurnerWallet.ts`), Wallet Standard adapter (Solflare, Phantom, Backpack). Pastikan satu salinan `@solana/web3.js` (`pnpm why @solana/web3.js`).
- [x] TC-W01, W02. Commit.

### T3.2 Feed & halaman call
- [x] `/` feed: aktif / segera berakhir / selesai, filter SOL/BTC (TC-W03). Data: Supabase jika ada, fallback `getProgramAccounts` program crier.
- [x] `/c/[callPda]`: harga live (subscribe akun feed sponsor via WebSocket RPC), Lightweight Charts, target, odds dari reserves (`priceFromReserves`), waktu tersisa, harga saat dibuat, posisi wallet caller (TC-W04).
- [x] Commit.

### T3.3 Back / Fade / jual / claim / resolve
- [x] Preset $1/$5/$20 + input bebas, kuotasi + slippage, auto-requote sekali saat error 6007 (TC-W05, W06, W07).
- [x] Jual (YES/NO → mUSDC): `quoteSell` meniru accrue + fee 2% dari output curve; verifikasi dengan `simulateTransaction` seperti `quoteBuy` sebelum dipakai UI.
- [x] Tombol Resolve setelah `end_ts` (TC-W10), Claim + tarik sisa LP (TC-W11).
- [x] Commit.

### T3.4 Relayer + form buat call
- [x] `POST /api/relay`: terima tx base64 yang sudah ditandatangani caller → validasi allowlist (spec §4.6) → wajib signer caller → fee payer = relayer → simulasi → co-sign → kirim. Rate limit 5/jam/wallet, 20/jam/IP (Upstash atau tabel Supabase).
- [x] Aturan validator tambahan (selain §4.6): relayer **hanya** boleh muncul sebagai fee payer, `payer` di `create_call`, dan payer ATA; ATA hanya untuk Caller authority PDA milik caller di `create_call` dengan mint mUSDC; signer `deposit_liquidity` = caller; tidak ada instruksi System/Token lain; batas global harian + saldo minimum relayer.
- [x] Unit test validator: TC-R01–R05 + kasus di atas (Vitest).
- [x] `/new`: form aset, Above/Below, target, kedaluwarsa (preset 1 jam / 4 jam / besok 16:00 ET / custom ≥ 15 menit), likuiditas awal (min 50 mUSDC), alasan opsional; preview odds dari `fairPrice` (TC-W08, W09).
- [x] Commit.

### T3.5 Profil caller
- [x] `/u/[caller]`: rekor dari `CallerProfile`, daftar call, fee terkumpul (saldo ATA PDA), tombol tarik (TC-W12). Commit.

### T3.6 Share card & Solflare
- [x] `/api/og/[callPda]` dengan `@vercel/og`: aset, arah, target, odds, waktu tersisa, nama caller. Meta tag OG/Twitter di halaman call (TC-A05).
- [x] Tombol "Buka di Solflare": `https://solflare.com/ul/v1/browse/<encodeURIComponent(url)>?ref=<encodeURIComponent(origin)>` (TC-W14). Commit.
- [x] Tombol "Follow di Phoenix" (link `https://www.phoenix.trade/<SYMBOL>`) dinaikkan ke MVP; mark price Phoenix tetap P1.

### T3.7 Halaman traksi
- [x] `/stats`: wallet unik (burner vs connected terpisah), trade, volume, fee; tautan metodologi (TC-W13). Data dari chain (lihat revisi). Commit.

### T3.8 Fallback faucet
- [x] `POST /api/drip`: bila faucet pm-AMM gagal/429, kirim 100 mUSDC + 0,01 SOL dari wallet drip terpisah (bukan relayer), 1×/24 jam per wallet + per IP, batas harian global. Commit.

- [x] **Gate:** Playwright E2E devnet lulus 1×.

---

## Fase 4 · Keeper & indexer (T4.1 Min 6 Des; sisanya Sel 8 Des)

### T4.1 Keeper resolve
- [x] `keeper/src/resolve.ts`: muat call Open dengan `end_ts` lewat; subscribe akun feed SOL/BTC + polling 2 s; saat `publish_time ∈ [end_ts, end_ts + delay]` kirim `resolve_call`. Idempoten (abaikan `AlreadyResolved`), retry backoff, rotasi RPC Helius ↔ OrbitFlare, alert Telegram jika window terlewat (TC-K01–K03).
- [x] Deploy ke Railway/Fly. Commit.

### T4.2 House call (flag `HOUSE_CALLS=1`)
- [x] Jadwal (revisi anggaran): maks 2 call per 4 jam, bergantian SOL/BTC, target ±1–2% dari spot, kedaluwarsa 4 jam, likuiditas 50 mUSDC dari keeper, label "House" (TC-K04). Commit.

### T4.3 Indexer (disederhanakan, lihat revisi)
- [x] `packages/core/src/indexer.ts`: daftar call (`getProgramAccounts` + memcmp discriminator), riwayat trade per market (`getSignaturesForAddress` + parse swap pm-AMM), klasifikasi wallet burner/connected (penanda dari app saat trade pertama, disimpan di Upstash).
- [x] Cache server 15 s di route API app. Test parser dengan tx devnet asli (TC-I01–I03). Commit.

### T4.4 Runbook Stale
- [x] `scripts/admin-resolve-stale.ts`: daftar call Open yang melewati window, `mark_stale` lalu `admin_resolve_stale` dengan harga Pyth dari tx/arsip yang tercatat; alasan ditulis di `docs/stale-log.md`. Commit.
- [x] **Diganti 8 Des (B4):** jalur admin dihapus dari program. Siapa pun (keeper) menyelesaikan call Open/Stale dengan `resolve_call_exact`: harga Pyth pertama setelah `end_ts` (`prev_publish_time < end_ts <= publish_time`), terverifikasi penuh. `scripts/missed-calls.ts` hanya membaca. Lihat `docs/uat.md` F-21, F-26.

---

## Fase 5 · Launch, UAT, submit (Sel 8 Des siang → Rab 9 Des 03:00 WIB)

- [ ] Soft launch **Sen 7 Des siang** (user sebagai caller pertama, lalu komunitas); keeper harus sudah hidup.
- [x] UAT gelombang 1 & 2 (spec §10); catat temuan di `docs/uat.md`.
- [x] P1 jika waktu cukup: leaderboard (FR-30), Follow di Phoenix `https://www.phoenix.trade/<SYMBOL>` + mark price dari `GET https://perp-api.phoenix.trade/exchange/markets` (FR-34/35).
- [x] README: apa yang dibangun selama hackathon vs yang dipakai (pm-AMM, burner kit), arsitektur, batasan jujur (window Pyth, jalur Stale, devnet only), metodologi traksi, angka traksi dengan link explorer.
- [ ] Video demo ≤ 3 menit.
- [ ] Regresi akhir 3× E2E, lalu submit ≥ 1 jam sebelum 04:00 WIB.

---

## Pemicu potong scope
| Jika… | Maka… |
|---|---|
| Spike T0.4 gagal setelah 3 jam | Authority = wallet house + keeper terpusat, label jujur |
| Sen 7 Des 14:00 WIB relayer + form belum jalan | Rilis dengan house call saja; form menyusul |
| Sel 8 Des 12:00 WIB indexer belum jalan | (sudah diambil sejak awal: `/stats` membaca langsung dari chain) |
| Saldo relayer < 1 SOL dan faucet devnet limit | Turunkan `RELAYER_DAILY_CALLS`, matikan house call |
| Sen 7 Des 14:00 WIB jual belum terverifikasi simulasi | Jual pindah ke P1; follower menahan posisi sampai resolusi |
| Feed BTC devnet melambat saat demo | Demo pakai SOL saja |
