# Crier: Dokumen Desain Produk

> **Setiap call dapat receipt, dan market-nya sendiri.**
> Crier mengubah call harga dari caller kripto ("SOL < $60 Jumat 16:00 ET") menjadi prediction market pm-AMM yang diresolve otomatis oleh Pyth. Follower bisa **Back** atau **Fade**. Caller mendapat bagian creator fee (1% dari volume, 0,8% bersih setelah bagian treasury), dan rekornya tercatat on-chain tanpa bisa dihapus.

| | |
|---|---|
| Versi | 0.2 (diperbarui dengan hasil verifikasi 5 Des 2026) |
| Tanggal | 5 Des 2026 |
| Hackathon | Solana "Perps and Prediction Markets": main track + bounty pm-AMM (PREDICTSpark) |
| Deadline | Selasa 8 Des 2026 16:00 ET = **Rabu 9 Des 2026 04:00 WIB** |
| Builder | Solo |
| Status | Menunggu review. Belum ada kode. |

**Isi**
1. Ringkasan & konteks
2. PRD (Product Requirements Document)
3. SRS (Software Requirements Specification)
4. Design plan (arsitektur & desain teknis)
5. Teknologi yang digunakan
6. User flow
7. MVP & fitur tambahan
8. Test plan
9. Test case
10. UAT (User Acceptance Testing)
11. Keputusan terbuka & status pengecekan
12. Hasil verifikasi teknis

---

## 1. Ringkasan & konteks

### 1.1 Masalah dalam satu paragraf
Setiap hari ribuan call harga diposting di X dan grup sinyal Telegram. Banyak yang dijual lewat langganan VIP. Tidak satu pun bisa dicek: screenshot bisa dipalsukan, call yang salah dihapus, dan rekor diklaim tanpa bukti. Situs seperti signaltrack.io membuktikan orang mau verifikasi, tapi mereka hanya mengikis data setelah kejadian. Di sisi lain, caller yang jujur tidak punya cara transparan untuk memonetisasi keyakinannya, dan follower tidak punya cara untuk "bertaruh" pada caller selain ikut trading.

### 1.2 Solusi dalam satu paragraf
Caller membuat call di Crier. Satu transaksi membuat market pm-AMM, mencatat harga Pyth saat call dibuat, dan mengunci target serta waktu kedaluwarsa di program Crier. Follower membeli YES (**Back**) atau NO (**Fade**) dari link di Telegram atau X (preview kartu OG), lalu tanda tangan di wallet (burner, Solflare, atau Phantom). Setelah kedaluwarsa, siapa pun bisa meresolve market memakai akun price feed sponsor Pyth (on-chain, verifikasi Full) yang diperbarui pada atau sesaat setelah kedaluwarsa, tanpa izin siapa pun. Program Crier menjadi `market.authority`, jadi creator fee (1% dari volume) masuk ke akun milik caller, dan menang/kalahnya caller tercatat di akun profil on-chain.

### 1.3 Kenapa sekarang
- Kalshi memutus akses API DFlow (3 Jul 2026), dan prediction market di Solflare mati sejak itu. Likuiditas yang hidup di program Solana tidak bisa dimatikan oleh API pihak hulu.
- Pasar sedang crash (SOL ~$54 per 5 Des 2026 menurut feed Pyth; ~$66 seminggu sebelumnya). Call harga sedang ramai.
- pm-AMM (Predict) sudah live di devnet dan mainnet, dan resolusi bawaannya manual. **Catatan jujur (dicek 5 Des 2026):** resolver Pyth untuk market harga sudah banyak dibuat peserta lain; dari 8.274 market pm-AMM di devnet, ±2.700 bernama market harga dan 407 authority berupa PDA program lain. Jadi resolver bukan pembeda Crier. Pembedanya lapisan sosial: **satu call milik satu caller**, fee ke caller, dan rekor caller on-chain. Dari sampel nama market, tidak ada yang berbasis caller (lihat §12).

### 1.4 Cara kerja pm-AMM yang relevan
- Program `GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y`, SDK `@pm-amm/sdk`.
- `initialize_market(market_id, end_ts, name, initial_price_bps)`: signer `authority` menjadi `market.authority`.
- `resolve_market(winning_side)`: hanya `market.authority`, setelah `end_ts`.
- Fee 2% di leg USDC: 50% ke DAO, 50% ke `market.authority`.
- PDA: Market `["market", market_id_le_u64]`, LpPosition `["lp", market, owner]`, mint YES/NO `["yes_mint"/"no_mint", market]`, vault `["vault", market]`.
- Burner wallet kit: pengunjung otomatis mendapat 1.000 mUSDC + 0,02 SOL. Faucet API `POST https://pm-amm-devnet.vercel.app/api/faucet` memberi 1.000 mUSDC (+0,2 SOL selama hackathon), 1×/jam/wallet.
- `swap` menerima `creator_usdc` opsional: token account apa pun yang `owner == market.authority` (boleh dimiliki PDA). Jika kosong, hanya authority sendiri yang boleh swap.
- `initialize_market`: `authority` adalah `Signer` **dan** `payer` untuk 4 akun + 2 metadata Metaplex (±0,05 SOL), durasi minimal 300 detik, nama 1–64 byte, `initial_price_bps` 0 atau 100–9900.

### 1.5 Kenapa pm-AMM, bukan alternatif lain
| Alternatif | Masalah untuk Crier |
|---|---|
| Order book (CLOB) | Ribuan market kecil per hari; tanpa market maker, order book kosong |
| LMSR | Butuh subsidi parameter `b` per market; caller kecil tidak sanggup |
| Constant-product AMM | Harga rusak di dekat 0/1, LP rugi tidak terukur |
| Parimutuel | Harga baru diketahui di akhir, tidak ada odds live, tidak bisa keluar lebih awal |
| **pm-AMM** | Dirancang untuk binary harga pada waktu T (dinamika Gaussian score). Likuiditas ada sejak t=0, LVR seragam sepanjang waktu, likuiditas meluruh mengikuti √(T−t) sesuai datangnya informasi |

---

## 2. PRD (Product Requirements Document)

### 2.1 Ringkasan
Crier adalah lapisan akuntabilitas dan monetisasi untuk caller kripto: setiap call menjadi market pm-AMM yang diresolve Pyth secara permissionless, dengan creator fee untuk caller dan rekor on-chain.

### 2.2 Kontak
| Peran | Orang |
|---|---|
| Product owner, engineer, desain | Builder (solo) |
| Design partner caller | 3–5 caller kecil (1k–50k follower) yang direkrut sebelum soft launch |
| Komunitas uji | Grup Telegram komunitas Solana, Discord hackathon, Telegram PREDICTSpark |

### 2.3 Latar belakang
- Pasar sinyal berbayar besar tapi tidak bisa diverifikasi. Bahwa ada tracker pihak ketiga (signaltrack.io) membuktikan permintaan verifikasi.
- Tidak ditemukan produk yang menjadikan **satu call = satu market yang bisa diperdagangkan**.
- Kriteria juri main track: "could this be a real product that people will actually use?" Bounty pm-AMM: traksi on-chain bobotnya paling berat.

### 2.4 Tujuan & metrik (target hackathon, asumsi bukan janji)
| Tujuan | Metrik | Target sampai deadline |
|---|---|---|
| Ada caller sungguhan | Caller unik yang membuat ≥1 call | ≥ 5 |
| Follower benar-benar trading | Wallet unik yang trading | ≥ 100 |
| Aktivitas on-chain | Jumlah trade di market Crier | ≥ 1.000 |
| Volume | Volume mUSDC | ≥ 50.000 |
| Resolusi andal | Call yang diresolve ≤ 5 menit setelah `end_ts` | ≥ 95% |
| Onboarding cepat | Median waktu dari klik link sampai trade pertama | < 60 detik |

Metrik traksi melaporkan wallet burner dan wallet yang di-connect secara **terpisah**, dengan metodologi tertulis, agar tidak terlihat seperti sybil.

### 2.5 Segmen pasar (persona)
| Persona | Siapa | Perilaku hari ini | Masalah |
|---|---|---|---|
| **Caller** | Micro-KOL, admin channel sinyal, trader yang posting call di X/Telegram | Posting entry/target, jual VIP Rp100k–1jt/bulan atau via referral | Tidak bisa membuktikan rekor; satu-satunya monetisasi adalah langganan |
| **Follower** | Retail yang membaca call setiap hari | Ikut trading berdasarkan call, kadang tertipu | Tidak tahu caller mana yang bagus; tidak bisa bertaruh pada call itu sendiri |
| **Skeptis** | Trader yang tidak percaya pada caller tertentu | Berdebat di reply | Tidak ada cara mempertaruhkan uang untuk melawan call |
| **Resolver** | Siapa saja (keeper Crier, follower yang menang) | Tidak ada | Butuh resolusi yang tidak bergantung pada pihak tepercaya |

### 2.6 Value proposition (format JTBD)
| | Caller | Follower / Skeptis |
|---|---|---|
| **Job** | "Saya ingin dibayar karena call saya bagus, dan membuktikannya" | "Saya ingin bertaruh pada (atau melawan) call ini tanpa harus trading asetnya" |
| **Gain** | 1% dari volume setiap call; rekor tanpa bisa dihapus jadi alat jualan | Taruhan kecil ($1–$20), odds live, risiko maksimal = jumlah yang dibeli |
| **Pain yang hilang** | Tuduhan screenshot palsu | Leverage, likuidasi, dan menebak caller mana yang jujur |
| **Pengganti saat ini** | Langganan VIP, screenshot | Ikut trading spot/perp, debat di reply |
| **Kenapa Crier lebih baik** | Market tercipta otomatis dari call; fee mengalir tanpa perantara | Satu tap dari Telegram/X; resolusi tidak bisa dimanipulasi |

