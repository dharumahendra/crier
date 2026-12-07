# Crier: Rencana Fitur Pertumbuhan (A, B, D) + Integrasi

> **Untuk agen (Claude Code):** sama seperti rencana utama, kerjakan per task: test gagal → implementasi minimal → hijau → commit. Jangan mulai gelombang berikutnya sebelum **gate** gelombang sekarang lulus. Rencana ini tidak terikat tanggal: urutan gelombang ditentukan oleh ketergantungan dan risiko, bukan jadwal. Desain visual dan UX setiap fitur ada di [`docs/design/ui-ux-growth.md`](../../design/ui-ux-growth.md).

**Tujuan:** menambah alasan orang **trade lagi** (A), memperdalam **lapisan sosial** yang membedakan Crier (B), dan membuka **mekanik market baru** (D), tanpa merusak alur inti yang sudah live di devnet.

**Ukuran sukses** (dari CLAUDE.md "Traksi = fitur"): waktu dari klik link ke trade pertama tetap < 60 s; persentase caller yang membuat call kedua naik; trade per trader naik.

---

## 0. Fakta dari kode saat rencana ditulis, yang membentuk rencana ini

| Fakta | Lokasi | Dampak |
|---|---|---|
| `Call.thesis_hash: [u8; 32]` sudah ada on-chain dan diisi oleh `buildCreateCallIxs` (`hashThesis` di core), tetapi app **belum pernah** mengirim atau menampilkan teks thesis | `programs/crier/src/state.rs`, `packages/core/src/builders.ts:70` | B4 tidak butuh upgrade program; cukup simpan teks di KV dan verifikasi hash-nya |
| Tx create = `create_call` + ATA + `deposit_liquidity`, ±1067–1156 B dari 1232 B, 780–920k CU | `builders.ts:112`, CLAUDE.md | Pembelian YES oleh caller (B1) **tidak muat** di tx yang sama → tx kedua |
| Relayer hanya menandatangani persis 3 instruksi itu | `packages/core/src/relay.ts` | Fitur baru **tidak boleh** menambah instruksi ke tx relayer; tx tambahan dibayar wallet user |
| Store server hanya counter (`incr`, `get`), Upstash atau memori | `app/src/lib/server/limits.ts` | Follow, thesis, reply, langganan butuh KV yang lebih kaya (F1) |
| Trade di-parse dari `getSignaturesForAddress(market)` dan disimpan di **memori proses** (`parsed` Map), cache 60 s | `app/src/lib/server/activity.ts` | Di Vercel (serverless) tiap instance punya salinan sendiri; tape (A2) dan P&L (A1) butuh jalur baca yang lebih murah dan per-wallet |
| `CallView` belum memuat `yesMint`/`noMint`; mint bisa diturunkan dari PDA market (`pm.yesMint(market)`) | `packages/core/src/views.ts`, `useMarket.ts` | Portfolio (A1) memetakan token account wallet ke call tanpa RPC tambahan |
| Data call/caller semua on-chain; keeper stateless | `keeper/src/index.ts` | Layanan notifikasi baru cukup membaca snapshot dan membandingkan (diff), tanpa menyentuh keeper |
| `CallerProfile` menyimpan `calls_won`, `calls_lost`, `fees_withdrawn`; `Call` menyimpan `initial_price_bps` dan `outcome` | `state.rs` | Skor kalibrasi/kontrarian (B5) bisa dihitung murni off-chain |

---

## 1. Fondasi bersama (F), dikerjakan sebelum fitur yang membutuhkannya

### F1 · `KvStore` (Upstash + memori)
- **Kenapa:** follow (B3), thesis dan reply (B4), langganan notifikasi (A3), season (D1), ladder (D3).
- **Isi:** perluas `limits.ts` menjadi `app/src/lib/server/kv.ts`, dengan `CounterStore` tetap kompatibel. Tambah `getStr/setStr` (dengan TTL opsional), `sadd/srem/smembers/sismember`, `lpush/lrange/ltrim`, `zincrby/zrevrange`. Semuanya punya implementasi Upstash REST dan `MemoryStore`.
- **Test (Vitest):** kontrak yang sama dijalankan untuk kedua implementasi (Upstash di-mock lewat `fetch`).
- **Usaha:** 2–3 jam.

