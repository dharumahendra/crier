# CLAUDE.md — Crier

## Proyek ini apa
**Crier**: setiap call harga dari caller kripto ("SOL < $50 Jumat 16:00 ET") menjadi prediction market **pm-AMM** sendiri di Solana. Follower **Back** (beli YES) atau **Fade** (beli NO). Market diresolve otomatis dan permissionless dari akun price feed sponsor **Pyth**. Program `crier` adalah `market.authority` lewat PDA per caller, jadi creator fee pm-AMM (1% volume) masuk ke caller (dikurangi 20% treasury), dan rekor menang/kalah caller tercatat on-chain.

Pembeda: **lapisan sosial**, yaitu call milik orang tertentu, fee ke caller, dan rekor caller. Resolver Pyth untuk market harga sudah banyak dibuat tim lain di pm-AMM devnet, jadi itu bukan pembeda.

## Hackathon
- **Solana Foundation, "Perps and Prediction Markets" Hackathon**: https://hackathons.solana.com/hackathons/perps-and-prediction-markets
- Peserta **solo**. Submit tutup **Selasa 8 Des 2026 16:00 ET = Rabu 9 Des 2026 04:00 WIB**. Target submit ≥ 1 jam sebelumnya. Penjurian sampai 15 Des 2026.
- **Main track** ($50.000, 6 juara, $9.900 → $7.100), juri **World, Phoenix, Solflare**. Kriteria: user & masalah nyata, demo end-to-end jalan, alasan kuat kenapa Solana, kualitas eksekusi. Pertanyaan intinya: "Would people actually use this?"
- **Bounty: "Best use of the pm-AMM" oleh PREDICTSpark** ($1.000 berupa investasi + bantuan raise hingga $25.000 di Backable). pm-AMM harus inti produk, repo publik. Penilaian: **traksi on-chain bobot terbesar** (user, trade, volume, fee di pm-AMM), lalu produk hari ini, potensi berdiri sendiri. Traksi **devnet** dihitung (kit resmi pm-AMM menargetkan devnet).
- Integrasi sponsor yang natural: Solflare (wallet + deeplink browse), Phoenix (tombol "Follow di Phoenix" + mark price, P1), Helius & OrbitFlare (RPC/webhook, sebut di README). World ID tidak dipakai di MVP.
- Boleh membangun di atas open source, asal disclose: pm-AMM (`sparkfun-labs/pm-amm`), `@pm-amm/sdk`, burner kit pm-AMM.

## Dokumen (baca sebelum mengerjakan)
- Spec lengkap (PRD, SRS, desain, flow, MVP, test plan, test case, UAT, hasil verifikasi): `docs/superpowers/specs/2026-12-05-crier-design.md`
- Rencana implementasi (task berurutan + gate): `docs/superpowers/plans/2026-12-05-crier-implementation.md`
- Riwayat ideasi: `docs/ideation/2026-12-05-solana-perps-pm-hackathon-ideation.md`
- Kit resmi pm-AMM untuk agen: https://github.com/sparkfun-labs/pm-amm/blob/main/HACKATHON.md · SDK ringkas: `packages/sdk/llms.txt` di repo itu

## Fakta teknis terverifikasi (5 Des 2026) — jangan diasumsikan ulang
- pm-AMM `GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y` (devnet & mainnet), Anchor 1.0.1, Solana 3.0.14. mUSDC devnet `3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ` (6 desimal).
- `initialize_market`: `authority` = **Signer + payer** rent (±0,05 SOL). Maka Caller authority PDA `["authority", caller]` **wajib tanpa data, owner System Program**, di-top-up lamport oleh `create_call`. Pola PDA-authority via CPI sudah dipakai 400+ authority di devnet.
- `resolve_market`: hanya `market.authority`, setelah `end_ts`. `swap`: fee 2% di leg USDC, 50% DAO, 50% ke token account yang `owner == market.authority` (SDK pakai ATA off-curve).
- **Resolusi (sejak 8 Des, B4/B8):** `config.exact_only = true` di devnet, jadi hanya `resolve_call_exact` yang sah. Instruksi ini menerima `PriceUpdateV2` dari Pyth Receiver `rec5EKMGg6MxZYaMdyBfgwp4d5rB9T1VQH5pJv5LtFJ` yang terverifikasi penuh, feed sesuai config, dan `prev_publish_time < end_ts <= publish_time` (harga pertama setelah deadline, tepat satu). `admin_resolve_stale` sudah dihapus. Keeper mengambil update itu dari **Hermes/Benchmarks Pyth, yang butuh API key** (`PYTH_API_KEY` di env Railway `@crier/keeper`, header `Authorization: Bearer`), lalu memposting lewat `@pythnetwork/pyth-solana-receiver`. Browser tidak punya key, jadi tombol Resolve disembunyikan saat `exact_only`.
- Akun price feed sponsor (dipakai `resolve_call` lama, yang ditutup `exact_only`, dan untuk harga spot saat create):
  - SOL/USD `7UVimffxr9ow1uXYxsr4LHAcV58mLzhmwaeKvJ1pjLiE` (update ±40 s, window resolve 75 s)
  - BTC/USD `4cSM2e6rvbGQUFiJbqytoVMi5GgghSMr8LwVrT9VPSPo` (update ±60–100 s, window 150 s)
  - ETH/JUP terlalu jarang di devnet, JTO/BONK/WIF basi → **aset MVP hanya SOL & BTC**.