### 2.7 Solusi: user story utama
| ID | Sebagai… | Saya ingin… | Supaya… |
|---|---|---|---|
| US-01 | Caller | membuat call dalam < 30 detik dari form sederhana | saya bisa langsung membagikannya |
| US-02 | Caller | membagikan link (dengan kartu preview) yang bisa langsung diperdagangkan | follower tidak perlu berpindah aplikasi |
| US-03 | Caller | melihat dan menarik creator fee | saya dibayar dari call saya |
| US-04 | Caller | punya halaman profil dengan rekor menang/kalah dari chain | rekor saya bisa dicek siapa saja |
| US-05 | Follower | membeli Back/Fade $1/$5/$20 dalam 2 tap tanpa install wallet | saya bisa mencoba tanpa repot |
| US-06 | Follower | melihat harga Pyth live vs target dan odds | saya tahu posisi call saat ini |
| US-07 | Follower | menjual posisi sebelum kedaluwarsa | saya bisa keluar lebih awal |
| US-08 | Follower | claim kemenangan setelah resolusi | saya menerima payout |
| US-09 | Siapa saja | menekan Resolve setelah kedaluwarsa | market tidak bergantung pada Crier |
| US-10 | Follower | membuka arah call yang sama sebagai perp di Phoenix | saya bisa mengikuti call dengan eksposur nyata |
| US-11 | Pengunjung | melihat leaderboard caller | saya bisa memilih caller yang terbukti bagus |

### 2.8 Non-goals (sengaja tidak dikerjakan)
- Call non-harga (event, olahraga, politik).
- Market "menyentuh harga X kapan saja" (touch). Hanya harga pada waktu T.
- Uang sungguhan / mainnet untuk publik selama hackathon.
- Copy-trading otomatis.
- Aset tanpa feed Pyth yang andal.

### 2.9 Rilis
| Rilis | Isi | Waktu |
|---|---|---|
| **MVP** | Lihat §7.1 | Sampai 9 Des 04:00 WIB |
| V1 | Tautan handle X, bot Telegram, sweep burner ke Solflare, saham/emas, order Phoenix lewat Rise SDK | 2–4 minggu setelah hackathon |
| V2 | Mainnet dengan geofencing, kurasi aset lebih luas, vault likuiditas caller, oracle kedua + masa sanggah | Setelah nasihat hukum |

### 2.10 Risiko produk
| Risiko | Dampak | Mitigasi |
|---|---|---|
| Caller enggan dinilai publik | Tidak ada pasokan call | Rekrut design partner lebih awal; tonjolkan fee 1%; market "house" sebagai cadangan pasokan |
| Caller trading melawan call-nya sendiri | Kepercayaan rusak | Posisi wallet caller di market-nya ditampilkan publik (dibaca dari chain) |
| Manipulasi harga aset tipis | Resolusi bisa dimainkan | Allowlist feed: hanya aset mayor |
| Regulasi (binary pada harga ≈ binary option) | Ilegal di beberapa yurisdiksi, termasuk Indonesia | Devnet saja untuk hackathon; disclaimer; mainnet butuh geofencing + nasihat hukum |
| Sybil dari burner | Angka traksi diragukan | Laporkan burner vs wallet ter-connect terpisah, dengan metodologi |

---

## 3. SRS (Software Requirements Specification)

### 3.1 Tujuan & lingkup
Dokumen ini menetapkan kebutuhan fungsional dan non-fungsional sistem Crier untuk rilis MVP di Solana **devnet**. Sistem terdiri dari program on-chain `crier`, aplikasi web, relayer, keeper, dan indexer.

### 3.2 Definisi
| Istilah | Arti |
|---|---|
| Call | Klaim caller: aset, arah (Above/Below), target harga, waktu kedaluwarsa `end_ts` |
| Back / Fade | Membeli token YES (call benar) / NO (call salah) |
| `end_ts` | Unix timestamp kedaluwarsa call = `end_ts` market pm-AMM |
| Window publikasi | Rentang `[end_ts, end_ts + max_publish_delay]` untuk `publish_time` akun price feed sponsor Pyth yang sah |
| Caller authority | PDA `["authority", caller]` dari program Crier yang menjadi `market.authority`. **Wajib tanpa data dan dimiliki System Program** (hanya berisi lamport), karena pm-AMM memakainya sebagai `payer` rent |
| House call | Call yang dibuat oleh wallet Crier, ditandai jelas sebagai "House" |
| Burner | Wallet sementara di browser dari kit pm-AMM |

### 3.3 Aturan resolusi (normatif)
- Harga resolusi `p` = `price` dari `PriceUpdateV2` dengan `feed_id` call, verifikasi **Full**, dan `publish_time` di dalam window publikasi.
- Target dan `p` dinormalisasi ke eksponen yang sama sebelum dibandingkan.
- **YES menang** jika `(Above dan p > target)` atau `(Below dan p < target)`. Jika `p == target`, **NO menang**.
- Jika tidak ada update sah sampai `end_ts + void_after` (default 24 jam), siapa pun bisa memanggil `mark_stale`. Setelah itu admin wajib meresolve lewat `admin_resolve_stale` memakai harga Pyth publik terdekat; call ditandai `admin_resolved = true` dan label "admin-resolved" tampil di UI dan profil (lihat D6 di §11).

### 3.4 Kebutuhan fungsional

**Program on-chain (`crier`)**
| ID | Kebutuhan | Prioritas |
|---|---|---|
| FR-01 | `create_call` membuat market pm-AMM via CPI dengan Caller authority sebagai signer, dan menyimpan akun `Call` | P0 |
| FR-02 | `create_call` membaca akun price feed sponsor Pyth milik feed itu (alamat harus sama dengan `FeedEntry.price_account`, owner Pyth Receiver, verifikasi Full) dengan `publish_time` ≥ now − `max_create_age` (default 180 detik), lalu menyimpan harga saat call dibuat | P0 |
| FR-03 | `create_call` menolak feed di luar allowlist `Config` | P0 |
| FR-04 | `create_call` menolak `end_ts` < now + 15 menit atau > now + 30 hari | P0 |
| FR-05 | `create_call` menolak target di luar ±50% dari harga saat ini | P0 |
| FR-06 | `create_call` menolak jika caller sudah punya ≥ `max_open_calls` (default 10) call terbuka | P1 |
| FR-07 | `create_call` menghitung `initial_price_bps` dari harga, target, waktu, dan volatilitas di `Config` (lihat §4.4) | P1 |
| FR-08 | `resolve_call` bisa dipanggil siapa saja setelah `end_ts`, memverifikasi akun price feed sponsor sesuai §3.3, lalu CPI `resolve_market` | P0 |
| FR-09 | `resolve_call` menolak call yang sudah diresolve | P0 |
| FR-10 | `resolve_call` memperbarui `CallerProfile`: total, menang, kalah, call terbuka | P0 |
| FR-11 | `withdraw_fees` memindahkan creator fee dari ATA Caller authority ke caller, dikurangi bagian treasury `fee_split_bps` | P0 |
| FR-12 | Hanya caller pemilik yang bisa `withdraw_fees` | P0 |
| FR-13 | `init_config` / `update_config` hanya oleh admin (allowlist feed beserta `price_account`, `max_publish_delay` per feed, `max_create_age`, `fee_split_bps`, volatilitas per feed) | P0 |
| FR-17 | `create_call` mengisi lamport Caller authority dari fee payer (CPI `system_program::transfer`) sebesar rent yang dibutuhkan `initialize_market` (dihitung dengan `Rent::get()`), sehingga saldo PDA tidak pernah di bawah rent-exempt minimum akun 0 byte | P0 |
| FR-14 | Program memancarkan event `CallCreated`, `CallResolved`, `FeesWithdrawn` | P1 |
| FR-15 | `thesis_hash` (SHA-256 dari teks alasan caller) disimpan di `Call` | P2 |
| FR-16 | `mark_stale` (siapa saja) setelah `end_ts + void_after`; `admin_resolve_stale(winning_side)` hanya admin, hanya untuk call Stale, menandai `admin_resolved = true` | P1 |

**Aplikasi web**
| ID | Kebutuhan | Prioritas |
|---|---|---|
| FR-20 | Pengunjung baru otomatis mendapat burner berisi mUSDC + SOL (kit pm-AMM) | P0 |
| FR-21 | Connect wallet lewat Wallet Standard (Solflare, Phantom, Backpack) | P0 |
| FR-22 | Feed call: aktif, segera berakhir, sudah diresolve; filter per aset | P0 |
| FR-23 | Halaman call: target vs grafik harga Pyth live, odds YES/NO, waktu tersisa, harga saat call dibuat, posisi caller | P0 |
| FR-24 | Back/Fade dengan preset $1/$5/$20 dan nominal bebas; kuotasi + slippage sebelum tanda tangan | P0 |
| FR-25 | Jual posisi sebelum kedaluwarsa | P0 |
| FR-26 | Form buat call: aset, arah, target, kedaluwarsa, likuiditas awal (min 50 mUSDC), alasan opsional | P0 |
| FR-27 | Tombol Resolve muncul setelah `end_ts` untuk siapa saja | P0 |
| FR-28 | Claim payout setelah resolusi; caller bisa menarik sisa likuiditas LP | P0 |
| FR-29 | Profil caller: rekor dari `CallerProfile`, daftar call, fee terkumpul, tombol tarik fee | P0 |
| FR-30 | Leaderboard caller (win rate dengan minimal 3 call, volume, fee) | P1 |
| FR-31 | Halaman traksi publik: wallet unik (burner vs connected), trade, volume, fee | P0 |
| FR-32 | Share card (gambar OG) per call, tampil sebagai preview di Telegram/X/Discord | P0 |
| FR-33 | Tombol "Buka di Solflare" (deeplink browse) untuk pengunjung mobile | P0 |
| FR-34 | Tombol "Follow di Phoenix": membuka market yang sama di Phoenix (mainnet) dengan label jelas "uang sungguhan" | P1 |
| FR-35 | Menampilkan mark price Phoenix di samping harga Pyth (jika aset tersedia di Phoenix) | P2 |