### F2 · Permintaan bertanda tangan wallet
- **Kenapa:** aksi sosial (follow, thesis, reply, tautan Telegram) harus terbukti dari pemilik wallet, termasuk burner.
- **Isi:** `packages/core/src/signedAction.ts` dengan format pesan `crier:<action>:<payload-hash>:<ts>`, verifikasi `nacl.sign.detached.verify` (pola yang sama dengan `relay.ts`), jendela waktu 5 menit, dan nonce sekali pakai di KV. Di client: `signMessage` untuk wallet yang terhubung; burner menandatangani tanpa prompt.
- **Test:** tanda tangan valid, salah kunci, kedaluwarsa, replay.
- **Usaha:** 2 jam.

### F3 · Indeks trade per wallet
- **Kenapa:** P&L di portfolio (A1), skor trader di season (D1).
- **Isi:** `getSignaturesForAddress(wallet, {limit: 200})` → `parseTrades` (sudah ada) → filter market Crier. Cache per wallet 30 s di KV, bukan di memori proses. Hasilnya cost basis per market: total mUSDC masuk dan keluar per sisi.
- **Test:** fixture tx swap dari devnet (rekam sekali) → cost basis yang diharapkan.
- **Usaha:** 3 jam.

### F4 · Layanan `notifier` (Railway, service baru `@crier/notifier`)
- **Kenapa:** A3 dan B3. Dipisah dari keeper supaya bot yang crash tidak mengganggu resolusi.
- **Isi:** worker Node (pola `keeper/`): poll `fetchSnapshot` setiap 30 s, bandingkan dengan snapshot sebelumnya (state terakhir di KV), lalu hasilkan event `call_created`, `call_ending` (T-15 menit), `call_resolved`. Bot Telegram memakai long-polling `getUpdates` dengan perintah `/start <kode>`, `/follow <caller>`, `/unfollow`, `/list`, `/stop`. Tanpa kunci Solana.
- **Env:** `TELEGRAM_BOT_TOKEN` (bot baru, bukan bot alert keeper), `UPSTASH_*`, `RPC_URL`, `SITE_URL`.
- **Test:** fungsi `diffSnapshots(prev, next)` murni (Vitest); perintah bot diuji dengan transport tiruan.
- **Usaha:** 5–6 jam.

---

## 2. Fitur

Kolom **Program?** = apakah butuh upgrade program `crier` di devnet.

| ID | Fitur | Usaha | Program? | Butuh | Gelombang |
|---|---|---|---|---|---|
| A1 | Portfolio `/me` + Claim all | Kecil (P&L: sedang) | Tidak | F3 (untuk P&L) | G0 (tanpa P&L) → G1 |
| A2 | Live trade tape | Kecil | Tidak | — | G0 |
| A3 | Notifikasi (ending, menang, call baru) | Sedang | Tidak | F1, F2, F4 | G1 |
| B1 | Skin in the game | Sedang (escrow: besar) | Tahap 2 ya | — | G1 → G2 |
| B2 | Kartu rekor caller (OG) | Kecil | Tidak | B5 opsional | G0 |
| B3 | Follow caller | Sedang | Tidak | F1, F2, F4 | G1 |
| B4 | Thesis + balasan | Kecil–sedang | Tidak | F1, F2 | G1 |
| B5 | Skor kalibrasi & kontrarian | Kecil | Tidak | — | G0 |
| D1 | Season / liga mingguan | Sedang | Tidak | F1, F3 | G1 |
| D2 | Copy-back | Besar | **Ya** | F1, F2, B3 | G2 |
| D3 | Ladder call | Sedang–besar | Tidak | F1 | G1 |
| D4 | Hedge di Phoenix | Besar | Tidak (mainnet terpisah) | — | G2 |

### A1 · Portfolio `/me` + Claim all
**Masalah:** follower tidak punya satu tempat untuk melihat semua posisinya; kemenangan yang belum diklaim terlupa, padahal claim adalah trade on-chain yang menambah traksi.

**Tahap 1 (G0, tanpa P&L):**
- `packages/core/src/portfolio.ts`: `positionsFor(wallet, calls, tokenAccounts)` adalah fungsi murni yang memetakan token account wallet (mint YES/NO diturunkan dari `call.market`) ke `{call, yesRaw, noRaw, valueNow, claimable}`. Nilai sekarang = `yes × yesPrice + no × (1 − yesPrice)` saat live; setelah resolved, sisi menang = 1 mUSDC per token.
- Client: satu `getParsedTokenAccountsByOwner(wallet, TOKEN_PROGRAM_ID)` lewat `/api/rpc`, ditambah snapshot dari `useSnapshot`.
- `app/src/app/me/page.tsx`: tab **Open / Claimable / History**, tombol **Claim all**. Membangun `buildSettleIxs` per market dengan satu tx per market (claim berat, 1,4M CU), lalu `signAllTransactions` untuk wallet yang terhubung atau loop untuk burner. Progres ditampilkan di `TxSheet`.
- Posisi LP caller (sudah ada di profil) ditautkan dari sini.

