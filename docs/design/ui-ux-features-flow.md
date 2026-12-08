# Crier: Kebutuhan & Flow Pengguna untuk Fitur Terbaru (brief desain Pencil)

> **Untuk apa dokumen ini:** bahan mendesain ulang layar fitur pertumbuhan (G0–G2) di Pencil. Isinya kondisi **yang sudah dibangun dan live** di `crier-sol.vercel.app` (bukan rencana), ditambah **usulan agar setiap halaman interaktif**, tidak sekadar menampilkan data.
>
> **Hubungan dengan dokumen lain:** design system (warna, tipografi, komponen dasar, gerak) tetap mengikuti [`ui-ux-growth.md`](ui-ux-growth.md) §2–§3 dan §7–§8. Jangan ditulis ulang; pakai token yang sama. Dokumen ini menggantikan §4–§6 dan §9 di sana.
>
> **Bahasa:** penjelasan dalam bahasa Indonesia; semua teks UI (label, tombol, pesan) dalam **bahasa Inggris**, persis seperti di app. Teks UI ditulis dengan `code` atau di dalam tanda kutip.

---

## 0. Cara membaca

Setiap elemen diberi status:

| Tanda | Arti | Yang harus dilakukan desainer |
|---|---|---|
| **[ADA]** | Sudah dibangun dan live | Rapikan tampilannya; perilaku dan data tetap |
| **[UBAH]** | Ada, tetapi perlu diubah (biasanya karena terlalu statis atau kurang jelas) | Desain versi baru; perubahan dijelaskan |
| **[BARU]** | Belum ada; usulan agar halaman interaktif | Desain dari nol; akan dibangun setelah desain disetujui |

Setiap layar didesain dalam dua ukuran: **HP 375 px** (dibuat lebih dulu) dan **desktop 1440 px** (gutter 52 px).

Angka batas di dokumen ini diambil dari kode (bagian §9). Kalau desain butuh angka lain, tandai di frame supaya kodenya ikut diubah.

---

## 1. Ringkasan: fitur ada di mana

Hanya ada **dua halaman baru**: `/me` dan `/season`. Fitur lain menempel di halaman yang sudah ada.

| Halaman | Fitur yang menempel | ID fitur |
|---|---|---|
| `/` beranda | Live trade tape, tab All/Following di Live calls | A2, B3 |
| `/c/[call]` halaman call | Badge posisi caller, badge stake, kotak "Back your own call", kotak "Put money on your word" (stake), thesis, tangga ladder, recent trades, Takes, hedge hint Phoenix | B1, B4, D3, A2, D4 |
| `/new` buat call | Kolom thesis, mode ladder | B4, D3 |
| `/u/[caller]` profil | Follow + jumlah follower, skor, share kartu rekor, panel copy vault | B3, B5, B2, D2 |
| `/callers` | Kolom Edge/Contrarian (bisa diurutkan), Follow di setiap baris | B5, B3 |
| `/me` **(baru)** | Portfolio, P&L, Claim all, tautan Telegram, daftar copy vault | A1, A3, D2 |
| `/season` **(baru)** | Papan caller dan trader mingguan, podium, hitung mundur, aturan | D1 |
| `/stats` | Baris community, label trade copy vault | — |
| Menu wallet | Link Portfolio, titik hijau kalau ada yang bisa diklaim | A1 |
| Telegram (di luar web) | Pesan bot: call berakhir, hasil, call baru dari caller yang di-follow | A3 |

### 1.1 Navigasi

- **Header desktop [ADA]:** `Live calls · How it works · Callers · Season · Stats`, dan tombol utama `Make a call`.
- **Menu wallet [ADA]:** alamat, saldo mUSDC, `Get test funds`, link **Portfolio**. Titik `ok` 8 px di chip wallet kalau ada kemenangan yang belum diklaim.
- **[UBAH]** Link Portfolio di menu wallet sebaiknya memuat jumlah yang bisa diklaim, misalnya "Portfolio · 2 to claim", bukan hanya titik.
- **[BARU]** Di HP, `Season` dan `Portfolio` masuk ke menu utama, karena header HP sempit.

---

## 2. Aktor & tujuan

| Aktor | Siapa | Tujuan utamanya | Halaman utamanya |
|---|---|---|---|
| **Visitor** | Datang dari link di X/Telegram, belum punya wallet | Paham call ini dalam 5 detik, lalu Back/Fade dalam < 60 detik | `/c/[call]` |
| **Follower / trader** | Sudah pernah trade | Mencari call bagus, mengikuti caller yang jago, klaim kemenangan | `/`, `/callers`, `/u/…`, `/me` |
| **Caller** | Membuat call | Call ramai di-trade, rekor bagus, fee masuk, terlihat yakin | `/new`, `/c/…` miliknya, `/u/` miliknya |
| **Copier** | Follower yang mempercayakan dana ke vault | Ikut otomatis setiap call baru caller favorit tanpa memantau | `/u/[caller]`, `/me` |
| **Kompetitor season** | Caller atau trader aktif | Naik peringkat minggu ini dan dapat hadiah mUSDC (test) | `/season` |

**Wallet:** visitor otomatis mendapat **instant wallet** (burner di browser) begitu mereka berinteraksi, diisi SOL devnet dan mUSDC test. Solflare, Phantom, Backpack dan MetaMask (Solana) juga bisa dipakai. Desain tidak boleh menganggap user sudah punya wallet.

---

## 3. Prinsip interaksi untuk revisi ini