**Solana Actions / Blinks**
| ID | Kebutuhan | Prioritas |
|---|---|---|
| FR-40 | `GET /api/actions/call/[id]` mengembalikan metadata Action (judul, ikon, deskripsi, tombol Back/Fade) | P2 |
| FR-41 | `POST /api/actions/call/[id]?side=&amount=` mengembalikan transaksi swap yang siap ditandatangani untuk `account` | P2 |
| FR-42 | `/actions.json` memetakan URL halaman call ke endpoint Action | P2 |

> Blinks diturunkan ke P2: per 5 Des 2026 dial.to mengembalikan 503 `DEPLOYMENT_PAUSED`, jadi Blink tidak bisa didemokan ke juri. Distribusi MVP memakai link biasa + share card OG + deeplink Solflare.

**Relayer, keeper, indexer**
| ID | Kebutuhan | Prioritas |
|---|---|---|
| FR-50 | Relayer menjadi fee payer dan pembayar rent untuk `create_call`, hanya untuk transaksi yang lolos allowlist instruksi | P0 |
| FR-51 | Relayer mensimulasikan transaksi sebelum co-sign dan mengirim | P0 |
| FR-52 | Relayer membatasi laju per wallet dan per IP | P0 |
| FR-53 | Keeper memantau akun price feed sponsor (WebSocket + polling 2 detik) dan mengirim `resolve_call` (1 transaksi) begitu `publish_time` ≥ `end_ts`; target ≤ 5 menit setelah `end_ts` | P0 |
| FR-54 | Keeper idempoten, mencoba ulang dengan backoff jika RPC gagal, dan memberi alert jika window publikasi terlewat (call menuju jalur Stale) | P0 |
| FR-55 | Keeper membuat house call terjadwal untuk SOL/BTC (opsional, dinyalakan lewat flag) | P1 |
| FR-56 | Indexer menerima webhook Helius, memvalidasi header otorisasi, menyimpan trade/call/resolusi tanpa duplikat | P0 |
| FR-57 | Skrip backfill membangun ulang database dari chain | P1 |

### 3.5 Kebutuhan non-fungsional
| ID | Kategori | Kebutuhan |
|---|---|---|
| NFR-01 | Performa | Halaman call siap dipakai < 2,5 detik di 4G (mobile, 375 px) |
| NFR-02 | Performa | Konfirmasi transaksi trade p50 < 2 detik di devnet |
| NFR-03 | Keandalan | ≥ 95% call diresolve ≤ 5 menit setelah `end_ts`; tombol Resolve manual selalu tersedia |
| NFR-04 | Keamanan | Relayer tidak pernah menandatangani instruksi di luar allowlist; kunci relayer hanya di server |
| NFR-05 | Keamanan | Program memvalidasi semua akun (owner, seeds, signer); tidak ada `unchecked` tanpa alasan tertulis |
| NFR-06 | Keamanan | Semua harga/payee dihitung ulang di server atau on-chain; input client tidak dipercaya |
| NFR-07 | Transparansi | Semua angka traksi bisa direproduksi dari chain; metodologi tertulis di README |
| NFR-08 | Usability | Trade pertama ≤ 2 tap setelah halaman call terbuka (burner) |
| NFR-09 | Kompatibilitas | Berjalan di Chrome/Safari mobile, in-app browser Solflare dan Phantom |
| NFR-10 | Kepatuhan | Devnet saja; banner "devnet, token test"; disclaimer bukan nasihat keuangan |
| NFR-11 | Observabilitas | Log terstruktur relayer/keeper; alert jika ada call lewat > 10 menit belum diresolve |
| NFR-12 | Open source | Repo publik, lisensi MIT, komponen pihak ketiga disebut |

### 3.6 Antarmuka eksternal
| Sistem | Dipakai untuk | Antarmuka |
|---|---|---|
| pm-AMM | Market, swap, LP, resolve, claim | CPI (on-chain), `@pm-amm/sdk` (client) |
| Pyth | Harga saat dibuat dan saat resolusi | Akun price feed sponsor (push) milik Pyth Receiver `rec5EKMGg6MxZYaMdyBfgwp4d5rB9T1VQH5pJv5LtFJ`, diturunkan dari program push `pythWSnswVUd12oZpeFP8e9CVaEqJg25g1Vtc2biRsT` (shard 0). **Tanpa Hermes**: sejak 26 Agu 2026 Hermes wajib API key |
| Helius | RPC, webhook transaksi | HTTPS/WebSocket |
| OrbitFlare | RPC cadangan, WebSocket | HTTPS/WebSocket |
| Solflare | Wallet, deeplink browse | Wallet Standard, `https://solflare.com/ul/v1/browse/<url>?ref=<ref>` |
| Phoenix | Mark price, tombol Follow | API publik Phoenix (`perp-api.phoenix.trade`), link ke halaman market |
| Telegram / X / Discord | Distribusi link | Preview kartu OG dari meta tag halaman call |

### 3.7 Batasan & asumsi
- pm-AMM menerima PDA sebagai `authority` lewat CPI: **terbukti** (407 authority PDA di devnet, 1 di mainnet, termasuk `resolve_market` via CPI yang sukses; lihat §12). Syaratnya PDA tanpa data dan dimiliki System Program.
- Akun price feed sponsor Pyth untuk SOL dan BTC aktif di devnet dengan verifikasi Full dan update rutin (dicek 5 Des 2026; lihat §12.3). ETH/JUP terlalu jarang update; JTO/BONK/WIF basi. MVP hanya SOL dan BTC.
- Traksi devnet dihitung: hackathon kit resmi pm-AMM (`HACKATHON.md`) menargetkan devnet dan meminta "a deployed URL on devnet"; aturan bounty menilai "real, on-chain results ... on the pm-AMM".
- Solflare dalam "bunker mode" sejak 1 Nov 2026: hanya pakai fitur publik yang sudah ada.

---

## 4. Design plan (arsitektur & desain teknis)

### 4.1 Arsitektur
```mermaid
flowchart TB
    subgraph Client
      web["Web app (Next.js)\nfeed · call · buat call · profil · traksi"]
      share["Link + kartu OG\ndi X / Telegram"]
      wallet["Wallet\nburner · Solflare · Phantom"]
    end
    subgraph Server["Server (Vercel + worker)"]
      og["OG image API"]
      relayer["Relayer\nfee payer + rent"]
      keeper["Keeper\nresolve + house call"]
      indexer["Indexer\nwebhook Helius"]
      db[("Supabase Postgres")]
    end
    subgraph Solana["Solana devnet"]
      crier["Program crier\n(baru)"]
      pmamm["Program pm-AMM\n(sudah ada)"]
      pyth["Akun price feed sponsor Pyth\n(PriceUpdateV2, push)"]
    end
    helius["Helius RPC + webhook"]
    phoenix["Phoenix (mainnet)\nmark price · Follow"]

    share --> web
    share --> og
    web --> relayer
    web --> wallet
    wallet --> crier
    wallet --> pmamm
    relayer --> crier
    crier -- CPI initialize/resolve --> pmamm
    crier -- baca --> pyth
    keeper -- pantau --> pyth
    keeper --> crier
    helius --> indexer --> db
    web --> db
    web --> phoenix
```

Prinsipnya seperti Draw: **nilai dan kepemilikan ada on-chain; server hanya koordinasi.** Saldo, posisi, hasil, dan rekor caller hidup di chain. Database hanya cache untuk feed dan statistik, dan bisa dibangun ulang dari chain.

### 4.2 Akun program `crier`
| Akun | Seeds | Field utama |
|---|---|---|
| `Config` | `["config"]` | `admin`, `treasury`, `fee_split_bps` (default 2000 = 20% dari creator fee), `max_create_age` (default 180 s), `void_after` (default 86400 s), `max_open_calls` (10), `feeds: Vec<FeedEntry{feed_id, symbol, price_account, sigma_bps, max_publish_delay}>` (maks 16). Default MVP: SOL/USD `7UVimffxr9ow1uXYxsr4LHAcV58mLzhmwaeKvJ1pjLiE` (delay 75 s), BTC/USD `4cSM2e6rvbGQUFiJbqytoVMi5GgghSMr8LwVrT9VPSPo` (delay 150 s) |
| Caller authority (bukan akun Anchor) | `["authority", caller]` | **Tidak punya data, dimiliki System Program**, hanya berisi lamport. Menjadi `market.authority` (dan `payer` rent di dalam `initialize_market`) untuk semua market caller ini, serta pemilik ATA mUSDC tempat creator fee masuk (ATA off-curve) |
| `CallerProfile` | `["profile", caller]` | `caller`, `calls_total`, `calls_won`, `calls_lost`, `open_calls`, `fees_withdrawn`, `created_ts` |
| `Call` | `["call", pm_market]` | `caller`, `pm_market`, `market_id`, `feed_id`, `direction`, `target_price` (i64), `target_expo` (i32), `created_price`, `created_expo`, `created_ts`, `end_ts`, `status` (Open/Resolved/Stale), `outcome`, `resolved_price`, `admin_resolved` (bool), `thesis_hash`, `bump` |

