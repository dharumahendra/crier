# Crier: Panduan UI/UX untuk Fitur Pertumbuhan

> Pasangan dokumen ini: rencana teknis [`docs/superpowers/plans/2026-12-07-crier-growth-features.md`](../superpowers/plans/2026-12-07-crier-growth-features.md). ID fitur (A1, B3, D1, …) sama di kedua dokumen. Teks UI ditulis dalam **bahasa Inggris** (bahasa app); penjelasan dalam bahasa Indonesia.

---

## 1. Prinsip

| Prinsip | Artinya di layar |
|---|---|
| **Traksi = fitur** | Setiap layar baru harus punya jalan ≤ 1 klik ke Back/Fade atau Claim. Waktu dari klik link ke trade pertama tetap < 60 s di HP |
| **Orang dulu, market kemudian** | Lapisan sosial adalah pembeda Crier: nama caller, rekornya, dan siapa yang Back/Fade selalu terlihat di dekat odds |
| **Jujur dan bisa dicek** | Angka yang berasal dari chain diberi tautan ke explorer. Wallet tim diberi label "team". Data yang tidak on-chain (thesis, balasan, follow) tidak boleh terlihat seolah on-chain |
| **Mobile dulu** | Desain HP dibuat lebih dulu (lebar 375 px), lalu diperluas ke desktop (1440 px, gutter 52 px) |
| **Satu gaya** | Pakai token dan komponen yang sudah ada (§2). Komponen baru (§3) harus terasa sebagai bagian dari sistem yang sama: kertas hangat, tinta hitam, oranye untuk aksi |
| **Devnet terlihat** | Banner devnet dan disclaimer tetap ada di semua layar baru. Hadiah season dan saldo selalu ditulis "mUSDC (test)" |

---

## 2. Design system yang sudah ada (wajib dipakai)

Sumber: `app/src/app/globals.css`, `app/src/components/ui.tsx`.

### 2.1 Warna
| Token | Hex | Dipakai untuk |
|---|---|---|
| `paper` | `#f2eee6` | Latar utama (terang) |
| `paper-deep` | `#e8e1d5` | Latar sekunder, kotak notice |
| `ink` | `#000000` | Teks, kartu gelap, latar hero desktop |
| `ink-soft` | `#3b3833` | Teks paragraf |
| `muted` | `#77716a` | Label, kicker, metadata |
| `rule` | `#d8d1c5` | Garis pemisah baris |
| `char` / `char-2` | `#1c1c1c` / `#2a2a2a` | Permukaan di dalam kartu gelap |
| `accent` | `#ff6000` | **Semua yang bisa diklik**, sisi **Back/YES**, live dot |
| `accent-deep` | `#d94f00` | Hover aksi |
| `fade` | `#ffa559` | Sisi **Fade/NO** |
| `rust` | `#b8461b` | Error, kalah |
| `ok` | `#1f7a4d` | Menang, sukses, claimable |

**Aturan warna sisi:** Back selalu `accent`, Fade selalu `fade`, di semua fitur baru (tape, balasan, portfolio, copy-back). Menang = `ok`, kalah = `rust`. Jangan pakai merah/hijau trading generik.

### 2.2 Tipografi
| Kelas | Font | Dipakai untuk |
|---|---|---|
| `.display` | Inter Tight 800, tracking −0.055em | Judul halaman, headline call, angka besar |
| `.hero-wide` / `.ticker` | Archivo extended | Hero landing, label ticker |
| `.hero-serif` | Fraunces italic | Aksen emosional (dipakai hemat: maksimal 1 per layar) |
| `.kicker` | JetBrains Mono 13 px, `muted` | Label bagian "(03) Live calls" |
| `.num` | JetBrains Mono tabular | **Semua angka**: odds, harga, mUSDC, countdown, skor |
| sans (Inter) | — | Paragraf dan tombol |

Skala judul halaman yang sudah dipakai: `text-[64px] md:text-[112px] lg:text-[128px]` (section homepage), `text-[80px] md:text-[150px]` (`/callers`), `text-[48px] sm:text-[76px] xl:text-[96px]` (headline call).