1. **Tidak ada halaman yang hanya dibaca.** Setiap layar punya satu aksi utama yang jelas (Back/Fade, Make a call, Claim, Copy, Follow), terlihat tanpa scroll di HP.
2. **Selalu ada "kamu".** Kalau wallet aktif muncul di sebuah daftar (tape, Takes, papan season, tabel callers), barisnya disorot dengan label `you`. Kalau tidak muncul, tunjukkan posisi mereka dan apa yang kurang ("2 more settled calls to qualify").
3. **Data live terasa hidup.** Angka yang berubah memakai `.flash`; daftar memakai auto-refresh (sudah ada: tape 15 s, Takes 20 s, copy vault 20 s, season 60 s). Tampilkan "Updated 12s ago" kecil di dekat daftar yang di-refresh.
4. **On-chain bisa dicek.** Angka dan aksi on-chain diberi link `View transaction` / explorer. Data off-chain (follow, takes) diberi label jujur ("Takes are stored by Crier, not on-chain").
5. **Satu langkah ke trade.** Dari mana pun (tape, season, profil, portfolio), call bisa dibuka dan di-trade dengan satu klik.
6. **Kalah tidak dihukum.** "Missed" warna `muted`, bukan `rust` besar. `rust` hanya untuk error.
7. **Devnet selalu terlihat.** Banner devnet dan disclaimer di setiap layar; semua nominal "mUSDC", hadiah "mUSDC (test)".

---

## 4. Spesifikasi per halaman

Format per halaman: **Tujuan · Masuk dari · Susunan (urutan dari atas) · Elemen & status · Interaksi · Empty/loading/error · Usulan interaktif.**

### 4.1 Beranda `/`

**Tujuan:** menunjukkan market ramai, lalu membawa orang ke satu call.
**Masuk dari:** link langsung, logo.

**Susunan:** Hero → **Trade tape** → Live calls (tab All/Following + filter) → How it works → FAQ → footer.

| Elemen | Status | Detail |
|---|---|---|
| Trade tape | [ADA] | Strip marquee di bawah hero. Item: `WalletTag` · `SideChip` (BACK/FADE) · kata kerja (`backed`, `faded`, `sold back`, `sold fade`, `flipped to back`, `flipped to fade`) · headline call · nominal `num` · umur ("12s"). Disembunyikan kalau trade 24 jam terakhir < 3. Klik item → halaman call. Refresh 15 s. Wallet tim diberi label `team`, wallet sendiri `you`. |
| Tab All / Following | [ADA] | Following hanya menampilkan call dari caller yang di-follow. Kosong → teks "Follow callers to see their calls here." |
| Baris call (`CallRow`) | [ADA] | Headline, caller, odds, sisa waktu; efek `.row-fill` saat hover. |

**Usulan interaktif:**
- **[UBAH] Tape bisa di-pause:** berhenti saat hover/fokus (desktop) atau tap (HP); item baru masuk dengan `.flash`. Saat `prefers-reduced-motion`, tampilkan 5 item terakhir sebagai daftar statis.
- **[BARU] Banner season** di atas Live calls (gelap, tinggi ±72 px): `SEASON · ends in 2d 04:11 · #1 7Jze… +42 pts · See standings →`. Kalau wallet ini masuk papan: `You're #4 this week →`. Klik → `/season`.
- **[BARU] Empty state Following yang mengajak:** selain teks, tampilkan 3 caller teratas (dari `/callers`) dengan tombol Follow langsung di tempat.
- **[BARU] Chip "Copying"** pada baris call yang dibeli otomatis oleh copy vault milik wallet ini.

### 4.2 Halaman call `/c/[call]`

**Tujuan:** pengunjung paham taruhannya dan trade dalam satu layar.
**Masuk dari:** link share (OG card), tape, beranda, profil, season, notifikasi Telegram, `/me`.

**Susunan (desktop dua kolom; HP satu kolom dengan urutan sama):**
1. Headline ("SOL below $50 by Fri 16:00 ET") + caller + **badge** (posisi caller, stake).
2. **Thesis** (kutipan) dan **tangga ladder** kalau ada.
3. Chart harga Pyth vs target, kotak statistik (Time left, Opened at, Target / Settled at, Phoenix perp).
4. Khusus caller: **Back your own call** dan **Put money on your word** (stake).
5. **Panel trade** (Back/Fade, nominal, quote, posisi, Sell, Resolve, Claim). Di dalamnya **hedge hint** kalau punya posisi.
6. **Recent trades** pada call ini.
7. **ShareBar** (copy link, Solflare, Follow di Phoenix + peringatan mainnet).
8. **Takes**.