### 4.3 Instruksi program
| Instruksi | Signer | Langkah |
|---|---|---|
| `init_config` | admin | Membuat `Config` |
| `update_config` | admin | Mengubah parameter dan allowlist feed |
| `create_call(market_id, direction, target_price, target_expo, end_ts, name, thesis_hash)` | caller + fee payer (relayer) | 1) Validasi akun price feed sponsor (alamat = `FeedEntry.price_account`, Full, umur ≤ `max_create_age`). 2) Validasi `end_ts` dan target (FR-04/05). 3) Hitung `initial_price_bps` (§4.4). 4) `init_if_needed` `CallerProfile`; cek `open_calls`. 5) Top-up lamport Caller authority dari payer (FR-17). 6) CPI `initialize_market` dengan `invoke_signed` seeds `["authority", caller, bump]` (authority = signer + payer). 7) Simpan `Call`, `open_calls += 1`, emit `CallCreated` |
| `resolve_call` | siapa saja | 1) `now ≥ end_ts`, status Open. 2) Validasi akun price feed sponsor: alamat = `FeedEntry.price_account`, owner = Pyth Receiver, `feed_id` cocok, verifikasi Full, `publish_time` ∈ `[end_ts, end_ts + max_publish_delay]`. 3) Tentukan pemenang (§3.3). 4) CPI `resolve_market(winning_side)` dengan signer Caller authority. 5) Perbarui `Call` dan `CallerProfile`, emit `CallResolved` |
| `withdraw_fees` | caller | Transfer saldo ATA Caller authority: `fee_split_bps` ke treasury, sisanya ke caller. Emit `FeesWithdrawn` |
| `mark_stale` | siapa saja | Setelah `end_ts + void_after` tanpa resolusi: status Stale, `open_calls -= 1` |
| `admin_resolve_stale(winning_side)` | admin | Hanya untuk status Stale. CPI `resolve_market`, set `admin_resolved = true`, status Resolved. Tidak mengubah menang/kalah di `CallerProfile` (dicatat terpisah) |

Likuiditas awal (`deposit_liquidity` pm-AMM dari wallet caller) dan pembuatan ATA mUSDC milik Caller authority (idempoten, off-curve) ditambahkan client **di transaksi yang sama** dengan `create_call`, sehingga call tidak pernah ada tanpa likuiditas dan swap pertama langsung punya `creator_usdc`. SDK pm-AMM sudah menurunkan `creator_usdc` dengan `allowOwnerOffCurve = true`, jadi `send.swap` bekerja untuk market ber-authority PDA tanpa modifikasi.

**Kedalaman CPI:** crier (1) → pm-AMM (2) → Metaplex (3) → System (4); batas runtime 5. Pola ini sudah dipakai program lain di devnet/mainnet (lihat §12).

### 4.4 Harga awal market
Market dimulai di probabilitas wajar, bukan 50%, supaya arbitrase tidak langsung menguras LP:

`P0 = Φ(d)`, dengan `d = ln(S/K) / (σ·√τ)` untuk arah Above, dan `1 − Φ(d)` untuk Below.

- `S` = harga Pyth saat ini, `K` = target, `τ` = waktu sampai `end_ts` dalam tahun, `σ` = `sigma_bps` per feed di `Config` (diperbarui admin dari realized volatility harian).
- **Keputusan:** dihitung off-chain (paket `core`, dipakai web dan relayer), dikirim sebagai argumen `initial_price_bps`. Program hanya memvalidasi: rentang 300–9700 bps, dan konsistensi arah (Above dengan K > S → P0 ≤ 5000; Above dengan K < S → P0 ≥ 5000; kebalikannya untuk Below). Ini mencegah caller membuka market dengan odds yang jelas tidak wajar tanpa membebani compute dengan Φ on-chain.

### 4.5 Alur data utama
1. **Buat call:** client menyusun transaksi (create ATA authority + `create_call` + `deposit_liquidity`, membaca akun price feed sponsor Pyth). Relayer **presign** lebih dulu (`/api/relay/presign`: allowlist + batas laju, tidak mengirim apa pun), lalu caller menandatangani, lalu `/api/relay` memeriksa ulang allowlist dan tanda tangan caller, mensimulasikan, dan mengirim. Urutan ini perlu karena wallet seperti Solflare menambah instruksi priority fee ke transaksi yang belum ditandatangani pihak lain (UAT F-12).
2. **Trade:** client menyusun swap pm-AMM dengan `quoteSwap` + batas slippage. User menandatangani dan membayar fee sendiri (burner punya 0,02 SOL).
3. **Resolve:** keeper memantau akun price feed sponsor. Begitu `publish_time` ≥ `end_ts` (dan masih di window), keeper mengirim `resolve_call` dalam 1 transaksi. Tidak butuh Hermes atau API key. Siapa pun bisa melakukan hal yang sama dari tombol Resolve.
4. **Claim:** user memanggil instruksi redeem pm-AMM dari halaman call.
5. **Index:** webhook Helius untuk program `crier` dan market Crier di pm-AMM masuk ke Supabase.

### 4.6 Desain relayer (titik paling sensitif keamanan)
- Hanya menerima transaksi yang berisi instruksi dari: ComputeBudget (maks 1 CU limit ≤ 1,4M + 1 priority fee ≤ 200.000 µlamport, posisi bebas), Associated Token (create idempotent), `crier::create_call`, `pm_amm::deposit_liquidity`. Pesan tolak menyebut program yang tidak diizinkan.
- Relayer harus menjadi fee payer; caller harus ikut menandatangani (diperiksa saat kirim; saat presign belum ada tanda tangan caller).
- Menolak transaksi yang mentransfer SOL/token dari akun relayer, kecuali rent untuk akun yang dibuat instruksi di atas dan top-up Caller authority di dalam `create_call` (dibatasi on-chain oleh perhitungan rent).
- Simulasi wajib sebelum kirim. Jika gagal, kirim pesan "Call belum dibuat. Tidak ada yang ditagih."
- Batas laju: 5 call/jam per wallet, 20/jam per IP, 60/hari global (`RELAYER_DAILY_CALLS`). Relayer berhenti di bawah 0,15 SOL (`RELAYER_FLOOR_LAMPORTS`).

### 4.7 Penanganan error
| Situasi | Perilaku |
|---|---|
| Slippage terlampaui (pm-AMM 6007) | Kuotasi ulang otomatis sekali, lalu tampilkan pesan dengan harga baru |
| Akun price feed sponsor basi saat buat call | Tampilkan "Harga belum tersedia, coba lagi sebentar" dan coba ulang otomatis setelah update berikutnya |
| Feed sponsor tidak update di window publikasi | Call tidak bisa diresolve normal; keeper memberi alert, lalu jalur Stale (`mark_stale` → `admin_resolve_stale`, berlabel publik) |
| RPC 429 | Rotasi Helius ↔ OrbitFlare; baca data secara batch |
| Webhook duplikat | Kunci unik `signature + ix_index` di database |
| Call gagal dibuat di tengah transaksi | Atomik: semua instruksi dalam satu transaksi, jadi tidak ada market setengah jadi |

### 4.8 Keamanan program
- Semua akun divalidasi lewat constraint Anchor (seeds, `has_one`, owner).
- `PriceUpdateV2` dibaca lewat `pyth-solana-receiver-sdk`, alamat akun dicocokkan dengan `FeedEntry.price_account` (resolver tidak bisa membawa update pilihannya sendiri), pemeriksaan `publish_time` eksplisit, plus `VerificationLevel::Full`.
- Risiko sisa: dalam window, resolver bisa memilih momen jika ada lebih dari satu update. Window per feed dibuat ±1,5–2× interval update devnet (SOL 75 s, BTC 150 s) agar pilihannya paling banyak 1–2 update.
- Aritmetika `checked_*`, normalisasi eksponen dengan batas overflow.
- `resolve_call` tidak menerima argumen hasil dari pemanggil: hasil selalu dihitung dari data Pyth.
- Program pm-AMM dirujuk lewat ID tetap (`declare_program!` dari IDL).

### 4.9 Rencana kerja sampai deadline (WIB)
| Waktu | Milestone | Isi | Gate |
|---|---|---|---|
| Sab 5 Des malam | **M0: spike** | Dump `.so` pm-AMM + Pyth Receiver dari devnet; di LiteSVM: CPI `initialize_market` dengan PDA signer → `deposit_liquidity` → swap → `resolve_market` via CPI. Tanyakan ke PREDICTSpark: apakah traksi devnet dihitung? | **GO/NO-GO**: gagal = fallback authority wallet house + keeper terpusat, diberi label jujur |
| Min 6 Des | **M1: program** | `crier` lengkap + unit/integration test hijau + deploy devnet + `init_config` | Semua TC program P0 lulus |
| Sen 7 Des | **M2: app** | Burner, feed, halaman call, Back/Fade/jual/claim, form buat call + relayer, share card OG, profil | Alur E2E caller → follower → resolve → claim jalan di devnet |
| Sel 8 Des pagi | **M3: soft launch** | Keeper + indexer + halaman traksi; sebar ke design partner caller dan komunitas | ≥ 3 caller membuat call nyata |
| Sel 8 Des siang–malam | **M4: polish + UAT** | Perbaiki temuan UAT, leaderboard, share card, Follow Phoenix, README, video demo 3 menit | Exit criteria test plan terpenuhi |
| Rab 9 Des 00:00–03:00 | **Submit** | Form submission, link repo/demo/video, angka traksi + metodologi | Submit ≥ 1 jam sebelum 04:00 |

**Pemicu potong scope:** jika sampai **Senin 7 Des 14:00 WIB** alur buat call + relayer belum jalan, rilis dengan house call saja (dibuat keeper), dan form buat call menyusul.

---

## 5. Teknologi yang digunakan