### 2.3 Bentuk & komponen
| Pola | Spesifikasi |
|---|---|
| Kartu besar | `rounded-[28px]`, `p-5 sm:p-8`; gelap (`bg-ink text-paper`) untuk data live, terang (`paper-deep`) untuk info |
| Tombol utama | `press rounded-2xl py-4 text-[17px] font-semibold`; Back `bg-accent`, Fade `bg-fade`, netral `bg-ink text-paper` |
| Tombol pill | `rounded-full px-5 py-2.5`, untuk aksi sekunder (Follow, Share) |
| Baris daftar | `CallRow` + `.row-fill` (tinta mengisi dari tengah saat hover, panah berputar 45°) |
| Stat box | `StatBox` di halaman call (label mono + nilai `num`) |
| Sheet transaksi | `TxSheet` (scrim + `rise-in`), untuk semua alur multi-tx baru |
| Toast | `Toast` untuk konfirmasi singkat |
| Ikon | `ArrowUpRight`, `ArrowRight`, `Check`, `CheckCircle`, `Close`, `Bolt`, `Star`, `Asterisk`, `CrierMark` |

### 2.4 Gerak
| Kelas | Dipakai untuk |
|---|---|
| `.press` | Semua tombol (scale 0.97) |
| `.live-dot` | Status live |
| `.marquee-track` | Tape dan ticker (28 s per putaran) |
| `.rise-in` / `.drop-in` | Sheet dan notice |
| `.flash` | Angka yang baru berubah |
| `.confetti` | Hanya untuk momen menang/sukses besar (trade pertama, claim, juara season) |
| `.shake` | Error input |

`prefers-reduced-motion` sudah dimatikan secara global. Komponen baru tidak boleh menambah animasi yang lolos dari aturan itu.

---

## 3. Komponen baru (tambahkan ke sistem, lalu pakai ulang)

| Komponen | Bentuk | Dipakai di |
|---|---|---|
| `SideChip` | Pill kecil `rounded-full px-2.5 py-0.5 font-mono text-[12px] font-bold`; Back = `bg-accent`, Fade = `bg-fade`, teks `ink`. Isi: `↗ BACK` / `↘ FADE` (panah sama dengan hero switch) | Tape, balasan, portfolio, copy-back |
| `WalletTag` | Identicon starburst 16 px (`Star` dengan warna dari hash alamat, palet terbatas ke token) + `shortAddr` mono. Varian `team` (label "team" di pill `paper-deep`) dan `you` (label "you" di pill `ink`) | Tape, balasan, leaderboard, follow |
| `ScorePill` | Angka mono + label: `75% hit`, `+18 pts edge`, `4 contrarian` | `/callers`, profil, kartu rekor |
| `ResultDots` | 5–10 titik 8 px: `ink` = hit, `fade` = missed, `ink/20` = stale (sama dengan grid hasil di profil); tooltip berisi headline call | Profil, kartu rekor, baris `/callers` |
| `Tabs` | Teks `display` 20–24 px; tab aktif digarisbawahi 3 px `accent`; dapat digeser di HP | `/me`, `/season`, homepage (All / Following) |
| `EmptyState` | `Star` besar `accent` + 1 kalimat + 1 tombol aksi | Semua daftar baru |
| `ProgressList` | Daftar langkah di dalam `TxSheet`: ikon status (spin / `Check` / `Close`), label, link explorer | Claim all, ladder, back sendiri |
| `Countdown` | `num` `hh:mm:ss`; di bawah 15 menit berubah `accent` + `live-dot` | Kartu call, season, notifikasi in-app |
| `Composer` | Textarea `rounded-2xl bg-paper-deep`, penghitung `0/280` mono, tombol kirim pill | Thesis, balasan |
| `Badge` (skin in the game) | Pill `bg-ink text-paper` + ikon `Bolt` `accent`: "Caller holds 25 YES" | Kartu call, halaman call, baris live |