- dial.to mati (503) → Blinks P2. Distribusi: link + kartu OG + deeplink Solflare `https://solflare.com/ul/v1/browse/<url>?ref=<ref>`.
- Phoenix: halaman market `https://www.phoenix.trade/<SYMBOL>`, data `GET https://perp-api.phoenix.trade/exchange/markets`.
- SDK pm-AMM: `send.swap`/`send.redeemPair` pakai unit **raw** (6 dp), `send.*` lain unit manusia. Satu salinan `@solana/web3.js` saja. Kuotasi swap pakai `0.98 × amountIn` **dan wajib meniru accrue** (`quoteBuy` di `packages/core/src/quote.ts`): reserve tersimpan per `last_accrual_ts`, dan resep SDK mentah meleset ±31% di market yang lama diam.
- **Devnet hanya menerima deploy SBPFv3** (SIMD-0500 aktif). Build `cargo build-sbf --arch v3 --tools-version v1.58`, test LiteSVM 0.18.3, deploy dengan CLI Agave 4.3.2. Semua lewat `scripts/wsl-anchor.sh` dan `scripts/wsl-deploy.sh` (detail di `docs/setup.md`).
- Deploy devnet: program `H4LQaHTtecbi9vJ5MCuEb4ZKJqfZFcsKGsP9utXgSd8r`, Config `8XFkeHmvtPZWrUTXehnpkruQtSMaC2FGZiz6Z3dr79Qd`. Kunci (WSL `~/.config/solana/`): `crier-dev` (admin + upgrade authority, tidak pernah di server), `crier-relayer` (fee payer create, tanpa token), `crier-keeper` (resolve + house call + satu-satunya eksekutor copy selain follower, tercatat di `config.keeper`; ganti lewat `scripts/set-keeper.ts`), `crier-drip` (SOL dan stok mUSDC untuk burner).
- Tx create (create_call + ATA + deposit) ±1067–1156 B dari 1232 dan 780–920k CU (limit 1,4M). `claim_winnings` pm-AMM = settle (bakar semua YES/NO, bayar sisi menang, argumen amount diabaikan).

## Aturan kerja
- **Bahasa:** komunikasi dengan user dalam **Bahasa Indonesia** (istilah teknis Inggris boleh), ringkas, pakai tabel/bullet. Kode, komentar, commit message, README dalam bahasa Inggris.
- **Jujur:** tandai yang belum dicek dengan "[perlu cek]" dan cek sendiri bila bisa (RPC, source, docs) sebelum bertanya. Jangan mengarang SDK, alamat, atau API.
- **Devnet saja.** Jangan pernah menyentuh mainnet atau kunci mainnet. Banner devnet + disclaimer wajib di UI. Regulasi: binary atas harga ≈ binary option (ilegal di Indonesia, CFTC di AS); mainnet butuh geofencing + nasihat hukum.
- **Keamanan:** kunci relayer/keeper hanya di env server, tidak pernah di client atau repo. Relayer hanya menandatangani instruksi dalam allowlist (spec §4.6). Program tidak menerima hasil resolusi dari pemanggil.
- **TDD:** test dulu (LiteSVM untuk program, Vitest untuk TS, Playwright untuk E2E), commit per task. Ikuti urutan dan gate di rencana implementasi.
- **Scope:** pegang MVP (spec §7.1). Fitur P1/P2 hanya setelah gate fase terkait lulus. Ikuti tabel "Pemicu potong scope" di rencana.
- **Windows:** repo di `D:\Projects\crier`. Build program Solana di **WSL**; tooling JS boleh di Windows.
- **Traksi = fitur.** Setiap keputusan UX diukur dari: berapa detik dari klik link sampai trade pertama (target < 60 s), dan apakah caller mau membuat call kedua.