| Lapisan | Teknologi | Alasan |
|---|---|---|
| Program on-chain | Rust + Anchor 1.0.1, Solana 3.0.14 (sama dengan pm-AMM) | Builder mahir Anchor; constraint akun mengurangi bug |
| Binding pm-AMM | `declare_program!` dari IDL pm-AMM | CPI bertipe tanpa menyalin kode |
| Oracle | `pyth-solana-receiver-sdk` (Rust); decoder `PriceUpdateV2` di paket `core` (TS). Tanpa Hermes (butuh API key) | Akun price feed sponsor (push) dibaca langsung on-chain; resolusi permissionless 1 transaksi |
| Test program | LiteSVM (atau Mollusk) dengan `.so` pm-AMM + Pyth Receiver hasil `solana program dump`; `cargo test` | Cepat dan deterministik; jam bisa dimajukan untuk uji `end_ts` |
| Frontend | Next.js 15 (App Router) + TypeScript + Tailwind CSS | Satu repo untuk UI, Actions API, dan relayer |
| Klien Solana | `@pm-amm/sdk`, burner kit pm-AMM, library web3 yang sama dengan SDK (pastikan satu salinan) | Menghindari duplikasi dan konflik tipe |
| Wallet | Wallet Standard (Solflare, Phantom, Backpack) + burner | Tanpa install untuk pengunjung pertama |
| Blinks (P2) | `@solana/actions`, `actions.json` | Ditunda: dial.to sedang mati (503 per 5 Des 2026) |
| Grafik | Lightweight Charts (TradingView) | Ringan, cocok untuk harga live |
| Share card | `@vercel/og` | Gambar OG dinamis per call |
| Database | Supabase Postgres | Cache feed, leaderboard, traksi; bisa dibangun ulang dari chain |
| Keeper | Worker Node.js (TypeScript) di Railway/Fly, loop 30 detik | Cron Vercel terlalu jarang untuk target ≤ 5 menit |
| RPC & data | Helius (RPC + webhook), OrbitFlare (RPC cadangan + WebSocket) | Kredit sponsor; redundansi |
| Phoenix | API publik Phoenix untuk mark price; link ke halaman market | Integrasi alami tanpa mencampur devnet dan mainnet dalam satu transaksi |
| E2E test | Playwright (desktop + emulasi mobile) | Uji alur nyata di devnet |
| Load test | k6 | Uji endpoint Actions/kuotasi |
| Monitoring | Log terstruktur + alert Telegram dari keeper/relayer | Cukup untuk skala hackathon |
| Hosting | Vercel (web + API), Railway/Fly (keeper) | Gratis/murah, deploy cepat |

**Struktur repo (monorepo)**
```
crier/
├─ programs/crier/          # program Anchor
├─ tests/                   # LiteSVM + fixtures .so
├─ app/                     # Next.js: UI, Actions API, relayer, webhook
├─ keeper/                  # worker resolve + house call
├─ packages/core/           # builder transaksi, matematika harga, tipe bersama
└─ docs/
```

---

## 6. User flow

### 6.1 Caller membuat call
```mermaid
flowchart TD
    A[Buka crier / Buat call] --> B{Wallet?}
    B -- belum --> C[Burner otomatis atau connect Solflare]
    B -- sudah --> D
    C --> D[Isi form: aset · Above/Below · target · kedaluwarsa · likuiditas awal · alasan opsional]
    D --> E[Preview: harga sekarang, odds awal, fee 1%, peringatan devnet]
    E --> F[Tanda tangan sekali]
    F --> G{Relayer: allowlist + simulasi}
    G -- gagal --> H[Pesan: call belum dibuat, tidak ada yang ditagih]
    G -- lolos --> I[Call live: halaman call + link + share card]
    I --> J[Bagikan ke X / Telegram]
```

### 6.2 Follower: Back atau Fade
```mermaid
flowchart TD
    A[Lihat call di X / Telegram] --> B{Lewat mana?}
    B -- Solflare --> C[Deeplink buka di Solflare]
    B -- link --> D[Halaman call]
    D --> E{Mobile?}
    E -- ya --> F[Buka di Solflare atau pakai burner]
    E -- tidak --> G[Burner atau connect wallet]
    C --> H[Pilih $1/$5/$20]
    F --> H
    G --> H
    H --> I[Kuotasi + slippage]
    I --> J[Tanda tangan]
    J --> K[Posisi tampil, odds bergerak]
    K --> L{Sebelum kedaluwarsa}
    L -- jual --> M[Keluar dengan harga saat itu]
    L -- tahan --> N[Menunggu resolusi]
```

### 6.3 Resolusi dan claim
```mermaid
sequenceDiagram
    autonumber
    participant K as Keeper / siapa saja
    participant H as Akun feed sponsor Pyth
    participant C as Program crier
    participant P as pm-AMM
    participant U as Pemenang
    K->>H: pantau publish_time
    H-->>K: publish_time ≥ end_ts
    K->>C: resolve_call (1 transaksi, akun feed sponsor)
    C->>C: cek feed, Full, window, hitung pemenang
    C->>P: CPI resolve_market (signer PDA)
    C->>C: update CallerProfile
    U->>P: claim / redeem
    P-->>U: 1 mUSDC per token pemenang
```

### 6.4 Caller menarik fee
Profil → "Fee terkumpul: 37,20 mUSDC" → Tarik → tanda tangan → 80% ke caller, 20% ke treasury → riwayat tercatat.

### 6.5 Follow di Phoenix
Halaman call → "Ikuti call ini di Phoenix (mainnet, uang sungguhan)" → konfirmasi peringatan → halaman market Phoenix (atau Solflare Perps) terbuka dengan aset yang sama. Crier tidak menyentuh dana user di Phoenix.

---

## 7. MVP & fitur tambahan

### 7.1 MVP (wajib sebelum submit)
| # | Fitur | FR |
|---|---|---|
| 1 | Program `crier`: create, resolve, withdraw fee, config, profil on-chain (+ jalur Stale jika sempat, FR-16) | FR-01–05, 08–13, 17 |
| 2 | Burner otomatis + connect Solflare/Phantom | FR-20, 21 |
| 3 | Feed call | FR-22 |
| 4 | Halaman call: grafik Pyth, target, odds, waktu tersisa, harga saat dibuat | FR-23 |
| 5 | Back/Fade/jual dengan kuotasi | FR-24, 25 |
| 6 | Form buat call + relayer | FR-26, 50–52 |
| 7 | Resolve permissionless + keeper | FR-27, 53, 54 |
| 8 | Claim + tarik sisa LP | FR-28 |
| 9 | Profil caller + tarik fee | FR-29 |
| 10 | Share card OG per call | FR-32 |
| 11 | Deeplink Solflare | FR-33 |
| 12 | Indexer + halaman traksi | FR-31, 56 |
| 13 | README jujur: yang jalan, yang belum, batasan, metodologi traksi | NFR-07, 12 |

### 7.2 Fitur tambahan, kalau waktu cukup sebelum submit (P1)
| Fitur | Nilai |
|---|---|
| Leaderboard caller | Membantu follower memilih; bahan pitch |
| Share card OG | Distribusi di X/Telegram lebih menarik |
| Follow di Phoenix + mark price Phoenix | Integrasi juri Phoenix |
| House call terjadwal (SOL/BTC) | Pasokan market saat caller sepi |
| Batas `max_open_calls` + harga awal on-chain | Anti-spam dan anti-arbitrase |
| Event program + backfill | Indexer lebih andal |

### 7.3 Fitur tambahan setelah hackathon
| Rilis | Fitur |
|---|---|
| V1 | Tautkan handle X ke wallet (signed message); bot Telegram (`/call`, posting hasil otomatis); sweep burner ke Solflare; aset saham/emas (feed Pyth dengan jam pasar); order Phoenix langsung lewat Rise SDK; notifikasi resolusi |
| V2 | Mainnet dengan geofencing dan KYC ringan bila perlu; vault likuiditas caller (follower ikut mendanai LP); oracle kedua + masa sanggah; market "menyentuh harga" dengan desain AMM yang sesuai; analitik premium untuk caller; API publik rekor caller |

---

## 8. Test plan

### 8.1 Tujuan
Memastikan dana tidak bisa hilang karena bug program/relayer, resolusi selalu benar dan permissionless, dan alur utama bisa diselesaikan user nyata di mobile sebelum submit.

### 8.2 Lingkup
- **Masuk:** program `crier`, interaksi CPI dengan pm-AMM dan Pyth Receiver, relayer, Actions API, keeper, indexer, UI web (desktop + mobile).
- **Tidak masuk:** kebenaran internal pm-AMM dan Pyth (dianggap sudah diuji tim masing-masing), integrasi Phoenix selain link dan mark price.

### 8.3 Level pengujian
| Level | Alat | Fokus | Siapa / kapan |
|---|---|---|---|
| Unit (Rust) | `cargo test` | Normalisasi eksponen, aturan menang/kalah, batas waktu/target, aproksimasi Φ | Builder, M1 |
| Integrasi program | LiteSVM + `.so` pm-AMM & Pyth Receiver | create → deposit → swap → resolve → claim → withdraw; semua jalur gagal | Builder, M1 |
| Unit (TS) | Vitest | Builder transaksi, validator allowlist relayer, parser webhook | Builder, M2 |
| API | Vitest + supertest | Actions GET/POST, relayer, webhook | Builder, M2 |
| E2E devnet | Playwright | Alur caller, follower, resolve, claim di devnet sungguhan | Builder, M2–M3 |
| Mobile manual | Solflare & Phantom in-app browser, Safari/Chrome HP | Deeplink, burner, tanda tangan, preview link | Builder + 2 teman, M3 |
| Load ringan | k6 | 50 user virtual memanggil kuotasi/Actions selama 2 menit | Builder, M3 |
| Review keamanan | Checklist §8.8 | Program + relayer | Builder, akhir M1 dan M2 |
| UAT | §10 | User nyata | Design partner + komunitas, M3–M4 |