Setiap komponen baru punya status: default, hover, focus (`outline accent 3px` global), disabled (`opacity-40`), loading (skeleton `bg-paper-deep` beranimasi opacity, bukan shimmer berwarna).

---

## 4. Arsitektur informasi

### 4.1 Peta halaman
```
/                 Hero · Trade tape (A2) · Live calls [All | Following] (B3) · How it works · Banner season (D1) · FAQ
/c/[address]      Headline · Harga & chart · Badge caller (B1) · Thesis (B4) · Tangga ladder (D3)
                  · Panel trade · Tape market ini (A2) · Balasan (B4) · Hedge Phoenix (D4)
/new              Form call · Thesis (B4) · Mode ladder (D3) · Langkah "Back your own call" (B1)
/u/[caller]       Kartu rekor + skor (B5) · Follow (B3) · Share record (B2) · Calls · LP/fee (pemilik)
/callers          Leaderboard + edge/contrarian (B5) + Follow inline (B3)
/season           Podium · Leaderboard Callers/Traders · Aturan · Arsip (D1)
/me               Portfolio [Open | Claimable | History] (A1) · Notifikasi (A3) · Copy vault (D2)
/stats            Tetap, plus metrik baru
```

### 4.2 Navigasi
- **Desktop header** (`SiteChrome` `LINKS`): `Live calls · Callers · Season · Stats`. Tombol `Make a call` tetap aksi utama (`accent`).
- **Menu wallet (`WalletChip`)**: baris paling atas **Portfolio** dengan badge jumlah claimable (`bg-ok text-paper`, angka mono). Di bawahnya saldo, Get test funds, dan Notifications (status Telegram).
- **HP**: menu yang sudah ada ditambah Season dan Portfolio. Kalau ada kemenangan yang belum diklaim, wallet chip menampilkan titik `ok` 8 px.
- **Kalau domain dipecah**: "How it works" dan FAQ pindah ke landing `crier.finance`; app (`app.crier.finance`) dibuka langsung di `#live`.

---

## 5. Spesifikasi per fitur

Format: **Tujuan · Titik masuk · Tata letak · Status · Copy · Interaksi · Metrik.**

### A1 · Portfolio `/me` + Claim all
**Tujuan:** satu tempat untuk melihat semua posisi; kemenangan tidak pernah terlupa.

**Titik masuk:** menu wallet, badge claimable di wallet chip, notifikasi "You won", toast setelah trade ("View in Portfolio").

**Tata letak (HP):**
```
┌──────────────────────────────┐
│ (me) Portfolio               │  kicker
│ Portfolio                    │  .display 56px
│ ┌──────────────────────────┐ │
│ │ Value now     142.30     │ │  kartu ink, angka num 44px
│ │ Claimable      60.00  ●  │ │  ok
│ │ P&L          +18.40      │ │  ok/rust (tahap 2)
│ │ [  Claim all 3  ]        │ │  tombol bg-ok text-paper
│ └──────────────────────────┘ │
│ Open · Claimable(3) · History│  Tabs
│ ──────────────────────────── │
│ SOL below $50          ↗     │  baris .row-fill
│ ↗ BACK 40 YES · 27¢ → 10.80  │  SideChip + num
│ 02:41:09 · by 7Jze…          │
└──────────────────────────────┘
```
Desktop: kartu ringkasan di kolom kiri (sticky, 420 px), daftar di kanan. Pola dua kolom sama dengan halaman call.

**Status:**
- Belum ada wallet: EmptyState "Your positions show up here after your first trade." + tombol `See live calls`.
- Wallet ada, tanpa posisi: EmptyState yang sama.
- Loading: 3 baris skeleton.
- Error RPC: notice `paper-deep` "Couldn't read your positions. Retrying…" (otomatis, tanpa tombol).
- Claim all berjalan: `TxSheet` + `ProgressList` ("Claiming 1 of 3 · SOL below $50"). Kalau satu gagal, lanjut ke yang lain; ringkasan akhir "2 claimed, 1 failed · Retry failed".
- Sukses: `confetti` + angka mUSDC naik dengan `.flash` di wallet chip.