| Elemen | Status | Detail & teks |
|---|---|---|
| Badge posisi caller (B1 tahap 1) | [ADA] | Dibaca live dari token account caller, refresh 30 s. Varian: `Caller holds 25 YES` (gelap, titik `accent`); `Caller holds 12 NO (faded own call)` (`fade`); `Caller holds no position` (garis tipis, `muted`). Tooltip: "Read live from the caller's token accounts on Solana." |
| Badge stake (B1 tahap 2) | [ADA] | `Staked 20 mUSDC · locked until settlement`. Setelah resolve: `· call hit: returned to the caller` / `· call missed: goes to the treasury` / `· no price verdict: refunded`. Tooltip: "mUSDC the caller locked in the Crier program. A missed call sends it to the treasury." |
| Thesis (B4) | [ADA] | Kutipan serif besar dengan garis kiri `accent`. Keterangan: `— <caller>` + `✓ matches the on-chain hash` (`ok`). Tooltip: "The SHA-256 of this text equals the thesis hash stored in the call account on Solana." |
| Tangga ladder (D3) | [ADA] | Kicker "Part of a ladder · same expiry, stepped targets". Pill per rung: `< $50` + `Back 48¢` (setelah resolve: `YES`/`NO`). Rung aktif gelap; klik pindah ke call itu. Muncul hanya kalau ≥ 2 rung. |
| Kotak "Back your own call" | [ADA] | Hanya untuk caller di call miliknya yang masih live, selama caller tidak memegang posisi. Judul "Back your own call", tombol `Back it with 10 mUSDC` (mengisi panel trade dengan Back 10). |
| Kotak stake "Put money on your word" (B1 tahap 2) | [ADA] | Hanya untuk caller, hanya **10 menit pertama** setelah call dibuat. Input nominal (default 10, maks 1.000), tombol `Stake 10 mUSDC`, hitung mundur "Window closes in 7:42 (10 min after the call opens)". Kalau sudah stake: judul "Add to your stake". Teks: "Lock mUSDC on this call. Hit and it comes back to you; miss and it goes to the treasury. Everyone sees the stake on this page. No early exit." Sukses: "Staked 10 mUSDC on your call. View transaction". |
| Panel trade | [ADA] | Back/Fade, nominal, quote, Sell (25%/50%/All), peringatan beli sisi berlawanan, Resolve (setelah expiry), Claim (setelah resolve). Tidak berubah di revisi ini. |
| Hedge hint (D4) | [ADA] | Muncul kalau punya posisi dan call live: "Hedge your position: Short 0.42 SOL (≈ $61.20)", plus penjelasan delta dan "A model estimate, not advice." |
| Recent trades (A2) | [ADA] | Daftar trade call ini: `WalletTag` · `SideChip` · nominal · umur. |
| Takes (B4) | [ADA] | Judul "Takes" + jumlah. Filter `All` / `Back side` / `Fade side`. Composer (hanya saat call live): textarea maks 280 karakter, `0/280`, tombol `Post`; catatan "Your side is read from your position when you post. Takes are stored by Crier, not on-chain." Item: `SideChip` atau `No position`, `WalletTag`, label `caller`, "holds 40 YES", umur, teks, `Report`. Batas 5 take per jam per wallet. |

**Usulan interaktif:**
- **[UBAH] Badge bisa dibuka:** tap badge stake → popover berisi jumlah, status, aturan ("hit → back to caller, miss → treasury") dan link ke akun stake di explorer.
- **[UBAH] Stake chip cepat:** ganti input bebas dengan chip `5 / 10 / 25 / Custom`, plus cincin progres untuk sisa jendela 10 menit. Saat < 2 menit, cincin berubah `accent` dan berdenyut.
- **[BARU] Satu kartu "Caller's conviction"** yang menggabungkan badge posisi + stake + thesis, supaya follower membaca keyakinan caller di satu tempat, bukan tiga elemen terpisah.
- **[BARU] Reaksi cepat di Takes:** tombol `Agree` / `Disagree` per take (hitungan saja) sebagai interaksi termurah sebelum menulis. Take dengan sisi berlawanan dari pembaca ditandai "other side".
- **[BARU] Tombol "Copy this caller"** kecil di bawah nama caller → membuka panel copy di profil (atau sheet langsung, lihat §4.4).
- **[BARU] Setelah trade pertama:** toast `Want a ping when this settles? Notify me on Telegram` (hanya kalau bot aktif) dan `Follow <caller>`.

### 4.3 Buat call `/new`

**Tujuan:** caller membuat call (tunggal atau ladder) dengan satu tanda tangan per call.

| Elemen | Status | Detail |
|---|---|---|
| Form dasar | [ADA] | Aset (SOL/BTC), arah (above/below), target, expiry (preset atau custom, minimal 16 menit, maks 30 hari), likuiditas (min 50 mUSDC), preview odds pembukaan. |
| Thesis | [ADA] | Label "Why? (optional)" (dark card), placeholder "ETF outflows and a token unlock on Thursday…", penghitung `0/280`, catatan "Hashed on-chain with your call, shown on its page". |
| Ladder | [ADA] | Toggle `Make it a ladder` / `Ladder on`. Pilihan **Rungs** 2/3/4 dan **Step** 1%/2%/5%. Daftar rung: "1. SOL below $50". Validasi: "Every rung must be on the downside of spot and within ±50%." Ringkasan: "3 calls × 100 mUSDC = 300 mUSDC deposit. Each rung is its own market and counts as one call in the limits." |
| Proses pembuatan | [ADA] | Tombol publish; untuk ladder: satu tx per rung, lalu "Linking the ladder…". Setelah sukses → halaman call dengan `?new=1`. |

**Usulan interaktif:**
- **[UBAH] Langkah sesudah publish dalam satu sheet** (pakai `TxSheet` + `ProgressList`): `Call is live ✓` → `Back it · 10 mUSDC` → `Stake on it · 10 mUSDC` → `Share`. Setiap langkah bisa di-skip. Sekarang langkah-langkah ini tersebar di halaman call; menyatukannya membuat caller lebih sering stake dan share.
- **[BARU] Preview ladder visual:** tangga horizontal dengan odds per rung yang langsung berubah saat Rungs/Step diganti.
- **[BARU] Preview kartu share** (OG) di samping form, ter-update saat mengetik headline dan thesis.

### 4.4 Profil caller `/u/[caller]`

**Tujuan:** membuktikan kualitas caller, lalu mengubah pengunjung menjadi follower atau copier.

**Susunan:** nama + rekor (`12–4`) + jumlah follower → **Follow** → **skor** → **Share record** → **panel copy vault** → kartu "Caller vault" (fee, Withdraw, likuiditas yang bisa ditarik; khusus pemilik) → "Last 20 calls" → bagian lain.