### 8.4 Lingkungan
| Lingkungan | Isi |
|---|---|
| Lokal | LiteSVM, clock bisa dimajukan, fixture `.so` dari devnet |
| Devnet | Program `crier` ter-deploy, pm-AMM devnet, Pyth Receiver devnet, mUSDC |
| Preview | Deploy Vercel per branch untuk E2E |

### 8.5 Kriteria masuk
- Spike M0 lulus (atau fallback disetujui).
- Program terkompilasi dan IDL ter-generate.
- Fixture `.so` versi devnet terbaru tersedia.

### 8.6 Kriteria keluar (siap submit)
- 100% test case **P0** lulus; ≥ 80% test case P1 lulus.
- Tidak ada bug terbuka berseverity **Kritis** atau **Tinggi**.
- 3 kali berturut-turut alur E2E lengkap (buat → trade → resolve → claim) lulus di devnet.
- UAT: semua skenario wajib lulus menurut kriteria §10.

### 8.7 Klasifikasi bug
| Severity | Definisi | Contoh |
|---|---|---|
| Kritis | Dana bisa hilang/dicuri, atau resolusi salah | Relayer menandatangani transfer bebas; pemenang terbalik |
| Tinggi | Alur utama terblokir | Tidak bisa membuat call; claim gagal |
| Sedang | Fitur jalan dengan gangguan | Odds tidak update; grafik kosong |
| Rendah | Kosmetik | Salah ketik, tata letak sedikit geser |

### 8.8 Checklist keamanan
- [ ] Setiap akun punya validasi seeds/owner/signer.
- [ ] `resolve_call` tidak bisa menerima hasil dari pemanggil.
- [ ] `PriceUpdateV2`: owner, `feed_id`, verifikasi Full, window waktu diperiksa.
- [ ] Tidak ada overflow pada normalisasi eksponen (uji ekstrem).
- [ ] Relayer: allowlist instruksi, wajib signer caller, tidak ada transfer dari relayer, simulasi wajib, batas laju.
- [ ] Kunci relayer/keeper hanya di variabel environment server; tidak pernah di client atau repo.
- [ ] Webhook memvalidasi header otorisasi.
- [ ] `withdraw_fees` hanya untuk caller pemilik; pembagian treasury benar.

### 8.9 Jadwal pengujian
| Waktu (WIB) | Aktivitas |
|---|---|
| Min 6 Des | Unit + integrasi program; review keamanan program |
| Sen 7 Des | Unit TS + API; E2E pertama di devnet |
| Sel 8 Des pagi | Mobile manual; load ringan; UAT gelombang 1 (design partner) |
| Sel 8 Des sore | Perbaikan; regresi E2E; UAT gelombang 2 (komunitas) |
| Rab 9 Des 00:00 | Regresi akhir 3× E2E, lalu freeze |

### 8.10 Risiko pengujian
| Risiko | Mitigasi |
|---|---|
| Devnet lambat/tidak stabil | Mayoritas uji di LiteSVM; E2E diulang di jam sepi |
| Feed sponsor devnet melambat | Uji jalur Stale; pantau interval update tiap hari sebelum demo |
| Waktu habis | Prioritaskan test P0; P1 boleh manual |

---

## 9. Test case

Format: **ID · Judul · Prasyarat · Langkah · Hasil yang diharapkan · Prioritas · FR**

### 9.1 Program on-chain
| ID | Judul | Prasyarat | Langkah | Hasil yang diharapkan | P | FR |
|---|---|---|---|---|---|---|
| TC-P01 | Buat call valid | Config ada, SOL di allowlist, update Pyth segar | `create_call` Above, target +5%, `end_ts` = now + 1 jam, + deposit 50 mUSDC | Market pm-AMM ada dengan authority = PDA caller; `Call` tersimpan; `open_calls` = 1; event `CallCreated` | P0 | FR-01 |
| TC-P02 | Harga saat dibuat tersimpan | Seperti P01 | Baca `Call` | `created_price/expo` sama dengan update Pyth yang dipakai | P0 | FR-02 |
| TC-P03 | Tolak update Pyth basi | Update `publish_time` = now − 200 s (`max_create_age` 180 s) | `create_call` | Gagal `StalePrice` | P0 | FR-02 |
| TC-P04 | Tolak feed di luar allowlist | Feed X tidak di Config | `create_call` dengan feed X | Gagal `FeedNotAllowed` | P0 | FR-03 |
| TC-P05 | Tolak kedaluwarsa terlalu cepat | — | `end_ts` = now + 5 menit | Gagal `EndTooSoon` | P0 | FR-04 |
| TC-P06 | Tolak kedaluwarsa terlalu jauh | — | `end_ts` = now + 31 hari | Gagal `EndTooFar` | P0 | FR-04 |
| TC-P07 | Tolak target tidak wajar | Harga 66 | Target 200 | Gagal `TargetOutOfBand` | P0 | FR-05 |
| TC-P08 | Batas call terbuka | Caller punya 10 call terbuka | Call ke-11 | Gagal `TooManyOpenCalls` | P1 | FR-06 |
| TC-P09 | Harga awal wajar | S = K, τ = 1 hari | Buat call | `initial_price_bps` ≈ 5000 (±100) | P1 | FR-07 |
| TC-P10 | Resolve sebelum waktunya | Call aktif | `resolve_call` sebelum `end_ts` | Gagal `NotExpired` | P0 | FR-08 |
| TC-P11 | Resolve Above menang | Above target 70; update di window p = 71 | `resolve_call` oleh wallet acak | YES menang; status Resolved; `calls_won` +1; `open_calls` −1 | P0 | FR-08, 10 |
| TC-P12 | Resolve Above kalah | p = 69 | `resolve_call` | NO menang; `calls_lost` +1 | P0 | FR-08, 10 |
| TC-P13 | Seri | p = 70 tepat | `resolve_call` | NO menang (aturan §3.3) | P0 | FR-08 |
| TC-P14 | Below menang | Below target 60; p = 59 | `resolve_call` | YES menang | P0 | FR-08 |
| TC-P15 | Feed salah ditolak | Update dari feed BTC untuk call SOL | `resolve_call` | Gagal `FeedMismatch` | P0 | FR-08 |
| TC-P16 | Update di luar window | `publish_time` = `end_ts` + 120 s (window SOL 75 s) | `resolve_call` | Gagal `OutsideWindow` | P0 | FR-08 |
| TC-P17 | Update sebelum `end_ts` ditolak | `publish_time` = `end_ts` − 1 | `resolve_call` | Gagal `OutsideWindow` | P0 | FR-08 |
| TC-P18 | Verifikasi parsial ditolak | Update dengan verifikasi Partial | `resolve_call` | Gagal `InsufficientVerification` | P0 | FR-08 |
| TC-P19 | Akun palsu ditolak | (a) Akun mirip `PriceUpdateV2`, owner bukan Pyth Receiver; (b) `PriceUpdateV2` asli milik Pyth Receiver tapi bukan `FeedEntry.price_account` | `resolve_call` | Keduanya gagal (constraint owner / alamat) | P0 | FR-08 |
| TC-P20 | Resolve dua kali | Call sudah Resolved | `resolve_call` lagi | Gagal `AlreadyResolved` | P0 | FR-09 |
| TC-P21 | Eksponen berbeda | Target expo −2, Pyth expo −8 | Resolve dengan p tepat di atas target | Perbandingan benar setelah normalisasi | P0 | FR-08 |
| TC-P22 | Tarik fee | Ada 10 mUSDC di ATA authority, split 20% | `withdraw_fees` oleh caller | Caller +8, treasury +2, ATA 0, `fees_withdrawn` +8 | P0 | FR-11 |
| TC-P23 | Tarik fee oleh orang lain | — | `withdraw_fees` oleh wallet lain | Gagal (constraint signer/seeds) | P0 | FR-12 |
| TC-P24 | Config hanya admin | — | `update_config` oleh non-admin | Gagal `Unauthorized` | P0 | FR-13 |
| TC-P25 | Alur lengkap + claim | — | create → swap YES oleh A, NO oleh B → resolve YES → A claim | A menerima 1 mUSDC per token; B tidak bisa claim | P0 | FR-01, 08 |
| TC-P26 | Stale | Tidak ada resolusi sampai `end_ts + void_after` | `mark_stale` | Status Stale, `open_calls` −1 | P1 | FR-16 |
| TC-P28 | Top-up lamport Caller authority | Caller baru (PDA saldo 0) | `create_call` pertama, lalu kedua | PDA tetap tanpa data, owner System Program; saldo akhir ≥ rent-exempt 0 byte; relayer hanya membayar rent yang dibutuhkan | P0 | FR-17 |
| TC-P27 | Resolve admin untuk Stale | Call berstatus Stale | `admin_resolve_stale` oleh admin; lalu oleh non-admin; lalu pada call Open | Admin: Resolved + `admin_resolved = true`. Non-admin: `Unauthorized`. Call Open: `NotStale` | P1 | FR-16 |

### 9.2 Relayer
| ID | Judul | Langkah | Hasil yang diharapkan | P | FR |
|---|---|---|---|---|---|
| TC-R01 | Transaksi valid | Kirim transaksi create call yang sah, ditandatangani caller | Disimulasikan, di-co-sign, dikirim; signature dikembalikan | P0 | FR-50, 51 |
| TC-R02 | Instruksi di luar allowlist | Tambahkan transfer SOL dari relayer | Ditolak 400, tidak ditandatangani | P0 | FR-50 |
| TC-R03 | Tanpa tanda tangan caller | Kirim transaksi tanpa signer caller | Ditolak | P0 | FR-50 |
| TC-R04 | Simulasi gagal | Kirim transaksi dengan target tidak wajar | Ditolak dengan pesan "Call belum dibuat. Tidak ada yang ditagih." | P0 | FR-51 |
| TC-R05 | Batas laju | 6 call dalam 1 jam dari wallet sama | Request ke-6 ditolak 429 | P0 | FR-52 |