**Copy:** "Claim all 3" (jumlah selalu di tombol); setelah resolve, baris Claimable berbunyi "Won · 40 mUSDC to claim"; untuk kalah, "Missed · 0" berwarna `muted` (tidak `rust`, agar tidak menghukum).

**Metrik:** % kemenangan yang diklaim dalam 24 jam; klik `See live calls` dari `/me`.

### A2 · Live trade tape
**Tujuan:** bukti sosial; market terlihat hidup.

**Tata letak:** strip setinggi 44 px di bawah hero (desktop gelap → tape `bg-char text-paper`; HP terang → `bg-paper-deep`). Item:
```
●  7Jze…  ↗ BACK  SOL below $50  20 mUSDC  12s   ✳   9x6m… ↘ FADE  BTC above $98,000  5 mUSDC  1m   ✳ …
```
`WalletTag` · `SideChip` · headline (sans 15 px semibold) · nominal `num` · umur `muted`. Pemisah `Asterisk` (sama dengan marquee yang ada).

**Interaksi:** klik item → halaman call. Hover/focus menghentikan marquee. `prefers-reduced-motion` → 5 item terakhir sebagai daftar statis. Item baru masuk dengan `.flash`.

**Di halaman call:** versi vertikal "Recent trades" (maksimal 8 baris) di bawah panel trade, hanya untuk market itu.

**Status:** kurang dari 3 trade dalam 24 jam → tape disembunyikan (tape sepi lebih buruk daripada tidak ada tape). Wallet tim tetap tampil dengan label `team`.

**Metrik:** CTR item tape → halaman call → trade.

### A3 · Notifikasi
**Tujuan:** membawa orang kembali saat ada alasan untuk trade atau claim.

**Titik masuk:** kartu di `/me` ("Get pinged when your calls end or you win"), toast setelah trade pertama ("Want a ping when this settles? Connect Telegram"), dan tombol Follow (B3) saat Telegram belum tertaut.

**Alur:**
```
[Connect Telegram] → (tanda tangan wallet, burner tanpa prompt)
→ buka t.me/<bot>?start=<kode>  → bot: "Linked to 7Jze…. You'll get: ending soon, results, new calls from people you follow."
→ kembali ke app: kartu berubah "Telegram connected · Manage" (toggle per jenis)
```
Toggle: `Ending soon (15 min)`, `Results`, `New calls from people I follow`. Bentuk toggle meniru hero switch dalam ukuran kecil (knob `accent` meluncur).

**Isi pesan bot** (singkat, satu link):
- `⏳ SOL below $50 ends in 15 min. You hold 40 YES (27¢). → crier…/c/…`
- `✅ You won 40 mUSDC on SOL below $50. Claim → crier…/me`
- `📣 7Jze… (12–4) just called BTC above $98,000 by Fri 16:00 ET. Back or Fade → crier…/c/…`

**Notifikasi in-app** (tanpa Telegram): saat halaman dibuka dan ada kemenangan baru, toast `ok` "You won 40 mUSDC · Claim".

### B1 · Skin in the game
**Tujuan:** caller membuktikan keyakinannya; follower punya sinyal tambahan.

**Di `/new`, setelah create sukses** (di dalam `TxSheet`, sebelum share):
```
Call is live ✓
Put your money where your call is?
[ ↗ Back my call · 10 mUSDC ]     (bg-accent)
Skip for now                        (link muted)
```
Pilihan nominal: chip 5 / 10 / 25 mUSDC. Tombol tetap satu klik; default 10.

**Badge** (`Badge`) di kartu call, baris live (HP: di baris meta), dan header halaman call:
- Memegang: `⚡ Caller holds 25 YES`
- Sudah menjual: `Caller sold their YES` (pill `paper-deep`, teks `muted`)
- Tidak pernah membeli: tidak ada badge (tidak ada label negatif)

**Tahap escrow (G2):** badge berubah menjadi `⚡ 25 mUSDC locked until settle`, dengan tautan ke akun escrow di explorer.