**Tahap 2 (G1, P&L):** cost basis dari F3 → P&L terealisasi dan belum terealisasi per call serta total.

**Test:** Vitest `positionsFor` (live, resolved menang/kalah, stale, dust); Playwright: burner membeli YES → `/me` menampilkan posisi → setelah resolve muncul di Claimable → Claim all → saldo mUSDC naik.

**Integrasi:** link "Portfolio" di `SiteChrome` `LINKS` dan di menu `WalletChip`; badge jumlah claimable di wallet chip.

### A2 · Live trade tape
**Masalah:** market terasa sepi walaupun ada aktivitas; bukti sosial mendorong trade pertama.
- `GET /api/activity/recent?limit=20`: hanya market **live**, `getSignaturesForAddress(market, {limit: 10})`, parse tx baru saja, cache 10 s di KV dengan kunci signature agar tidak di-parse ulang lintas instance.
- Format baris: `7Jze… backed SOL below $50 · 20 mUSDC · 12s`. Wallet builder (`BUILDER_WALLETS`) ditandai "team" supaya jujur.
- Komponen `TradeTape.tsx` (marquee, berhenti saat hover, `prefers-reduced-motion` → daftar statis). Dipasang di homepage (di bawah hero dan di atas `#live`) dan di halaman call (difilter ke market itu).
- **Test:** Vitest untuk formatter dan filter builder; Playwright: setelah trade, baris muncul ≤ 20 s.

### A3 · Notifikasi
**Masalah:** orang lupa kembali saat call hampir berakhir atau saat menang, sehingga trade kedua tidak terjadi.
- **Tautkan wallet ke Telegram:** di `/me`, tombol "Notify me on Telegram" → server membuat kode sekali pakai (KV, TTL 10 menit) yang terikat ke wallet lewat permintaan bertanda tangan (F2) → deeplink `https://t.me/<bot>?start=<kode>` → notifier menyimpan `tg:wallet:<wallet> = chatId`.
- **Event:** `call_ending` (T-15 menit) ke pemegang posisi dan follower caller; `call_resolved` ke pemegang posisi dengan "Kamu menang X mUSDC → Claim" (link ke `/me`); `call_created` ke follower caller (B3).
- Pemegang posisi saat event ditentukan dari token holder YES/NO market itu (`getTokenLargestAccounts` atau `getProgramAccounts` filter mint) yang dicocokkan dengan wallet tertaut.
- Batasi maksimal 1 pesan per wallet per call per jenis event; `/stop` mematikan semuanya.
- **Opsional:** Web Push (PWA) sebagai jalur kedua, setelah Telegram terbukti.
- **Test:** `diffSnapshots` + `recipientsFor(event)` (Vitest); uji manual dengan bot staging.

### B1 · Skin in the game
**Masalah:** caller bisa membuat call tanpa risiko; follower tidak tahu apakah caller yakin.
- **Tahap 1 (G1, tanpa program):** setelah create sukses, langkah kedua "Back your own call" (default 10 mUSDC) sebagai tx `buildBuyIxs` biasa dari wallet caller. Badge di kartu dan halaman call: **"Caller holds 25 YES"**, dibaca live dari ATA caller untuk mint YES. Kalau caller menjual, badge berubah menjadi "Caller sold"; ini jujur karena dibaca on-chain.
- **Tahap 2 (G2, program):** instruksi `stake_on_call(amount)` → mUSDC caller dikunci di PDA `["stake", call]` sampai resolusi: kembali ke caller + bonus dari pool kalau menang, masuk pool/treasury kalau kalah. Desain ekonomi perlu dikaji dulu, dan tes LiteSVM untuk semua jalur dana.
- **Test tahap 1:** Playwright: create → back sendiri → badge tampil; jual → badge berubah.

### B2 · Kartu rekor caller (OG)
- `app/src/app/u/[caller]/opengraph-image.tsx` (pola sama dengan `c/[address]/opengraph-image.tsx`): handle/alamat, **12–4 · 75% hit**, fee earned, skor kontrarian (B5), 5 hasil terakhir sebagai titik hijau/merah.
- Tombol **Share my record** di profil (bagi pemilik) dengan teks X siap pakai.
- **Test:** Vitest untuk komponen data; cek manual preview di Telegram/X.