| Elemen | Status | Detail |
|---|---|---|
| Follow (B3) | [ADA] | Pill `Follow` → `Following`. Nonaktif sampai daftar follow wallet selesai dimuat (mencegah follow ganda). Jumlah follower "/ 12 followers". Tidak tampil di profil sendiri. Batas 30 aksi follow per jam, maks 500 caller. |
| Skor (B5) | [ADA] | Pill skor: hit rate, **Edge** ("How much more often this caller is right than the market expected when each call opened."), **Contrarian** ("Calls that hit even though the market gave them under 50% when they opened."). Butuh ≥ 3 call settled, kalau kurang: "Needs 3 settled calls". |
| Share record (B2) | [ADA] | Kicker "Share my record" (pemilik) / "Share record". Pill `Post on X`, `Copy link` → `Link copied`, `Download card` (PNG OG 1200×630). |
| Panel copy vault (D2) | [ADA] | Lihat state lengkap di §5.4. Tidak tampil di profil sendiri. |

**Usulan interaktif:**
- **[UBAH] Panel copy jadi wizard 3 langkah** (sheet di HP, kartu di desktop): (1) pilih sisi `Back every call` / `Fade every call`; (2) chip nominal per call `1 / 2 / 5 / Custom` + `Max open 1–3`; (3) deposit dengan saran "covers N calls" dan tombol `Start copying · 10 mUSDC`. Saat ini semuanya satu form dengan input bebas.
- **[BARU] Simulasi "If you had copied":** dari 10 call terakhir caller, hitung hasil hipotetis copy Back 2 mUSDC (misalnya "+6.40 mUSDC over 10 calls"). Ditandai jelas sebagai hitungan mundur, bukan janji.
- **[BARU] Riwayat copy** di dalam panel saat vault aktif: daftar call yang sudah di-copy (headline, sisi, nominal, hasil), bukan hanya angka "Copied 3".
- **[BARU] Grafik rekor kecil** (`ResultDots` 10 terakhir, bisa di-hover untuk melihat headline) di samping skor.

### 4.5 Leaderboard `/callers`

| Elemen | Status | Detail |
|---|---|---|
| Tabel | [ADA] | Kolom: peringkat, caller, rekor, hit, **Edge**, **Contrarian** (desktop), follower, Follow. Header kolom bisa diklik untuk mengurutkan; ada `?` dengan penjelasan. |

**Usulan interaktif:**
- **[BARU] Filter aset** (`All / SOL / BTC`) dan **filter periode** (`All time / This week`), yang terakhir sama dengan papan season.
- **[BARU] Baris "you"** yang menempel di bawah layar kalau wallet ini adalah caller.
- **[BARU] Ekspansi baris:** klik baris (bukan nama) → membuka 3 call terakhir + tombol `Copy` dan `Follow`, tanpa pindah halaman.

### 4.6 Portfolio `/me` (halaman baru)

**Tujuan:** semua posisi di satu tempat; tidak ada kemenangan yang terlupa.
**Masuk dari:** menu wallet (Portfolio), titik hijau claimable, notifikasi "You won".

**Susunan:** desktop dua kolom (kiri: ringkasan sticky 420 px; kanan: tab + daftar). HP: ringkasan di atas.

| Elemen | Status | Detail |
|---|---|---|
| Ringkasan (kartu gelap) | [ADA] | `Value now` (angka besar), `Claimable` (pill `ok` kalau > 0), `P&L, all time` + "x on positions held · y closed", `Open positions`. |
| Tombol Claim all | [ADA] | `Claim all 3` atau `Nothing to claim` (nonaktif). Catatan: "Values are marked at the current odds, before the 2% sell fee. Settled wins pay 1 mUSDC per token." |
| Sheet Claim all | [ADA] | Judul "Claiming 1 of 3" → "Claimed 3 calls" atau "2 claimed, 1 failed". Per baris: ikon status (spinner/✓/✗), headline, `tx ↗`, pesan error singkat. Tombol `Done` / `Close (retry the failed ones later)`. Esc menutup saat selesai. |
| Tab | [ADA] | `Open` / `Claimable` / `Settled`, dengan jumlah. Otomatis ke Claimable kalau tidak ada posisi terbuka. |
| Baris posisi | [ADA] | Headline, sisi + jumlah token, nilai, P&L per posisi, status. |
| Telegram | [ADA] | Muncul hanya kalau bot aktif. Belum tertaut: tombol `Notify me on Telegram` + "15 minutes before your calls end, when they settle, and when callers you follow post." Tertaut: "Telegram alerts are on. Send /stop to the bot to turn them off." |
| Copying (D2) | [ADA] | Daftar vault: "Crier house · Back 1 · paused" + "0 open · 3 idle". Klik → profil caller (tempat vault diatur). |
| Link | [ADA] | `Your calls and fees →` ke profil sendiri. |
| Empty | [ADA] | "Connect a wallet or trade once with the instant wallet: your positions show up here." |

**Usulan interaktif:**
- **[UBAH] Atur vault langsung di `/me`:** setiap vault menjadi kartu kecil dengan `Pause/Resume`, `Add 10`, `Withdraw idle`, tanpa harus pindah ke profil.
- **[UBAH] Claim per baris:** tombol `Claim` kecil di setiap baris tab Claimable, selain Claim all.
- **[BARU] Klik baris → panel geser** (drawer) berisi chart mini, posisi, dan tombol `Sell` / `Claim` / `Open call`, supaya user tidak kehilangan konteks daftar.
- **[BARU] Saat sukses Claim all:** `.confetti` sekali + angka saldo di chip wallet `.flash`.
- **[BARU] Kartu "Your season"** kecil (peringkat dan syarat), dengan link ke `/season`.

### 4.7 Season `/season` (halaman baru) — **paling perlu dibuat interaktif**