### B2 · Kartu rekor caller (OG)
**Ukuran:** 1200×630, latar `ink`, starburst `accent` besar di pojok (mengikuti OG kartu call yang sudah ada).
```
┌───────────────────────────────────────────────┐
│ ✳ crier                              devnet   │
│ 7Jze…3E                                        │  .display 72px paper
│ 12–4    75% hit    +18 pts edge                │  num 56px; hit = accent
│ ● ● ● ○ ● ● ● ● ○ ●                            │  ResultDots besar
│ 84.20 mUSDC earned from 1% of volume           │  mono 28px muted
│ Back or fade my next call → crier…/u/7Jze…     │
└───────────────────────────────────────────────┘
```
**Di profil (pemilik):** tombol pill `Share my record` → menu: Copy link, Post on X (teks siap pakai: "12–4 on Crier. 75% hit rate, every call settled by Pyth on Solana. Fade me if you dare → <link>"), Download image.

### B3 · Follow caller
**Tombol:** pill `Follow` (`bg-ink text-paper`) → `Following ✓` (`bg-paper-deep text-ink`); hover pada `Following` menampilkan `Unfollow`. Jumlah follower di sebelahnya (`num muted`).

**Titik:** header profil, baris `/callers` (ikon + teks di desktop, ikon saja di HP), nama caller di halaman call ("Called by 7Jze… · Follow").

**Homepage `#live`:** `Tabs` `All · Following (3)`. Following kosong → EmptyState "Follow callers to see their calls here." + `Browse callers`.

**Setelah follow pertama** (sekali): drop-in "Get a ping when they call? Connect Telegram" (ke A3).

### B4 · Thesis + balasan
**Thesis di `/new`:** field opsional di bawah target/expiry:
```
Why? (optional)
┌──────────────────────────────────────┐
│ ETF outflows + unlock on Thursday…   │
└──────────────────────────────────────┘
0/280 · Hashed on-chain with your call
```
**Thesis di halaman call:** kutipan besar di bawah headline, `.hero-serif` 24–32 px (satu-satunya pemakaian serif di halaman itu), atribusi "— caller · verified against the on-chain hash ✓" (ikon `CheckCircle` `ok`, tooltip menjelaskan hash).

**Balasan:** bagian "Takes" di bawah panel/ShareBar.
```
Takes (14)                      [ Back side | Fade side | All ]
↘ FADE  9x6m…  holds 40 NO      2h
  "Funding flipped negative, this bounces."
↗ BACK  7Jze… (caller)          1h
  "We'll see Friday."
┌ Composer ──────────────────────────────┐
│ Your take…                       0/280 │ [Post]
└────────────────────────────────────────┘
You're posting as ↗ BACK (you hold 25 YES).
```
Sisi pembalas ditentukan otomatis dari posisinya. Tanpa posisi, label `No position` (`muted`), dan Composer menyarankan "Back or Fade first to post with a side."

**Moderasi di UI:** menu `⋯` → Report. Balasan yang disembunyikan admin menampilkan "Hidden by moderators" (`muted`).

### B5 · Skor kalibrasi & kontrarian
**`/callers`** (tabel yang ada) mendapat kolom: `Edge` (`+18 pts`), `Contrarian` (`4`), dan `ResultDots` (desktop). Kolom bisa diurutkan; kolom aktif digarisbawahi `accent`. Caller dengan kurang dari 3 call settled: skor `–` + tooltip "Needs 3 settled calls".

**Penjelasan:** ikon `?` di header kolom → popover 2 kalimat:
- Edge: "How much more often this caller is right than the market expected when the call opened."
- Contrarian: "Calls that hit even though the market gave them under 50%."

### D1 · Season / liga mingguan
**Banner homepage** (di atas `#live`, `bg-ink`, 72 px): `SEASON 3 · ends in 2d 04:11 · #1 7Jze… +42 pts → See standings`.