### 9.3 Aplikasi web & Actions
| ID | Judul | Langkah | Hasil yang diharapkan | P | FR |
|---|---|---|---|---|---|
| TC-W01 | Burner otomatis | Buka situs di browser bersih | Burner dibuat, saldo mUSDC & SOL tampil | P0 | FR-20 |
| TC-W02 | Connect Solflare | Klik Connect → Solflare | Alamat tampil; trading memakai Solflare | P0 | FR-21 |
| TC-W03 | Feed | Buka beranda | Call aktif/segera berakhir/selesai tampil dan bisa difilter per aset | P0 | FR-22 |
| TC-W04 | Halaman call | Buka call aktif | Grafik Pyth bergerak; target, odds, waktu tersisa, harga saat dibuat tampil | P0 | FR-23 |
| TC-W05 | Back $5 | Klik Back → $5 → tanda tangan | Posisi YES tampil; saldo turun ±$5; odds bergerak | P0 | FR-24 |
| TC-W06 | Slippage | Ubah harga dengan trade besar di tab lain, lalu konfirmasi trade lama | Kuotasi ulang otomatis, lalu pesan harga baru jika masih gagal | P0 | FR-24 |
| TC-W07 | Jual | Pada posisi YES, klik Jual | Posisi berkurang, mUSDC bertambah | P0 | FR-25 |
| TC-W08 | Buat call via form | Isi form valid → tanda tangan | Halaman call baru terbuka dengan link + share card | P0 | FR-26 |
| TC-W09 | Validasi form | Target kosong / kedaluwarsa 5 menit | Tombol nonaktif, pesan validasi jelas | P0 | FR-26 |
| TC-W10 | Tombol Resolve | Buka call yang lewat `end_ts` dan belum diresolve | Tombol Resolve tampil; klik → status Resolved | P0 | FR-27 |
| TC-W11 | Claim | Pemenang membuka call yang sudah diresolve | Tombol Claim → saldo bertambah sesuai token | P0 | FR-28 |
| TC-W12 | Profil & tarik fee | Caller membuka profil | Rekor sesuai `CallerProfile`; tarik fee berhasil | P0 | FR-29 |
| TC-W13 | Halaman traksi | Buka /stats | Angka burner vs connected terpisah; cocok dengan query chain (selisih ≤ 1%) | P0 | FR-31 |
| TC-W14 | Deeplink Solflare | Di HP, klik "Buka di Solflare" | Halaman call terbuka di in-app browser Solflare | P0 | FR-33 |
| TC-W15 | Follow Phoenix | Klik Follow | Peringatan mainnet tampil, lalu halaman market Phoenix aset yang sama terbuka | P1 | FR-34 |
| TC-A01 | Action GET | `GET /api/actions/call/[id]` | JSON valid sesuai spesifikasi Actions (title, icon, description, links.actions) | P2 | FR-40 |
| TC-A02 | Action POST | `POST` dengan `account` valid, side=yes, amount=5 | Transaksi base64 yang bisa ditandatangani dan berhasil di devnet | P2 | FR-41 |
| TC-A03 | Action POST akun tidak valid | `account` bukan pubkey | 400 dengan pesan error | P2 | FR-41 |
| TC-A04 | actions.json | `GET /actions.json` | Aturan memetakan `/c/*` ke `/api/actions/call/*` | P2 | FR-42 |
| TC-A05 | Share card | Tempel link halaman call di Telegram dan X | Preview menampilkan aset, target, odds, waktu tersisa | P0 | FR-32 |

### 9.4 Keeper & indexer
| ID | Judul | Langkah | Hasil yang diharapkan | P | FR |
|---|---|---|---|---|---|
| TC-K01 | Resolve otomatis | Buat call dengan `end_ts` = now + 15 menit; tunggu | Diresolve ≤ 5 menit setelah `end_ts` | P0 | FR-53 |
| TC-K02 | RPC gagal | Arahkan keeper ke RPC yang menolak (429) sementara | Keeper pindah ke RPC cadangan / retry, resolve tetap sukses dalam window; tanpa transaksi ganda | P0 | FR-54 |
| TC-K03 | Idempoten | Jalankan dua instance keeper bersamaan | Hanya satu resolve sukses; yang lain gagal `AlreadyResolved` dan dicatat tanpa alert | P0 | FR-54 |
| TC-K04 | House call | Nyalakan flag house call | Call SOL/BTC dibuat sesuai jadwal, berlabel House | P1 | FR-55 |
| TC-I01 | Webhook sah | Kirim payload Helius dengan header benar | Trade tersimpan | P0 | FR-56 |
| TC-I02 | Webhook tanpa otorisasi | Header salah | 401, tidak ada data tersimpan | P0 | FR-56 |
| TC-I03 | Duplikat | Kirim payload sama dua kali | Hanya satu baris tersimpan | P0 | FR-56 |
| TC-I04 | Backfill | Kosongkan DB, jalankan backfill | Data sama dengan sebelum dikosongkan | P1 | FR-57 |

### 9.5 Non-fungsional
| ID | Judul | Langkah | Hasil yang diharapkan | P | NFR |
|---|---|---|---|---|---|
| TC-N01 | Kecepatan halaman | Lighthouse mobile, throttling 4G | Halaman call siap < 2,5 detik | P1 | NFR-01 |
| TC-N02 | Konfirmasi trade | 20 trade di devnet | p50 konfirmasi < 2 detik | P1 | NFR-02 |
| TC-N03 | Load Actions | k6: 50 VU, 2 menit | Error rate < 1%, p95 < 800 ms | P1 | — |
| TC-N04 | Tidak ada rahasia di client | Cari kunci di bundle JS dan repo | Tidak ditemukan kunci relayer/keeper | P0 | NFR-04 |
| TC-N05 | Banner devnet | Buka semua halaman | Banner "devnet, token test" dan disclaimer tampil | P0 | NFR-10 |

### 9.6 Matriks keterlacakan (ringkas)
| FR | Test case |
|---|---|
| FR-01–02 | TC-P01, P02, P03, P25 |
| FR-03–07 | TC-P04–P09 |
| FR-08–10 | TC-P10–P21, P25 |
| FR-11–13 | TC-P22–P24 |
| FR-17 | TC-P28 |
| FR-16 | TC-P26, P27 |
| FR-20–35 | TC-W01–W15 |
| FR-32 | TC-A05 |
| FR-40–42 (P2) | TC-A01–A04 |
| FR-50–52 | TC-R01–R05 |
| FR-53–57 | TC-K01–K04, TC-I01–I04 |

---

## 10. UAT (User Acceptance Testing)

### 10.1 Tujuan
Membuktikan bahwa user nyata (bukan builder) bisa menyelesaikan alur utama tanpa bantuan, dan bahwa produk menjawab masalah persona.

### 10.2 Peserta
| Kelompok | Jumlah | Kriteria |
|---|---|---|
| Caller (design partner) | 3 | Aktif posting call di X/Telegram |
| Follower baru | 5 | Belum pernah memakai Crier; ≥ 2 belum pernah memakai prediction market |
| Follower Solflare | 3 | Memakai Solflare di HP |
| Peninjau "kacamata juri" | 1–2 | Builder lain di Telegram PREDICTSpark / Discord hackathon |

### 10.3 Pelaksanaan
- **Gelombang 1:** Selasa 8 Des pagi WIB, dengan design partner caller, via panggilan + berbagi layar.
- **Gelombang 2:** Selasa 8 Des sore WIB, follower via link di grup komunitas.
- Peserta diberi skenario tertulis tanpa instruksi teknis. Builder hanya mengamati; bantuan dicatat sebagai kegagalan.
- Semua di devnet dengan token test.

### 10.4 Skenario dan kriteria penerimaan
| ID | Skenario | Peserta | Kriteria lulus |
|---|---|---|---|
| UAT-01 | "Buat call untuk aset favoritmu dan bagikan ke channel-mu." | Caller | Selesai < 2 menit tanpa bantuan; call tampil di feed; link bisa dibuka orang lain |
| UAT-02 | "Kamu melihat call ini di Telegram. Pasang $5 bahwa call ini salah." | Follower baru | Trade pertama < 60 detik sejak klik link; peserta bisa menjelaskan apa yang dibelinya |
| UAT-03 | "Buka call yang sama dari HP lewat Solflare dan Back $1." | Follower Solflare | Berhasil tanda tangan di Solflare; posisi tampil |
| UAT-04 | "Jual setengah posisimu sebelum call berakhir." | Follower | Berhasil tanpa bantuan |
| UAT-05 | "Call ini sudah berakhir. Pastikan hasilnya keluar, lalu ambil kemenanganmu." | Follower pemenang | Resolve (otomatis atau tombol) + claim berhasil; saldo bertambah sesuai |
| UAT-06 | "Cek berapa fee yang kamu dapat dan tarik." | Caller | Angka fee sesuai chain; tarik berhasil |
| UAT-07 | "Berdasarkan Crier, caller mana yang paling bisa dipercaya? Kenapa?" | Follower | Peserta memakai profil/leaderboard dan bisa menunjuk rekor yang bisa dicek |
| UAT-08 | "Bagikan call ini ke grup Telegram-mu dan minta teman membukanya." | Follower | Preview tampil; teman bisa trade dari link tanpa bantuan |
| UAT-09 | "Apakah kamu percaya hasil call ini adil? Bagaimana kamu bisa mengeceknya?" | Peninjau | Peninjau bisa menelusuri: update Pyth → transaksi resolve → explorer |
| UAT-10 | "Ikuti call ini dengan posisi sungguhan." | Follower | Peringatan mainnet dipahami; halaman Phoenix yang benar terbuka |