### B3 · Follow caller
- `POST /api/follow` (bertanda tangan, F2) → KV `follow:by:<wallet>` dan `follow:of:<caller>` (set).
- UI: tombol Follow di profil caller dan di baris `/callers`; jumlah follower tampil di profil dan leaderboard. Tab **Following** di homepage memfilter live calls.
- Notifikasi `call_created` lewat A3; kalau wallet belum tertaut ke Telegram, follow tetap berfungsi sebagai filter feed.
- **Test:** Vitest untuk handler (tanda tangan, idempotent, rate limit 30/jam/wallet); Playwright untuk follow → tab Following menampilkan call caller itu.

### B4 · Thesis + balasan
- **Thesis:** field opsional ≤ 280 karakter di `/new`; `hashThesis` sudah dipakai di tx. Setelah confirm, `POST /api/thesis {call, text}`: server menghitung SHA-256 dan menerima teks **hanya bila** sama dengan `Call.thesis_hash` on-chain. Tidak perlu tanda tangan, karena hash on-chain sudah membuktikan teks itu dari caller.
- **Balasan:** `POST /api/replies` (bertanda tangan) dengan sisi pembalas (Back/Fade, dibaca dari posisinya saat menulis) → label "Fade · holds 40 NO". Maksimal 280 karakter, tanpa link, 5 per jam per wallet, list KV dipotong ke 200 balasan per call.
- **Moderasi minimal:** filter kata kasar, tombol report, dan admin bisa menyembunyikan lewat `ADMIN_WALLETS` (bertanda tangan).
- **Test:** hash cocok/tidak cocok, panjang, rate limit, label sisi.

### B5 · Skor kalibrasi & kontrarian
- `packages/core/src/score.ts` (murni):
  - **Hit rate:** `won / (won + lost)` (sudah ada, minimal 3 call).
  - **Kontrarian:** porsi kemenangan saat `initial_price_bps < 5000` (pasar meragukan caller).
  - **Edge:** rata-rata `outcome − initial_price` (1 jika menang) per call, yaitu seberapa jauh caller lebih benar daripada harga wajar awal. Ditampilkan sebagai "+18 pts vs market".
- Ditampilkan di `/callers` (kolom baru, bisa diurutkan), profil, dan kartu B2. Call `admin_resolved` dikecualikan (konsisten dengan rekor on-chain).
- **Test:** Vitest dengan kasus tepi (0 call, semua stale, satu call).

### D1 · Season / liga mingguan
- Season = minggu UTC Senin–Minggu. Leaderboard **Callers** (edge B5 + jumlah call settled, minimal 3) dan **Traders** (P&L terealisasi dari F3, minimal 3 trade).
- `GET /api/season/current` dihitung dari snapshot + F3, cache 5 menit; arsip season sebelumnya dibekukan ke KV saat minggu berganti.
- Halaman `/season`: podium, countdown ke akhir season, aturan. Hadiah dalam mUSDC devnet dikirim lewat skrip `scripts/season-payout.ts` (dry run → `--apply`, dicatat di `docs/season-log.md`). **Tidak ada nilai uang nyata**, dan ini dinyatakan di halaman.
- Anti-curang: trade wash antar wallet sendiri sulit dicegah di devnet. Tampilkan jumlah trader unik per call dan kecualikan `BUILDER_WALLETS`.
- **Test:** perhitungan ranking (Vitest), skrip payout dry run.

### D2 · Copy-back (G2, butuh program)
**Masalah:** follower ingin otomatis mengikuti caller favorit tanpa memantau.
- **Desain yang diusulkan:** vault per (follower, caller) di PDA `["copy", follower, caller]` berisi mUSDC follower dan aturan `{amount_per_call, max_open, side: back|fade}`. Instruksi `copy_execute(call)` permissionless (dipanggil keeper/notifier saat `call_created`): program CPI `swap` pm-AMM dengan vault PDA sebagai trader. Follower bisa `copy_withdraw` kapan saja, dan `copy_settle` menukar token menang ke mUSDC vault.
- **[perlu cek]** apakah akun `trader` di `swap` pm-AMM menerima PDA sebagai signer (via `invoke_signed`) dan menurunkan ATA dengan `allowOwnerOffCurve` (pola yang sama sudah dipakai untuk `creator_usdc`). Spike LiteSVM wajib sebelum desain final.
- **Risiko:** dana pengguna dipegang program → audit internal, tes LiteSVM semua jalur, batas vault per wallet di devnet. Untuk mainnet, regulasi copy-trading perlu nasihat hukum.
- **Usaha:** 3–5 hari termasuk spike, tes, dan UI.