**`/season`:**
```
(season) Week 3
Season 3                                  .display
Ends in 2d 04:11:09                       Countdown
┌──── 2 ────┐ ┌──── 1 ────┐ ┌──── 3 ────┐  podium: kartu ink, #1 lebih tinggi,
│ 9x6m…     │ │ 7Jze… ✳   │ │ 4qXy…     │  Star accent di belakang #1
│ +31 pts   │ │ +42 pts   │ │ +12 pts   │
└───────────┘ └───────────┘ └───────────┘
[ Callers | Traders ]                      Tabs
#  Caller   Settled  Edge   Hit   Prize
04 …        5        +9     60%   50 mUSDC (test)
…
Your rank: 17 · 2 more settled calls to qualify   (baris sticky untuk wallet ini)
Rules ▸   Past seasons ▸
```
**Akhir season:** juara melihat confetti sekali saat membuka app, ditambah toast "You finished #1 in Season 3. 500 mUSDC (test) sent."

### D2 · Copy-back
**Titik masuk:** profil caller, di sebelah Follow: pill `Copy` (setelah Follow).

**Sheet pengaturan** (`TxSheet` style):
```
Copy 7Jze…'s calls
Side        [ ↗ Back every call | ↘ Fade every call ]
Per call    [ 5 ] [ 10 ] [ 25 ] mUSDC
Max open    [ 3 ]
Deposit     50 mUSDC  (covers 5 calls)
⚠ Your mUSDC moves into a Crier vault. Withdraw any time.
[ Start copying · 50 mUSDC ]
```
**Di `/me`:** kartu vault per caller: saldo, posisi terbuka, P&L, tombol `Pause`, `Withdraw`. Setiap eksekusi otomatis muncul di tape dengan label `copy`.

**Status penting:** saldo vault habis → kartu `paper-deep` "Paused · top up to keep copying". Fade-copy pada caller sendiri tidak diizinkan (tombol disabled + alasan).

### D3 · Ladder call
**Di `/new`:** toggle mode `Single · Ladder`. Mode ladder:
```
SOL · below · by Fri 16:00 ET
Targets   [$45] [$50] [$55]  [+ add]   (maks 4)
Each starts at its own fair price:  22¢ · 48¢ · 71¢
Liquidity 100 mUSDC each · 3 calls count toward your 5/hour
[ Make 3 calls ]
```
`ProgressList` di `TxSheet`: satu baris per anak ladder; kalau ada yang gagal, anak lain tetap live dan muncul "Retry $55".

**Di halaman call anak ladder:** strip "Part of a ladder" dengan tangga horizontal: setiap anak berupa pill target + odds, anak aktif `bg-ink text-paper`, klik untuk pindah. Di daftar live, ladder dikelompokkan dalam satu baris yang bisa dibuka (`details`) supaya feed tidak penuh.

### D4 · Hedge di Phoenix
**Di halaman call**, di dalam `ShareBar` (tempat tombol Follow di Phoenix yang sudah ada):
```
Hedge on Phoenix (mainnet · real money)
You hold 40 YES on SOL below $50.
Opposite perp: Long SOL ≈ 0.8 SOL ($118) at 2x
[ Open SOL on Phoenix ↗ ]
```
Peringatan mainnet memakai pola `phoenix-warning` yang ada (`border-fade bg-fade/20`). Ukuran hedge selalu ditulis "≈" dan diberi penjelasan bahwa ini estimasi.

---

## 6. Perjalanan pengguna (end-to-end)

### 6.1 Follower baru (dari link di X)
```
Link call di X → halaman call (OG) → thesis + badge caller + tape → Back 10 mUSDC (burner, < 60 s)
→ toast "Want a ping when this settles?" → Connect Telegram
→ [bot] "ends in 15 min" → kembali → [bot] "You won" → /me → Claim all → confetti
→ "More from 7Jze…" → Follow → tab Following
```
### 6.2 Caller
```
/new → target + expiry + thesis → Make call (relayer) → "Back my call · 10" → Share
→ follower membalas di Takes → caller membalas
→ call settle → rekor naik → "Share my record" (kartu B2) → follower baru
→ Season standings → membuat call kedua
```
Setiap langkah yang **menghasilkan transaksi on-chain** ditandai di desain dengan ikon `Bolt` kecil di spesifikasi frame, supaya jelas langkah mana yang menambah traksi.