**Kondisi sekarang [ADA]:** hanya data. Isinya:
- Kicker "Week of Dec 7 – Dec 13 (UTC)", judul "Season", kotak `Ends in` + hitung mundur.
- Dua kolom: **Callers** ("Edge over the opening odds, on calls Pyth settled this week. At least 3 settled calls.") dan **Traders** ("Realized P&L on calls settled this week: sells and claims minus buys. Wins count once claimed. At least 3 trades.").
- Masing-masing: podium (urutan 2-1-3, hadiah 500 / 250 / 100 mUSDC) + tabel (#, caller/trader, Edge atau P&L, Hit–settled atau Trades).
- Kotak **Rules** (4 poin: minggu UTC, admin-settled tidak dihitung, wallet tim dikecualikan, hadiah dikirim manual setelah cek wash trading).
- "Last week: … topped callers · … topped traders."
- Refresh otomatis 60 s. **Satu-satunya yang bisa diklik:** nama caller → profil.

**Masalah:** halaman memberi tahu siapa yang menang, tetapi tidak mengajak user ikut. Tidak ada aksi, tidak ada posisi "kamu", nama trader tidak bisa diklik.

**Desain baru:**

```
HP (375)
┌───────────────────────────────────┐
│ (season) Week of Dec 7 – Dec 13   │
│ Season                 Ends in    │
│                        2d 04:11:09│
│ ┌───────────────────────────────┐ │
│ │ YOUR SEASON            [BARU] │ │  kartu ink, sticky di HP saat scroll
│ │ Caller  #4 · +12 pts          │ │
│ │ Trader  not ranked yet        │ │
│ │ ▓▓▓▓▓░░░ 2 of 3 trades        │ │  progress ke syarat
│ │ [ Make a call ] [ Trade live ]│ │
│ └───────────────────────────────┘ │
│ [ Callers | Traders ]     [BARU]  │  Tabs (HP); desktop tetap dua kolom
│      ┌─1─┐                        │
│ ┌─2─┐│   │┌─3─┐                   │  podium, hadiah "500 mUSDC (test)"
│ ...                               │
│ #  Caller      Edge   Hit–settled │
│ 1  7Jze…  ▸    +42    5–6         │  baris bisa dibuka [BARU]
│ 4  you    ▸    +12    3–4   ←──── │  baris "you" disorot [BARU]
│ ...                               │
│ How scoring works ▸        [BARU] │  accordion
│ Rules ▸                           │
│ Past seasons ▸             [BARU] │
└───────────────────────────────────┘
```

| Elemen | Status | Interaksi |
|---|---|---|
| Kartu **Your season** | [BARU] | Untuk wallet aktif: peringkat caller dan trader, angka (Edge / P&L), dan progres ke syarat minimum ("2 of 3 settled calls", "1 more trade to qualify"). Tombol: `Make a call` (→ `/new`), `Trade live calls` (→ `/#live`). Tanpa wallet: "Trade once to join this week's season" + `See live calls`. Di HP menempel di bawah layar sebagai bar ringkas saat di-scroll. |
| Tab Callers / Traders (HP) | [BARU] | Satu papan per layar di HP; desktop tetap dua kolom. Tab aktif digarisbawahi `accent` 3 px. |
| Podium | [UBAH] | Nama trader juga bisa diklik. Juara #1 diberi `Star` `accent` di belakang. Slot kosong: "Open spot" + `Claim it` → aksi yang sesuai (make a call / trade). |
| Baris tabel | [UBAH] | Baris bisa dibuka (accordion): untuk caller, 3 call minggu ini (headline, hasil, odds pembukaan) + `Follow` + `Copy`; untuk trader, 3 trade terbesar + link ke call. Baris "you" disorot (`bg-accent/15`, label `you`). |
| Baris "Updated 12s ago" | [BARU] | Kecil di atas tabel; angka yang berubah memakai `.flash`. |
| How scoring works | [BARU] | Accordion dengan contoh. Edge adalah rata-rata (hasil − peluang YES saat call dibuka) dalam poin: "Opened at 30% and hit: +70. Opened at 80% and hit: +20. Opened at 80% and missed: −80." Membantu orang paham bahwa call berani bernilai lebih. |
| Rules | [UBAH] | Jadi accordion (tertutup default di HP). |
| Past seasons | [BARU] | Daftar minggu sebelumnya (juara caller dan trader, hadiah, link tx pembayaran kalau sudah dibayar). Sekarang hanya satu kalimat "Last week". |
| Momen juara | [BARU] | Kalau wallet aktif adalah juara minggu lalu: `.confetti` sekali + toast "You finished #1 last week. 500 mUSDC (test) sent." |

### 4.8 Stats `/stats`

| Elemen | Status | Detail |
|---|---|---|
| Angka utama | [ADA] | Calls, wallets (instant / own wallet), trades, volume, fee caller; total per origin (builder / self / independent). |
| Baris community | [ADA] | Follow, wallet tertaut Telegram, copy vault, stake. |
| Ledger | [ADA] | Tabel setiap trade dengan origin; trade copy vault diberi label "Copy Back/Fade". Ada unduhan JSON. |

**Usulan interaktif:**
- **[BARU] Filter ledger:** origin (`All / Independent / Self / Builder / Copy`), aset, dan kotak cari wallet atau call.
- **[BARU] Grafik harian** kecil (trades dan wallet unik per hari) di atas angka utama.
- **[BARU] Sorot "you"** di ledger untuk trade wallet aktif.

### 4.9 Pesan bot Telegram (A3)

Desain sebagai frame HP (gelembung chat Telegram). Teks polos tanpa format, persis dari `notifier/src/messages.ts`:

| Kejadian | Teks |
|---|---|
| Call baru dari caller yang di-follow | `New call by 7Jze…3E: SOL below $50 by Fri 16:00 ET. Opens at 42% YES.` ↵ `Back it or fade it: <call link>` |
| 15 menit sebelum berakhir (pemegang posisi) | `15 minutes left: SOL below $50 by Fri 16:00 ET (by 7Jze…3E), now 61% YES. You hold 40.00 YES.` ↵ `<call link>` |
| Settle, menang | `Settled YES: SOL below $50 by Fri 16:00 ET (by 7Jze…3E). You won 40.00 mUSDC. Claim it: <site>/me` |
| Settle, kalah | `Settled NO: … (by 7Jze…3E). Your side missed this time.` ↵ `<call link>` |
| Setelah menautkan | `Linked to 7Jze…3E. You will hear when your calls are ending or settled, and when callers you follow post.` + bantuan perintah |

> Kalau desain mengubah teks (misalnya menambah emoji), tandai di frame supaya `messages.ts` ikut diubah. Bot belum live; menunggu token.

---

## 5. Flow pengguna

Diagram memakai Mermaid (dirender di GitHub). Langkah yang membuat **transaksi on-chain** ditandai ⚡.

### 5.1 Visitor dari link → trade pertama (< 60 detik)

```mermaid
flowchart TD
  A[Klik link call di X/Telegram] --> B[Halaman call: headline, badge caller, odds, chart]
  B --> C{Wallet?}
  C -- tidak --> D[Tap apa saja: instant wallet dibuat + diisi SOL & mUSDC]
  C -- ya --> E
  D --> E[Pilih Back atau Fade, nominal 1/5/20]
  E --> F[⚡ Back/Fade]
  F --> G[Notice: Backed for $5 · View transaction]
  G --> H{Bot aktif?}
  H -- ya --> I[Toast: Notify me on Telegram]
  H -- tidak --> J[Toast: Follow caller]
  I --> J
```

**Kebutuhan:** tombol trade siap dipakai < 10 detik di HP lambat (terukur median 8,7 s). Tidak ada layar perantara antara link dan tombol Back.

### 5.2 Caller: buat call → yakinkan follower → share

```mermaid
flowchart TD
  A[/new: aset, arah, target, expiry, likuiditas/] --> B[Opsional: thesis ≤ 280]
  B --> C{Ladder?}
  C -- ya --> D[Rungs 2–4, step 1/2/5%]
  C -- tidak --> E
  D --> E[⚡ Publish: 1 tx per call, relayer bayar rent]
  E --> F[Halaman call ?new=1]
  F --> G[⚡ Back your own call · 10 mUSDC]
  F --> H[⚡ Stake: jendela 10 menit]
  G --> I[Badge: Caller holds 10 YES]
  H --> J[Badge: Staked 10 mUSDC · locked]
  I --> K[Share: Post on X / Copy link / Solflare]
  J --> K
  K --> L[Follower trade → fee 1% ke caller]
  L --> M[Resolve oleh keeper/siapa pun] --> N[Rekor naik · Share my record]
```

**Usulan desain (§4.3):** langkah G, H dan K disatukan dalam satu sheet setelah publish.

### 5.3 Stake: siklus hidup

```mermaid
stateDiagram-v2
  [*] --> Tersedia: call dibuat (caller saja)
  Tersedia --> Terkunci: ⚡ stake_on_call (≤ 10 menit)
  Tersedia --> Tutup: lewat 10 menit tanpa stake
  Terkunci --> Terkunci: ⚡ tambah stake (masih ≤ 10 menit)
  Terkunci --> Kembali: call HIT (YES) → ke caller
  Terkunci --> Hangus: call MISS (NO) → treasury
  Terkunci --> Refund: stale / admin-settled → ke caller
```

| State | Yang dilihat caller | Yang dilihat follower |
|---|---|---|
| Tersedia | Kotak "Put money on your word" + hitung mundur | Tidak ada |
| Terkunci | "Add to your stake" (selama jendela) + badge | Badge `Staked X mUSDC · locked until settlement` |
| Kembali | Badge "call hit: returned to the caller"; mUSDC kembali otomatis (keeper) | Sama |
| Hangus | Badge "call missed: goes to the treasury" | Sama |
| Refund | Badge "no price verdict: refunded" | Sama |

Aturan: tidak bisa ditarik sebelum settle. Pengembalian dan penyitaan dijalankan otomatis oleh keeper (permissionless).

### 5.4 Copy vault: siklus hidup

```mermaid
stateDiagram-v2
  [*] --> BelumAda
  BelumAda --> Aktif: ⚡ copy_open (sisi, per call, max open 1–3, deposit)
  Aktif --> Aktif: caller membuat call → ⚡ keeper copy_execute (≤ 10 menit, slippage ≤ 5%)
  Aktif --> Dijeda: ⚡ Pause
  Dijeda --> Aktif: ⚡ Resume
  Aktif --> DanaKurang: idle < per call
  DanaKurang --> Aktif: ⚡ Add 10 mUSDC
  Aktif --> Aktif: call settle → ⚡ keeper copy_settle (kemenangan masuk vault)
  Dijeda --> Tutup: ⚡ Close vault (open = 0)
  Aktif --> Tutup: ⚡ Close vault (open = 0)
  Tutup --> [*]
```

| State | Teks di panel (profil caller) | Tombol |
|---|---|---|
| Belum ada | "Copy <caller>" + "Each new call by this caller is bought for you within 10 minutes, at most 5% above its opening price, or skipped. Settles by itself; withdraw idle mUSDC anytime." Kalau per call > 5: "Large copies move thin markets past the 5% bound and get skipped." | Sisi `Back (YES)` / `Fade (NO)`, `Per call` (maks 50), `Max open` 1–3, `Deposit` (maks 1.000), `Copy with 10 mUSDC` |
| Aktif | "Copying: Back 2 mUSDC per call"; statistik `Idle`, `Open 1 / 2`, `Copied 3` | `Pause`, `Add 10 mUSDC`, `Withdraw idle`, `Close vault` |
| Dijeda | "Paused: Back 2 mUSDC per call"; "Copying paused. Open positions still settle." | `Resume`, dan yang lain sama |
| Dana kurang | "Not enough idle mUSDC for the next copy. Add funds." (`rust`) | `Add 10 mUSDC` ditonjolkan |
| Ada posisi terbuka | `Close vault` nonaktif, tooltip "Wait until open copies settle" | — |
| Ditutup | "Vault closed. Everything is back in your wallet." → kembali ke state Belum ada | — |

Setiap aksi menampilkan notice dengan `View transaction`. Di `/me`, vault tampil sebagai "Crier house · Back 1 · paused · 0 open · 3 idle".

**Kenapa sebuah copy bisa di-skip** (perlu ruang di desain riwayat copy): lewat 10 menit dari call dibuka, harga sudah naik > 5% dari harga pembukaan, vault dijeda, open sudah mencapai max, atau idle kurang.

### 5.5 Follow → notifikasi → kembali

```mermaid
flowchart LR
  A[Profil / callers / halaman call] --> B[Follow]
  B --> C[Tab Following di beranda]
  B --> D{Telegram tertaut?}
  D -- tidak --> E[/me: Notify me on Telegram → buka bot → /start/]
  D -- ya --> F[Bot: call baru dari caller ini]
  E --> F
  F --> G[Halaman call → ⚡ Back/Fade]
```

### 5.6 Menang → Claim all

```mermaid
flowchart LR
  A[Call settle] --> B[Titik hijau di chip wallet / bot: You can claim]
  B --> C[/me · tab Claimable/]
  C --> D[Claim all N]
  D --> E[Sheet: Claiming 1 of N … ⚡ per call]
  E --> F{Semua sukses?}
  F -- ya --> G[Claimed N calls · Done · saldo naik]
  F -- tidak --> H[2 claimed, 1 failed · coba lagi nanti]
```

### 5.7 Ikut season (flow baru, setelah §4.7 dibangun)

```mermaid
flowchart TD
  A[Banner season di beranda / menu Season] --> B[/season · kartu Your season/]
  B --> C{Sudah memenuhi syarat?}
  C -- belum --> D[Progres: 1 more trade · tombol Trade live calls / Make a call]
  D --> E[⚡ Trade / buat call] --> B
  C -- ya --> F[Baris you disorot · peringkat]
  F --> G[Buka baris pesaing → Follow / Copy]
  B --> H[Minggu berakhir → hadiah dikirim manual → toast juara]
```

### 5.8 Takes

```mermaid
flowchart LR
  A[Halaman call live] --> B[Tulis take ≤ 280]
  B --> C[Tanda tangan pesan, tanpa tx]
  C --> D[Take muncul dengan sisi dari posisi: BACK / FADE / No position]
  D --> E[Filter Back side / Fade side]
  D --> F[Report]
```

Batas 5 take per jam. Tanda tangan pesan pada instant wallet terjadi tanpa prompt; pada Solflare/Phantom muncul prompt "sign message" (bukan transaksi, tanpa biaya).

---

## 6. Komponen

### 6.1 Sudah ada (pakai ulang, rapikan bila perlu)

| Komponen | Dipakai di |
|---|---|
| `SideChip` (BACK `accent` / FADE `fade`) | Tape, Takes, recent trades |
| `WalletTag` (identicon + alamat pendek, varian `team`, `you`) | Tape, Takes, recent trades |
| `Score` pills + `ResultDots` | Profil, `/callers` |
| Badge posisi caller, badge stake | Halaman call |
| `TxSheet` / sheet Claim all dengan daftar langkah | `/me` |
| `FollowButton` | Profil, `/callers` |
| `Toast` | Semua |
| `Countdown` (`SeasonClock`, jendela stake) | Season, halaman call |

### 6.2 Baru (perlu didesain untuk usulan interaktif)

| Komponen | Bentuk | Dipakai di |
|---|---|---|
| `YourCard` | Kartu gelap: peringkat/angka, progress bar ke syarat, 1–2 tombol aksi; varian sticky bar ringkas untuk HP | `/season`, `/me`, banner beranda |
| `ExpandRow` | Baris tabel dengan chevron, panel isi di bawahnya (3 item + tombol aksi) | `/season`, `/callers` |
| `ChipAmount` | Deretan chip nominal + `Custom` yang berubah menjadi input | Stake, copy wizard, Back your own call |
| `WindowRing` | Cincin progres sisa waktu (10 menit), berubah `accent` di < 2 menit | Stake, copy (riwayat) |
| `Accordion` | Judul + chevron, isi teks | Season (scoring, rules, past seasons) |
| `Drawer` | Panel geser dari kanan (desktop) / bawah (HP) | Detail posisi di `/me` |
| `VaultCard` | Kartu kecil vault dengan status + 3 aksi | `/me`, profil |
| `UpdatedAgo` | Teks kecil "Updated 12s ago" | Semua daftar auto-refresh |
| `FilterBar` | Pill filter + kotak cari | `/stats`, `/callers` |

Setiap komponen: default, hover, focus (outline `accent` 3 px), disabled (`opacity-40`), loading (skeleton `paper-deep`), error.

---

## 7. Status global yang wajib ada di setiap frame

| Status | Tampilan |
|---|---|
| Wallet sedang disiapkan | Chip wallet "Setting up your wallet…"; tombol aksi nonaktif dengan alasan |
| Saldo tidak cukup | Tombol berubah "Not enough mUSDC" + link `Get test funds` |
| Transaksi berjalan | Tombol "Staking…" / "Opening…" / "Sending…", nonaktif |
| Sukses | Notice netral + `View transaction` |
| Gagal | Notice `rust` dengan satu kalimat yang bisa dimengerti (mis. "The price moved before your trade landed. Check the new quote and try again.") |
| RPC sibuk | "Solana devnet is busy. Try again in a few seconds." |
| Wallet di mainnet | Peringatan untuk pindah ke devnet (Solflare) |

---

## 8. Daftar frame untuk Pencil

Prioritas: **P0** = langsung berdampak ke traksi atau demo video; **P1** = merapikan yang ada; **P2** = bagus kalau sempat.

| # | Frame | HP | Desktop | Prioritas | Isi |
|---|---|---|---|---|---|
| 1 | `/season` interaktif | ✓ | ✓ | P0 | Your season (3 varian: tanpa wallet, belum memenuhi syarat, sudah ranking), tabs, podium, baris expand, baris you, accordion |
| 2 | Halaman call: blok keyakinan caller | ✓ | ✓ | P0 | Badge posisi + stake + thesis jadi satu kartu; popover stake; 5 state stake (§5.3) |
| 3 | Halaman call: stake box untuk caller | ✓ | ✓ | P0 | Chip nominal, WindowRing, sukses/gagal |
| 4 | Sheet sesudah publish | ✓ | ✓ | P0 | Call is live → Back it → Stake → Share, dengan skip |
| 5 | Panel copy wizard (profil) | ✓ | ✓ | P0 | 3 langkah + semua state §5.4 + riwayat copy + simulasi "If you had copied" |
| 6 | `/me` | ✓ | ✓ | P1 | Ringkasan, tab, Claim per baris, drawer posisi, VaultCard, Telegram (2 state), Your season mini |
| 7 | Sheet Claim all | ✓ | ✓ | P1 | Berjalan, sebagian gagal, sukses + confetti |
| 8 | Beranda: tape + banner season + Following kosong | ✓ | ✓ | P1 | Tape (jalan, pause), banner (umum / "You're #4"), empty Following dengan 3 caller |
| 9 | `/callers` | ✓ | ✓ | P1 | Filter aset/periode, baris expand, baris you |
| 10 | Takes | ✓ | ✓ | P1 | Composer, filter, item (4 varian sisi), Agree/Disagree, report |
| 11 | `/new`: ladder + preview kartu | ✓ | ✓ | P2 | Tangga visual, preview OG |
| 12 | `/stats` dengan filter dan grafik | ✓ | ✓ | P2 | FilterBar, grafik harian, sorot you |
| 13 | Pesan bot Telegram | ✓ | — | P2 | 3 jenis + sambutan |
| 14 | Komponen baru §6.2 | ✓ | ✓ | P0 | Semua state |

**Untuk video pitch:** frame 2–5 (stake dan copy) dan frame 1 (season) yang paling terlihat di demo. Kerjakan lebih dulu.

---

## 9. Batasan & angka (dari kode)

| Hal | Nilai | Sumber |
|---|---|---|
| Jendela stake setelah call dibuat | 10 menit | `STAKE_WINDOW_SECS` |
| Nominal stake (UI) | > 0, maks 1.000 mUSDC | `CallStake.tsx` |
| Jendela copy setelah call dibuat | 10 menit | `COPY_WINDOW_SECS` |
| Batas harga copy | ≤ 5% di atas harga pembukaan | `COPY_SLIPPAGE_BPS` |
| Max open per vault | 1–3 | `COPY_MAX_OPEN` |
| Per call (UI) / deposit (UI) | ≤ 50 / ≤ 1.000 mUSDC | `CopyPanel.tsx` |
| Ladder | 2–4 rung, step 1/2/5% | `lib/ladder.ts`, `/new` |
| Thesis / take | maks 280 karakter | `MAX_TEXT` |
| Take | 5 per jam per wallet | `/api/takes` |
| Follow | 30 aksi per jam, maks 500 caller | `follow.ts` |
| Skor (Edge, Contrarian) | butuh ≥ 3 call settled | `MIN_SETTLED_FOR_SCORE` |
| Season | caller ≥ 3 call settled; trader ≥ 3 trade; hadiah 500/250/100 mUSDC (test); minggu UTC Senin–Minggu | `lib/season.ts` |
| Tape tampil | ≥ 3 trade dalam 24 jam | `MIN_TAPE_TRADES` |
| Refresh | tape 15 s · Takes 20 s · copy vault 20 s · badge posisi/stake 30 s · season 60 s | komponen terkait |
| Expiry call | 16 menit – 30 hari | `/new` |
| Likuiditas call | min 50 mUSDC | `/new` |

---

## 10. Yang tidak boleh berubah tanpa diskusi

- Warna sisi: Back = `accent`, Fade = `fade`. Menang = `ok`, kalah/error = `rust`.
- Banner devnet dan disclaimer di setiap layar.
- Peringatan mainnet di setiap link ke Phoenix.
- Kata kerja produk: **Back, Fade, Call, Settle, Claim, Stake, Copy**.
- Label jujur untuk data off-chain (Takes, Follow) dan link explorer untuk data on-chain.
- Target sentuh ≥ 44 px di HP; Back/Fade tidak dibedakan hanya dengan warna (selalu ada panah dan kata).