### D3 · Ladder call
- Satu form membuat 2–4 call dengan aset dan expiry sama, target berbeda (mis. SOL di bawah $45 / $50 / $55). **Tanpa perubahan program:** setiap anak ladder adalah call biasa (tx terpisah, masing-masing lewat relayer).
- Pengelompokan: `ladder:<id>` di KV berisi daftar alamat call, ditautkan setelah semua tx confirm. Halaman call menampilkan "Part of a ladder" dengan tangga harga, misalnya Back $45 = 22¢, $50 = 48¢, $55 = 71¢.
- **Biaya:** setiap anak = ±0,03 SOL rent relayer. Ladder dihitung sebagai N call di batas `RELAYER_DAILY_CALLS` dan per-wallet (5/jam), jadi maksimal 4 anak.
- **Test:** pembagian target (Vitest), Playwright untuk ladder 3 anak.

### D4 · Hedge di Phoenix (G2)
- Crier ada di devnet, Phoenix di **mainnet**, jadi tidak ada hedge atomik. Yang bisa dilakukan adalah **kalkulator hedge**: dari posisi Back/Fade dan harga Pyth, hitung ukuran perp yang berlawanan, lalu buka `https://www.phoenix.trade/<SYMBOL>` dengan ukuran yang disarankan dan label "uang sungguhan" (pola `ShareBar` yang sudah ada).
- Order langsung lewat SDK Phoenix (spec §7.3 V1 menyebut Rise SDK) **[perlu cek]** ketersediaan dan lisensinya; hanya setelah ada nasihat hukum untuk mainnet.

---

## 3. Gelombang & gate

| Gelombang | Sifat | Isi | Gate keluar |
|---|---|---|---|
| **G0** | Kecil, tanpa fondasi baru, tanpa upgrade program | A2 tape, A1 tahap 1 (tanpa P&L), B5 skor, B2 kartu rekor | Semua test lama hijau + E2E baru A1/A2; waktu klik→trade tetap < 60 s di HP |
| **G1** | Butuh fondasi F1–F4, tanpa upgrade program | F1, F2, F3, F4; A1 tahap 2; A3; B1 tahap 1; B3; B4; D1 season 1; D3 | Notifier stabil 48 jam berturut-turut; tidak ada regresi di create/trade/claim |
| **G2** | Upgrade program `crier` atau integrasi mainnet | B1 tahap 2 (stake), D2 copy-back; D4 kalkulator → order | Spike LiteSVM lulus; semua jalur dana diuji; upgrade di devnet dengan rencana rollback |

**Kenapa upgrade program di gelombang terakhir:** program yang sudah memegang market dan dana live tidak boleh berisiko rusak sebelum fitur tanpa-program terbukti. Upgrade di Anchor bisa mengubah layout akun; fitur baru hanya menambah akun dan seed baru, tidak mengubah `Call`/`CallerProfile`.

---

## 4. Integrasi ke app yang sekarang

### 4.1 Peta halaman setelah semua gelombang
| Rute | Status | Isi baru |
|---|---|---|
| `/` | Ada | Trade tape (A2), tab Following (B3) di `#live`, banner season (D1) |
| `/c/[address]` | Ada | Thesis + balasan (B4), badge skin in the game (B1), tape per market, tangga ladder (D3), kalkulator hedge (D4) |
| `/new` | Ada | Field thesis (B4), langkah "Back your own call" (B1), mode ladder (D3) |
| `/u/[caller]` | Ada | Follow (B3), skor (B5), OG rekor + share (B2), jumlah follower |
| `/callers` | Ada | Kolom edge/kontrarian, follow inline |
| `/stats` | Ada | Metrik baru: wallet tertaut Telegram, follow, claim dari Claim all |
| `/me` | **Baru** | Portfolio, Claim all, P&L, tautan Telegram, copy vault (D2) |
| `/season` | **Baru** | Leaderboard mingguan + arsip |

Navigasi (`SiteChrome` `LINKS`): Live calls · Callers · Season · Stats, plus **Portfolio** di menu wallet. "How it works" pindah ke landing kalau domain dipecah.