---

## 7. Copy & nada

| Aturan | Contoh benar | Hindari |
|---|---|---|
| Kata kerja produk: **Back**, **Fade**, **Call**, **Settle**, **Claim** | "Back this call" | "Buy YES token" di tombol utama (boleh di detail) |
| Angka selalu dengan satuan | "40 mUSDC", "27¢", "75% hit" | "40", "0.27" |
| Kalah tidak dihukum | "Missed · 0" | "You lost!" berwarna merah besar |
| Jelas soal on-chain vs off-chain | "Verified against the on-chain hash" / "Takes are stored by Crier, not on-chain" | Ikon chain di data off-chain |
| Devnet | "mUSDC (test)", banner devnet | "Win real money" |
| Mainnet (Phoenix) | "mainnet · real money" di setiap titik keluar | Link ke Phoenix tanpa label |

---

## 8. Aksesibilitas & performa

- Kontras: teks `muted` hanya di atas `paper` (rasio ≥ 4.5:1 untuk 13 px **[perlu cek]** dengan alat kontras); teks di atas `accent` selalu `ink`, bukan putih.
- Back/Fade tidak hanya dibedakan warna: selalu ada panah `↗`/`↘` dan kata BACK/FADE.
- Tape dan countdown memakai `aria-live="off"`. Toast menang memakai `role="status"`.
- Target sentuh ≥ 44 px di HP (chip nominal, toggle, tombol follow).
- Semua daftar baru dirender bertahap; maksimal 20 item per muat, dengan tombol "Load more" (tanpa infinite scroll di halaman yang punya footer).
- Gambar OG dirender di server (pola yang sudah ada). Identicon dibuat dari SVG `Star`, tanpa gambar eksternal.

---

## 9. Daftar frame yang perlu didesain

| # | Frame | HP | Desktop | Fitur |
|---|---|---|---|---|
| 1 | Komponen baru (SideChip, WalletTag, ScorePill, ResultDots, Tabs, EmptyState, ProgressList, Countdown, Composer, Badge) + semua status | ✓ | ✓ | §3 |
| 2 | Homepage: tape, tab All/Following, banner season | ✓ | ✓ | A2, B3, D1 |
| 3 | Halaman call: badge caller, thesis, Takes, recent trades, ladder strip, hedge | ✓ | ✓ | B1, B4, A2, D3, D4 |
| 4 | `/new`: thesis, mode ladder, langkah "Back my call" di TxSheet | ✓ | ✓ | B4, D3, B1 |
| 5 | `/me`: ringkasan, tab, Claim all (berjalan, sebagian gagal, sukses), kartu Telegram, vault copy | ✓ | ✓ | A1, A3, D2 |
| 6 | Profil caller: skor, Follow, Copy, Share my record | ✓ | ✓ | B5, B3, D2, B2 |
| 7 | `/callers` dengan kolom baru | ✓ | ✓ | B5, B3 |
| 8 | `/season`: podium, tab, baris "Your rank", arsip | ✓ | ✓ | D1 |
| 9 | Kartu OG rekor caller 1200×630 | — | ✓ | B2 |
| 10 | Pesan bot Telegram (3 jenis) | ✓ | — | A3 |
| 11 | Menu wallet dengan Portfolio + badge claimable | ✓ | ✓ | A1 |
| 12 | Sheet Copy-back | ✓ | ✓ | D2 |

Urutan desain mengikuti gelombang di rencana teknis:
- **G0:** frame 1, 9, 11, dan bagian G0 dari frame 2 (tape), 5 (ringkasan + Claim all, tanpa P&L), 6 (skor + Share my record), 7 (kolom skor).
- **G1:** frame 3, 4, 8, 10, dan bagian G1 dari frame 2 (Following, banner season), 5 (P&L, Telegram), 6 (Follow), 7 (Follow inline).
- **G2:** frame 12, bagian vault di frame 5, Copy di frame 6, badge escrow (B1 tahap 2), dan hedge dengan order langsung (D4).