**Skenario wajib lulus untuk submit:** UAT-01, 02, 03, 05, 06, 09.

### 10.5 Metrik penerimaan keseluruhan
| Metrik | Target |
|---|---|
| Tingkat keberhasilan tugas tanpa bantuan | ≥ 90% skenario wajib |
| Median waktu ke trade pertama | < 60 detik |
| Kepuasan (skala 1–5) "Saya akan memakai ini lagi" | rata-rata ≥ 4 |
| Caller yang mau membuat call kedua tanpa diminta | ≥ 2 dari 3 |
| Bug Kritis/Tinggi baru dari UAT | 0 terbuka saat submit |

### 10.6 Formulir umpan balik (per peserta)
1. Skenario mana yang membingungkan? Di langkah apa?
2. Apa yang kamu harapkan terjadi, dan apa yang terjadi?
3. Kalau ini pakai uang sungguhan, apakah kamu akan memakainya? Kenapa?
4. (Caller) Apakah fee 1% dan rekor publik cukup menarik untuk memindahkan call-mu ke sini?
5. Skor 1–5: kemudahan, kepercayaan pada hasil, keinginan memakai lagi.

### 10.7 Sign-off
| Item | Status | Catatan |
|---|---|---|
| Skenario wajib lulus | ☐ | |
| Metrik §10.5 tercapai | ☐ | |
| Bug Kritis/Tinggi = 0 | ☐ | |
| Temuan UAT dicatat di README (bagian "What we learned") | ☐ | |
| Keputusan: **Siap submit / Perlu perbaikan** | ☐ | Ditandatangani builder, tanggal: |

---

## 11. Keputusan terbuka & status pengecekan

### 11.1 Keputusan terbuka (default sudah dipilih, bisa diubah)
| # | Keputusan | Default | Alternatif |
|---|---|---|---|
| D1 | Siapa yang menyetor likuiditas awal per call | **Caller**, minimal 50 mUSDC (gratis di devnet lewat faucet/burner) | House yang menyetor untuk semua call (lebih mudah untuk caller, tapi butuh dana house) |
| D2 | Bagian treasury dari creator fee | **20%** (caller dapat 0,8% dari volume) | 0% selama hackathon untuk menarik caller |
| D3 | Aturan seri | **NO menang** jika harga tepat sama | YES menang |
| D4 | Aset MVP | **SOL dan BTC** (feed sponsor devnet update tiap ±40 s dan ±60–100 s) | ETH/JUP setelah ada price pusher sendiri (butuh API key Hermes) |
| D5 | Caller boleh trading di market-nya sendiri | **Boleh, tapi posisinya ditampilkan publik** | Dilarang di UI (tidak bisa dicegah on-chain) |
| D6 | Jalur Stale (tidak ada update Pyth) | Resolusi admin dengan label publik "admin-resolved" | Biarkan market tidak terselesaikan |

### 11.2 Status pengecekan (5 Des 2026)
| Item | Status | Bukti / keputusan |
|---|---|---|
| CPI `initialize_market` + `resolve_market` dengan PDA authority | ✅ Terbukti | §12.1 |
| Creator fee ke token account milik PDA | ✅ Terbukti dari source | `swap`: `creator.owner == market.authority`; SDK pakai `allowOwnerOffCurve = true` |
| Pyth Receiver, push oracle, Wormhole di devnet | ✅ Ada | §12.3 |
| Feed sponsor devnet | ✅ SOL, BTC aktif · ⚠️ ETH, JUP lambat · ❌ JTO, BONK, WIF basi | §12.3 → MVP hanya SOL & BTC |
| Hermes untuk update historis | ❌ Butuh API key sejak 26 Agu 2026 | Desain diganti: resolve dari akun feed sponsor, tanpa Hermes |
| Nama instruksi SDK | ✅ | `send.createMarket`, `send.swap` (unit raw), `send.depositLiquidity` (unit manusia), `send.claimWinnings`, `send.claimLpResiduals`, `send.withdrawLiquidity`, `send.resolveMarket`; nama 1–64 byte |
| Rent per market | ✅ ±0,05 SOL | `HACKATHON.md` pm-AMM; angka pasti diambil dari simulasi saat implementasi |
| Traksi devnet dihitung | ✅ | §12.2 |
| dial.to / Blinks | ❌ dial.to 503 `DEPLOYMENT_PAUSED` | Blinks turun ke P2 |
| URL Phoenix untuk Follow | ✅ | `https://www.phoenix.trade/<SYMBOL>` (mis. `/SOL`, `/BTC`); data market `GET https://perp-api.phoenix.trade/exchange/markets` (115 market) |
| Versi toolchain pm-AMM | ✅ | Anchor 1.0.1, Solana 3.0.14, `@anchor-lang/core`, `@solana/web3.js` v1 (satu salinan) |
| PM di Solflare masih mati | ⚠️ Tidak ada berita dimulai lagi | Tidak memengaruhi build; dipakai hanya sebagai narasi |

### 11.3 Catatan regulasi
Market uang sungguhan atas harga aset termasuk binary option/derivatif di banyak yurisdiksi: diawasi CFTC di AS; di Indonesia derivatif diatur OJK dan perjudian dilarang. Selama hackathon Crier hanya berjalan di **devnet dengan token test**. Mainnet butuh geofencing dan nasihat hukum sebelum dipasarkan.

---

## 12. Hasil verifikasi teknis (5 Des 2026)

### 12.1 PDA sebagai `market.authority` lewat CPI: terbukti
- **Source** (`sparkfun-labs/pm-amm`, `initialize_market.rs`): `authority: Signer` dengan `#[account(mut)]`, dan menjadi `payer` untuk Market, YES mint, NO mint, vault, serta 2 akun metadata Metaplex. `resolve_market.rs`: cukup `market.authority == signer`.
- **Konsekuensi:** PDA yang meneken lewat `invoke_signed` bisa jadi `authority`, tetapi karena juga `payer`, PDA itu **harus tanpa data dan dimiliki System Program** (System Program menolak `from` yang berdata) dan harus berisi lamport cukup. Karena itu Crier tidak menyimpan data di Caller authority.
- **Bukti on-chain:** dari 8.274 market pm-AMM di devnet, 407 authority adalah PDA (off-curve). Tiga yang diperiksa semuanya dimiliki System Program dengan data 0 byte; market-nya dibuat lewat CPI (`initialize_market` di stack height 2 dari program lain) dan `resolve_market` lewat CPI sukses (`err: null`). Di mainnet ada 1 authority PDA (3 market) dengan pola yang sama.

### 12.2 Traksi devnet dihitung
- Halaman bounty: "We judge real, on-chain results ... number of users, trades, volume, and fees generated on the pm-AMM."
- `HACKATHON.md` resmi pm-AMM: "Everything here targets Solana devnet" dan "What to ship: a working app anyone can open and use (a deployed URL on devnet ...)".

### 12.3 Pyth di devnet
| Akun | Alamat | Kondisi saat dicek |
|---|---|---|
| Pyth Receiver | `rec5EKMGg6MxZYaMdyBfgwp4d5rB9T1VQH5pJv5LtFJ` | executable (devnet & mainnet) |
| Push oracle | `pythWSnswVUd12oZpeFP8e9CVaEqJg25g1Vtc2biRsT` | executable |
| Wormhole receiver | `HDwcJBJXjL9FpJ7UBsYBtaDjsBUhuLCUYoz3zr8SWWaQ` | executable |
| SOL/USD (shard 0) | `7UVimffxr9ow1uXYxsr4LHAcV58mLzhmwaeKvJ1pjLiE` | Full, update tiap ±40 s (7 update dalam 4 menit) |
| BTC/USD | `4cSM2e6rvbGQUFiJbqytoVMi5GgghSMr8LwVrT9VPSPo` | Full, update tiap ±60–100 s |
| ETH/USD | `42amVS4KgzR9rA28tkVYqVXjq9Qa8dcZQMbH5EYFX6XC` | Full, umur >5 menit, tidak update selama 4 menit |
| JUP/USD | `7dbob1psH1iZBS7qPsm3Kwbf5DzSXK8Jyg31CTgTnxH5` | Full, tidak update selama 4 menit |
| JTO, BONK, WIF | — | basi berhari-hari s/d berbulan-bulan |

Feed ID: SOL `ef0d8b6fda2ceba41da15d4095d1da392a0d2f8ed0c6c7bc0f4cfac8c280b56d`, BTC `e62df6c8b4a85fe1a67db44dc12de5db330f7ac66b72dc658afedf0f4a415b43`. Alamat akun = PDA program push dengan seeds `[shard_id u16 LE, feed_id]`.

Hermes (`/v2/updates/price/latest` maupun historis) dan Benchmarks mengembalikan `401 unauthorized`. Dokumentasi Pyth: sejak upgrade Pyth Core 26 Agu 2026, Hermes wajib API key (Pyth Terminal, ada free trial).

### 12.4 Lanskap pesaing di pm-AMM devnet
- Sampel nama market dari 25 authority terbesar: market "up or down" 5–60 menit, "SOL > $X at time", market cuaca/kurs, olahraga, esports, TPS Solana, streamer.
- Banyak tim sudah membuat resolver otomatis untuk market harga. **Resolver bukan pembeda.**
- Tidak ditemukan market yang diberi nama atau dikelompokkan per caller/KOL. Pembeda Crier: call milik orang tertentu, fee ke caller, rekor caller on-chain, dan distribusi lewat audiens caller.
- Implikasi traksi: tim lain sudah punya 100–700 market. Traksi Crier harus datang dari caller nyata dan follower mereka, bukan dari jumlah market house.