### 4.2 Lapisan data
| Komponen | Sekarang | Sesudah |
|---|---|---|
| Store server | `CounterStore` (counter) | `KvStore` (F1), dengan `CounterStore` sebagai subset agar `relayPolicy`/drip tidak berubah |
| Snapshot on-chain | `getSnapshot` cache 10 s | Tetap; `CallView` ditambah `yesMint`/`noMint` (diturunkan, tanpa RPC) |
| Trade | Parse per market, memori proses | + `/api/activity/recent` (A2) dan indeks per wallet (F3), keduanya dengan cache di KV |
| Data sosial | Tidak ada | KV: `follow:*`, `thesis:<call>`, `replies:<call>`, `ladder:*`, `tg:*`, `season:*` |

Semua data sosial di KV bisa dibangun ulang, kecuali konten (thesis teks bisa diverifikasi ke hash on-chain; balasan dan follow tidak). Jadwalkan ekspor KV harian ke file (skrip) sebagai backup.

### 4.3 Server & deploy
| Layanan | Host | Perubahan |
|---|---|---|
| App | Vercel (`crier-sol.vercel.app`, nanti `app.crier.finance`) | Rute API baru; env `ADMIN_WALLETS`, `TELEGRAM_BOT_USERNAME` |
| Keeper | Railway `@crier/keeper` | Tidak berubah di G0/G1. G2: memanggil `copy_execute` (D2) |
| Notifier | Railway `@crier/notifier` (**baru**, G1) | Start `pnpm --filter @crier/notifier start`, watch path `/notifier/**`, `/packages/core/**` |
| Upstash | Sudah dipakai relayer | Sama; pantau kuota free plan (10k perintah/hari **[perlu cek]** batas plan saat ini) |

### 4.4 Keamanan & batasan yang tetap berlaku
- Allowlist relayer (spec §4.6) **tidak diubah**. Semua tx tambahan (back sendiri, claim all, ladder anak di luar create) dibayar wallet user atau lewat jalur create relayer yang sudah ada.
- Semua aksi sosial ditandatangani (F2) dan diberi rate limit. Teks dari user dirender sebagai teks biasa (tanpa HTML/markdown) untuk mencegah XSS.
- Notifier tidak memegang kunci Solana. Token bot hanya di env Railway.
- Devnet saja; banner dan disclaimer tetap ada. Season memakai mUSDC tanpa nilai. Copy-back dan hedge untuk mainnet butuh nasihat hukum (regulasi binary option, lihat CLAUDE.md).

### 4.5 Jika domain dipecah (`crier.finance` landing, `app.crier.finance` app)
- Semua fitur di atas tinggal di app.
- Landing mengambil data publik dari app: `GET /api/public/summary` (angka stats + 5 caller teratas + 10 trade terakhir), dengan CORS hanya untuk `https://crier.finance` dan cache 60 s.
- Link dari landing: CTA ke `app.crier.finance/#live`, kartu caller ke `app.crier.finance/u/<caller>`.
- `NEXT_PUBLIC_SITE_URL` = `https://app.crier.finance`; `crier-sol.vercel.app` di-redirect ke sana.

---

## 5. Risiko & pemicu potong scope

| Jika… | Maka… |
|---|---|
| Helius free tier kena limit karena `getParsedTokenAccountsByOwner` di `/me` | Cache per wallet 15 s di server; fallback ke RPC kedua; batasi refresh manual |
| Upstash mendekati batas kuota | Naikkan TTL cache, gabungkan perintah (pipeline), atau upgrade plan |
| Spam di balasan (B4) | Matikan balasan lewat env `REPLIES_ENABLED=0`; thesis tetap jalan |
| Spike D2 menunjukkan `swap` tidak bisa dengan PDA trader | D2 diganti "one-tap copy": notifikasi + tombol Back sesuai aturan follower, ditandatangani manual |
| Notifier mengirim duplikat | Kunci idempoten `sent:<wallet>:<call>:<event>` di KV (sudah di desain); kalau masih, matikan event `call_ending` |
| Biaya rent relayer naik karena ladder | Ladder hanya untuk caller dengan ≥ 1 call settled, atau caller membayar rent sendiri |

---

## 6. Checklist per task (template)
- [ ] Test gagal ditulis (Vitest / Playwright / LiteSVM)
- [ ] Implementasi minimal, test hijau
- [ ] `tsc --noEmit` + eslint bersih
- [ ] E2E inti lama tetap hijau (create → trade → resolve → claim)
- [ ] Dicek di HP (burner) dan desktop (Solflare)
- [ ] `docs/deploy.md` / `docs/uat.md` diperbarui bila ada env atau alur baru
- [ ] Commit per task
