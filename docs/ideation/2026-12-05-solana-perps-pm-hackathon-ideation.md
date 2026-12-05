# Ideasi: Solana Perps & Prediction Markets Hackathon

Tanggal: 5 Desember 2026 · Peserta: solo · Rust/Anchor: mahir · Waktu: 15–30 jam/minggu · Target lain: tidak ada

---

## 0. Temuan riset yang mengubah strategi

| # | Temuan | Dampak |
|---|---|---|
| 1 | **Submission ditutup Selasa 8 Des 2026, 16:00 ET (≈ Rabu 9 Des, 04:00 WIB).** Sisa waktu ±3,5 hari. Judging sampai 15 Des. Saat dicek: 1.563 pendaftar, 184 submission. Yang dinilai hanya hasil kerja selama hackathon. | Semua scope harus bisa selesai dalam ±25–30 jam kerja. Ide Tier 3 praktis gugur karena waktu. |
| 2 | **Juri "World" adalah world.xyz (@world_xyz), bukan World ID/Worldcoin (world.org).** World adalah prediction market native Solana: live di Phantom sejak 1 Juli 2026 (menggantikan Kalshi/DFlow), punya website sendiri sejak 9 Sep 2026 dengan 1 juta+ pengguna waitlist, lebih dari 150 ribu market, settlement otomatis lewat Chainlink Data Streams + CRE, dan dibayar dalam stablecoin CASH. | Integrasi World ID untuk juri ini salah sasaran, jadi dibuang. Juri World akan menilai desain market, settlement, dan UX retail. Saya tidak menemukan SDK publik World. Ada string "MoonX SDK" di metadata situsnya [perlu cek]. |
| 3 | **Phoenix Perpetuals sudah live.** Program `EtrnLzgbS7nMMy5fbD42kXiUzGg8XQzJ972Xtk1cjWih`, quote PhUSD, orderbook + AMM backstop, market crypto/memecoin/saham AS/komoditas/FX/pre-IPO. SDK: **Rise** (`@ellipsis-labs/rise` untuk TS, `phoenix-rise` untuk Rust dengan fitur `cpi` = zero-copy account views untuk program on-chain). Mark price = median dari oracle, orderbook Phoenix, dan harga perp eksternal. | Integrasi Phoenix yang wajar: harga mark sebagai referensi, posisi trader yang bisa dibaca, venue hedging. Dukungan devnet [perlu cek]. |
| 4 | **Solflare sedang "bunker mode" sejak 1 Nov 2026**: akses ke infra dan kode dibatasi, tidak ada fitur baru masuk (setelah insiden validator/staking provider di bulan Oktober). | Jangan berharap fitur atau dukungan partner baru. Pakai fitur publik yang sudah ada: Wallet Standard dan deeplink `https://solflare.com/ul/v1/browse/<url>?ref=<ref>`. Dukungan Blinks di Solflare [perlu cek]. |
| 5 | **pm-AMM (Predict) sudah siap pakai.** Live di mainnet dan devnet (program `GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y`), 34 instruksi, SDK `@pm-amm/sdk`, burner wallet kit (pengunjung otomatis dapat 1.000 mUSDC + 0,02 SOL), faucet. Fee 2% di leg USDC, dibagi 50% DAO / 50% `market.authority`. `initialize_market`: signer `authority` menjadi `market.authority`, satu-satunya key yang boleh `resolve_market`. **Resolusi masih manual dan tidak ada oracle; tim Predict sendiri menyebutnya celah #1.** | Kamu tidak perlu menulis AMM. Nilai tambah on-chain terbaik: **program resolver** (PDA sebagai authority lewat CPI `invoke_signed`) yang menyelesaikan market dari Pyth secara permissionless dan meneruskan creator fee ke pembuat market. |
| 6 | Bounty pm-AMM: **traction on-chain bobotnya paling berat** (user, trade, volume, fee), dan hadiahnya **investasi $1.000** + bantuan raise hingga $25k di Backable (bukan cash grant). Kit hackathon mengarahkan ke devnet + burner wallet. | Distribusi harus dirancang sejak hari pertama. Tanyakan hari ini apakah traction devnet dihitung (lihat §7). |
| 7 | Lanskap PM di Solana: DFlow (Kalshi yang di-tokenize), Jupiter Prediction API (Kalshi + Polymarket), World. Menurut Galaxy Q1 2026: volume PM mingguan di Solana memuncak > $10 juta (awal Feb), user mingguan ±10 ribu, pangsa < 0,2% volume PM global. | Ruang masih besar. Pemain besar mencantumkan market dari atas (top-down). **Long-tail dan market buatan user belum digarap.** |
| 8 | Ticker harga di halaman yang saya scrape hari ini menunjukkan SOL ≈ $57 (turun ~15% harian). | Volatilitas tinggi membuat minat ke market harga ("SOL balik ke $60 sebelum Selasa?") ikut tinggi. Pakai untuk seeding market pertama. |

---

## 1. Tahap 1: Bedah referensi

> Ref 1 = **Corpus** (grand champion Monad Metropolis). Ref 5–7 = tiga pemenang track Onchain Finance & Trading: **PIRY, Eros Markets, Agate** (sumber: monad.xyz/metropolis dan post @monad). Halaman proyek per link butuh login, jadi saya tidak bisa memastikan link mana untuk proyek mana; analisisnya tetap per proyek. Ref 2–4 berdasarkan deskripsi yang kamu berikan.

### Ref 1: Corpus (Monad Metropolis, juara umum, $25k + bounty Kuru)
- **Masalah/user:** compute (GPU) adalah input utama ekonomi AI, tapi belum punya harga terbuka yang bisa diperdagangkan. User: app/agent pembeli compute, pemilik compute, spekulan.
- **Mekanisme:** price feed compute via x402 (data berbayar lewat HTTP), kepemilikan compute yang di-tokenize (yield dari sewa), dan eksposur "perpetual". On-chain: token/market. Off-chain: pengumpulan harga. Detail publik hanya satu kalimat.
- **Kenapa menang:** timing narasi (harga sewa H100 naik ~40% YoY menurut a16z), underlying baru, satu stack utuh (feed → kepemilikan → yield → spekulasi), dan agent-native.
- **Celah:** kepercayaan oracle (siapa yang menerbitkan harga compute?), bootstrapping likuiditas untuk underlying baru, pembeli compute sebenarnya belum on-chain.
- **Pola reuse:** "buat besaran dunia nyata jadi tradable: feed dulu, market kemudian". Di Solana, pm-AMM bisa mem-bootstrap likuiditas market baru tanpa market maker.

### Ref 2: Atoma (Arbitrum × Robinhood, Juara 1)
- **Masalah/user:** pemegang USDC ingin yield di atas T-bill tanpa harus mengelola perps. User: penabung kripto, treasury.
- **Mekanisme:** strategi keeper off-chain di banyak perp DEX (long + short, funding + points), share vault on-chain berbasis NAV yang bisa diverifikasi, redeem kapan saja.
- **Kenapa menang:** benchmark yang jelas (vs T-bill, bank, fintech), UX satu tombol deposit, agregasi lintas venue, verifiability, timing RWA/Robinhood.
- **Celah:** funding bisa negatif; risiko counterparty dan bridge lintas venue; keeper terpusat; regulasi produk dana kolektif; yield dari points bersifat sementara.
- **Pola reuse:** "sembunyikan kompleksitas di balik satu tombol" + "bandingkan dengan TradFi". Di Solana: vault funding Phoenix, atau vault LP pm-AMM.

### Ref 3: Kurtosis Labs (Juara 2)
- **Masalah/user:** posisi bertumpuk (wrap, deposit, kolateral ulang) menyembunyikan risiko. User: asset manager, treasury DAO, institusi.
- **Mekanisme:** analitik off-chain berupa dekomposisi berlapis ("Russian Doll") dan monitoring terus-menerus; vault Horizon (on-chain) memilih investasi berdasarkan tanggal user butuh dana.
- **Kenapa menang:** pain institusional yang nyata, metafora kuat, visualisasi jelas, narasi akuntabilitas.
- **Celah:** kepercayaan pada metodologi rating, cakupan data, Horizon belum teruji, retail tidak terlayani.
- **Pola reuse:** label risiko yang transparan. Untuk PM: sumber resolusi, kedalaman likuiditas, dan aturan settlement ditampilkan eksplisit di tiap market.

### Ref 4: Chainwall (Juara 3)
- **Masalah/user:** operasi on-chain (treasury, agent) tidak punya kontrol kebijakan. User: tim treasury, protokol stablecoin, organisasi yang memberi akun ke agent.
- **Mekanisme:** smart account on-chain + registry policy + katalog aksi + spending limit + approval & timelock; CLI dan agent skill.
- **Kenapa menang:** zeitgeist keamanan pasca-hack, narasi keamanan agent, kualitas enterprise.
- **Celah:** onboarding rumit, UX menyusun policy, retail tidak terlayani.
- **Pola reuse:** **approval k-dari-n + timelock/dispute window** untuk resolusi market, atau batas risiko untuk agent trading.

### Ref 5: PIRY (pemenang track Finance; juga bounty MetaMask)
- **Masalah/user:** pembeli/penyewa GPU tidak bisa hedging harga sewa H100 tanpa risiko likuidasi. User: startup AI, pemilik GPU, spekulan.
- **Mekanisme:** klaim ber-cap yang full-collateral (payoff terbatas), kontrak mingguan, diperdagangkan di CLOB yang sudah ada (Kuru), settlement lewat Chainlink CRE. Live di testnet.
- **Kenapa menang:** tagline tajam *"a hedge that can't liquidate you"*, payoff terbatas mudah dipahami, scope kecil karena memakai infra yang ada, dieksekusi rapi.
- **Celah:** CLOB untuk underlying baru butuh market maker (orderbook tipis); kepercayaan pada sumber indeks; user nyatanya belum terbukti.
- **Pola reuse:** **outcome token = payoff ber-cap yang full-collateral.** Persis seperti token YES/NO di pm-AMM, dan pm-AMM menutup celah "CLOB tipis" dengan likuidasi AMM yang selalu ada.

### Ref 6: Eros Markets (pemenang track Finance)
- **Masalah/user:** trader event ingin memperdagangkan pergerakan probabilitas (long/short) dan keluar sebelum resolusi. User: trader PM aktif.
- **Mekanisme:** perps atas probabilitas event, settle ke 1/0 di akhir, dengan "intelligent oracle" (dibantu AI).
- **Kenapa menang:** menggabungkan dua kategori terpanas (perps × PM), desain market baru.
- **Celah:** gap risk ekstrem menjelang resolusi (lompat ke 0/1) membuat likuidasi brutal; kepercayaan pada oracle AI; risk engine kompleks.
- **Pola reuse:** "trading jalur probabilitas" **tanpa leverage**. Market berdurasi pendek di pm-AMM memberi rasa seperti perp dengan risiko ber-cap.

### Ref 7: Agate (pemenang track Finance)
- **Masalah/user:** belum ada harga GPU-hour on-chain yang terbuka. User: orang, app, dan agent yang ingin hedging atau membangun di atasnya.
- **Mekanisme:** publikasi indeks on-chain + market untuk memperdagangkannya.
- **Kenapa menang:** feed sebagai public good, ramah agent. **Tiga dari empat pemenang finance (termasuk juara umum) bertema harga compute**, jadi narasi yang tepat waktu ikut menentukan.
- **Celah:** sumber indeks terpusat, likuiditas.
- **Pola reuse:** feed terbuka sebagai primitif. Di Solana, Pyth sudah mencakup sebagian besar aset; diferensiasi ada di cara membuat market di atasnya.

> Sinyal tambahan dari halaman yang sama (bukan referensimu): pemenang track Consumer/Social Monad semuanya membungkus trading jadi game atau konten sosial. Rip Trade (kartu = trade leverage 5 detik), Chart Arena ("Clash Royale for perps"), Makeo ("TikTok for prediction games", main bersama teman).

### Pola pemenang

| Pola | Muncul di | Implikasi untuk ide Solana-mu |
|---|---|---|
| Membangun di atas venue/infra yang ada, bukan membuat ulang | PIRY (Kuru + Chainlink), Atoma (Hyperliquid, dll.), Corpus (x402) | Bangun di atas pm-AMM + Pyth, jangan membuat AMM sendiri |
| Payoff terbatas / tanpa likuidasi | PIRY, Atoma (delta-neutral) | Outcome token pm-AMM sudah ber-cap dan full-collateral sejak awal, jadikan selling point |
| Settlement/oracle otomatis | PIRY (CRE), Eros (intelligent oracle), juga juri World (Chainlink) | Resolver permissionless dari Pyth = nilai on-chain yang paling dicari |
| Tagline/metafora tajam yang langsung dipahami | PIRY ("can't liquidate you"), Atoma (vs T-bill), Kurtosis ("Russian Doll") | Siapkan satu kalimat yang langsung menjelaskan produk |
| Membuat hal baru jadi tradable | Corpus, PIRY, Agate | "Call di X" sebagai underlying baru |
| Perps × prediction hybrid | Eros, Corpus ("perpetual compute") | Market harga berdurasi pendek |
| Verifiability / angka on-chain | Atoma (NAV), Kurtosis, Chainwall | Dashboard traction live langsung dari chain |
| Agent sebagai user kelas satu | Corpus, Agate, Chainwall | Simpan untuk V2 |

---

## 2. Tahap 2: Ide (10)

| # | Nama | One-liner | Strategi | Tier | pm-AMM inti? |
|---|---|---|---|---|---|
| 1 | **Strike** | Resolver permissionless: market harga pm-AMM yang diselesaikan dari Pyth oleh siapa pun | C: celah resolusi manual pm-AMM + ketergantungan PIRY/Eros pada oracle off-chain atau AI | 1 | Ya |
| 2 | **Pact** | Taruhan antar teman di bet vault pm-AMM, diputuskan voting k-dari-n + masa sanggah | B: policy/approval/timelock Chainwall dipindah ke resolusi taruhan grup | 1 | Ya (bet vault) |
| 3 | **Liq Shield** | Baca posisi Phoenix, beli hedge binary ber-cap di pm-AMM dalam satu klik | A: PIRY (hedge tanpa likuidasi) + Kurtosis (visibilitas risiko) + Atoma (hedging) | 1 | Ya + Phoenix |
| 4 | **Phoenix Risk X-ray** | Dekomposisi risiko posisi Phoenix Perps (kolateral, komposisi mark price, ADL) | B: Kurtosis diterapkan ke posisi perps | 1 | Tidak |
| 5 | **Receipts** | Ubah setiap call harga di X jadi market pm-AMM; caller dapat fee, Pyth yang menyelesaikan | C: call di X tanpa akuntabilitas + market long-tail tanpa market maker (celah PIRY/Eros); memakai Strike | 2 | Ya |
| 6 | **Ticks** | Market naik/turun per jam di pm-AMM, diselesaikan Pyth, satu tap tanpa wallet | A: PIRY (kontrak periodik ber-cap) + Eros (trading jalur probabilitas) | 2 | Ya |
| 7 | **Theta Vault** | Vault LP yang menjadi market creator, mengumpulkan creator fee di banyak market | B: Atoma, dari vault funding ke vault LP pm-AMM | 2 | Ya |
| 8 | **Market Factory Agent** | AI agent membuat market dari berita, resolusi optimistis dengan dispute | B: "intelligent oracle" Eros + agent-native Corpus | 3 | Ya |
| 9 | **Compute Index Markets** | Feed indeks GPU-hour di Solana + market pm-AMM di atasnya | B: Corpus/Agate/PIRY dipindah ke Solana | 3 | Ya |
| 10 | **Probability Perps** | Perps atas probabilitas event dengan harga pm-AMM sebagai indeks | B: Eros dipindah ke Solana | 3 | Ya (indeks) |

Sebaran tier: T1 = 4, T2 = 3, T3 = 3. Ide dengan pm-AMM inti: 9.

---

## 3. Tahap 3: Validasi adopsi (filter utama)

| # | Persona & frekuensi | Perilaku yang SUDAH ada | 100 user pertama | Hook retensi | Friksi (lihat → tx pertama) | Keyakinan & asumsi | Verdict |
|---|---|---|---|---|---|---|---|
| 1 Strike | Builder pm-AMM dan pembuat market (puluhan orang) | Pembuat market saat ini resolve manual | Telegram PREDICTSpark, PR ke repo pm-AMM | Dipakai oleh app lain (B2B) | n/a (developer) | Rendah untuk "banyak user" | **Gugur sebagai produk; dipakai sebagai komponen #5/#6** |
| 2 Pact | Grup teman 5–20 orang (mahasiswa, komunitas bola/esports) di WA/Telegram; mingguan | Taruhan informal ("yang kalah traktir"), transfer manual, sering ribut soal siapa yang menang | Link di grup Telegram/WA + burner; komunitas kampus | Event mingguan (liga), dinamika sosial | 2 tap (buka link → pilih sisi) | Sedang. Asumsi: grup mau main dengan token test; voting tidak memicu drama. **Risiko regulasi tinggi** | **Lolos (bersyarat)** |
| 3 Liq Shield | Trader perps berleverage di Phoenix/Jupiter/Drift; harian | Pasang stop-loss; opsi put yang likuid di Solana belum ada [perlu cek] | Discord Phoenix, komunitas trader | Hanya saat punya posisi | 4–6 klik + harus punya posisi di mainnet | Rendah–sedang. Likuidasi itu path-dependent, sedangkan binary terminal hanya hedge kasar; strike ladder tipis | **Gugur; jadi fitur V2** |
| 4 Risk X-ray | Trader Phoenix Perps (basis user masih baru) [perlu cek] | Cek harga likuidasi di UI Phoenix | Komunitas Phoenix | Rendah | 1 (paste address) | Rendah. Ellipsis sudah punya `perps-observatory` | **Gugur** |
| 5 Receipts | (a) **Caller**: micro-KOL CT / admin channel Telegram (1k–50k follower), posting call harga setiap hari. (b) **Follower**: retail yang membaca call setiap hari | Call diposting setiap hari; follower copy manual; budaya "receipts" (screenshot call lama); tantangan "yang salah hapus akun" | Caller menyebar link market mereka sendiri karena **dapat 1% volume**; feed market dari house; grup Telegram. Target: 10 caller × 10 follower | Call baru setiap hari, rekor caller, saldo fee, notifikasi hasil | 2 tap via burner (otomatis terisi dana); Blink: 1 tap + sign | Sedang. Asumsi: (i) ≥5 caller mau membuat market dalam 48 jam; (ii) follower mau bet dengan token test; (iii) Blink devnet bisa dirender | **Lolos (utama)** |
| 6 Ticks | Retail kripto mobile yang suka market "BTC up/down" jangka pendek | Format up/down populer; World meluncur dengan market BTC up/down | Grup Telegram, X, komunitas hackathon; market house selalu tersedia | Market baru tiap jam, streak, leaderboard | 1–2 tap | Sedang–tinggi untuk traction devnet; **rendah untuk diferensiasi** (World sudah punya) | **Lolos (cadangan)** |
| 7 Theta Vault | Pencari yield / LP | LP di DeFi, tapi LP prediction market rugi ke informed flow | Lemah | Yield | 3 klik | Rendah. Butuh volume dulu; ekspektasi ekonomi LP negatif | **Gugur; V2 Receipts** |
| 8 Factory Agent | Trader PM yang ingin market baru | Request market di Polymarket/World | Bot di X | Mengikuti berita | 2 | Rendah. Resolusi AI belum dipercaya; World sudah punya 150 ribu+ market | **Gugur** |
| 9 Compute Index | Startup AI yang ingin hedging biaya GPU | Mereka belum on-chain, apalagi di Solana | Tidak jelas | — | — | Rendah. Oracle diterbitkan sendiri, meniru pemenang Monad | **Gugur** |
| 10 Prob. Perps | Trader PM yang ingin leverage | Permintaan leverage di PM memang ada (Galaxy, Jan 2026) | — | — | — | Feasibility ≈ 0 dalam 3 hari (risk engine, likuidasi, gap risk) | **Gugur (scope)** |

---

## 4. Tahap 4: Sponsor fit (ide yang lolos)

### Receipts

| Sponsor/juri | Integrasi spesifik | Nilai untuk user | Uji kejujuran |
|---|---|---|---|
| **PREDICTSpark pm-AMM** | Setiap call = satu market pm-AMM. Program resolver menjadi `market.authority` (PDA, lewat CPI `invoke_signed`) dan meneruskan creator fee (1% volume) ke caller | Tanpa pm-AMM, produk ini tidak ada | **INTI** |
| Pyth | `resolve_call` permissionless memverifikasi `PriceUpdateV2` pada `end_ts` (update historis dari Hermes) | Hasil bisa dipercaya tanpa harus mempercayai kita | **KEEP** |
| Helius | RPC aplikasi + webhook yang mengindeks transaksi pm-AMM/resolver ke Supabase: leaderboard, rekor caller, dashboard traction | Rekor dan leaderboard jadi alasan kembali; sekaligus bukti traction untuk juri | **KEEP** |
| OrbitFlare | RPC untuk keeper (create/resolve) dan fallback | Market selalu ter-resolve tepat waktu | **KEEP (infra)**. Paket gratis hanya 7 hari sejak hackathon mulai |
| **Solflare** | Deeplink `ul/v1/browse` ("Buka di Solflare") untuk user HP yang datang dari X/Telegram; connect lewat Wallet Standard; "pindahkan saldo burner ke Solflare" | User mobile bisa sign di in-app browser; burner berubah jadi akun self-custody | **KEEP** (MVP: deeplink; sweep jika ada waktu). Blinks di Solflare [perlu cek] |
| **Phoenix** | V1: badge "caller sedang long SOL 3x di Phoenix" (baca posisi lewat Rise SDK). V2: resolusi call untuk aset yang hanya ada di Phoenix (pre-IPO, saham) memakai mark price lewat CPI view `phoenix-rise` | Akuntabilitas caller (skin in the game); aset baru | **MVP: jangan dipaksakan.** Badge hanya jika waktu tersisa; selain itu cukup sebagai roadmap |
| World (world.xyz) | Tidak ada SDK publik yang saya temukan [perlu cek "MoonX SDK"] | — | **Tidak ada integrasi. Cukup pitch, jangan dikarang** |
| World ID (world.org) | Anti-sybil untuk caller | Butuh verifikasi Orb: friksi yang membunuh traction; juga bukan juri yang dimaksud | **DROP (tempelan)** |

**Strategi traction pm-AMM (Receipts):**
1. **Seeding:** 2–3 wallet house klaim faucet (1.000 mUSDC/jam/wallet) dan seed 100–200 mUSDC per market. Jalankan market bergulir per jam untuk SOL/BTC/ETH di strike ATM ±1% (3–6 market live setiap saat), plus market "momen" yang sesuai kondisi pasar sekarang: *"SOL ≥ $60 pada Selasa 8 Des 20:00 UTC?"*.
2. **Caller:** rekrut 5–10 caller (teman dengan audiens, klub kripto kampus, micro-KOL CT Indonesia). Kirim link create yang sudah terisi; jelaskan bahwa mereka **mendapat 1% volume** sebagai creator fee.
3. **Distribusi:** grup Telegram komunitas Solana Indonesia dan kampus, Discord hackathon, thread X dengan link/Blink, Telegram PREDICTSpark (builder saling mencoba app, ini sah).
4. **Friksi nol:** burner otomatis terisi dana, trade pertama dalam 2 tap. **Gotcha:** membuat market butuh sekitar 0,05 SOL rent, sedangkan burner hanya punya 0,02 SOL. Atasi dengan relayer yang membayar fee/rent, atau tetes SOL dari faucet.
5. **Loop viral:** setelah resolusi, tampilkan share card "I called it" / "Receipts: X was wrong", yang mengundang pengunjung baru.
6. **Bukti:** dashboard traction live dari chain (unique wallet, trade, volume, fee ke DAO dan creator). Pisahkan wallet burner dari wallet yang di-connect supaya juri tidak curiga sybil.
7. **Ditanyakan hari ini** (Telegram t.me/sparkdotfun/4496 atau @mathis_btc): apakah traction devnet dihitung? Kalau mainnet diwajibkan, buka 2–3 market mainnet dengan likuiditas ±$20 hanya untuk demonstrasi (lihat risiko regulasi).
8. **Target (asumsi, bukan janji):** 100+ unique wallet, 1.000+ trade, 50k+ mUSDC volume sampai deadline.

**Pitch satu kalimat per juri (Receipts):**
- **World:** "World lists markets top-down; Receipts turns every call on Crypto Twitter into a market bottom-up, liquid from minute zero on the pm-AMM and settled permissionlessly by Pyth, a creator layer for the long tail."
- **Phoenix:** "Every CT price call is a leveraged perp trade in disguise; Receipts lets followers back or fade it with capped risk, and shows next whether the caller is actually positioned on Phoenix."
- **Solflare:** "Users arrive from X or Telegram on their phone: one tap opens Receipts inside Solflare, every trade is one signature, and burner winnings sweep into Solflare, turning a curious visitor into a self-custody user."

### Ticks (cadangan)
- Sponsor: pm-AMM (inti), Pyth, Helius, OrbitFlare, Solflare (deeplink mobile). Phoenix: tidak natural di MVP, jadi buang. World: produk ini bersaing langsung dengan format market World, jadi framing-nya "open, permissionless, mesin AMM".
- Traction: identik dengan Receipts poin 1, 4, 5, 6 (market house per jam = traction tanpa harus merekrut caller).
- Pitch: World: "Up/down markets that anyone can list and anyone can settle, on an open AMM." Phoenix: "A no-liquidation on-ramp for users who are not ready for perps." Solflare: "Two taps from a Telegram link to a trade inside Solflare mobile."

### Pact
- Sponsor: pm-AMM bet vault (inti; resolusi oleh program PDA k-dari-n), Solflare (deeplink, karena grup ada di HP), Helius (riwayat pact). Phoenix/World: tidak natural.
- Traction: 10 grup × 5 orang. Volume per pact kecil, jadi traction volume lebih lemah dari Receipts.
- Pitch: World: "Private markets between friends, the one thing a public venue can't list." Phoenix: tidak relevan, jujur saja. Solflare: "Group bets that open and settle inside Solflare mobile."

---

## 5. Tahap 5: Detail ide yang lolos

### 5.1 Receipts (ide utama)

1. **Nama + one-liner:** Receipts: ubah setiap call harga di X jadi market pm-AMM; caller dapat fee, Pyth yang menyelesaikan.
2. **Strategi C** (celah), mengambil dari:
   - PIRY: payoff ber-cap, full-collateral, settlement otomatis
   - Eros: trading jalur probabilitas selama event berjalan
   - Chainwall: aturan settlement eksplisit dan bisa diaudit
   - Atoma: angka on-chain yang bisa diverifikasi
   - Celah utama: call di X tidak punya akuntabilitas, dan CLOB untuk market long-tail tidak punya market maker
3. **Masalah & user:** setiap hari ribuan call harga di CT dan Telegram tanpa akuntabilitas. Follower ikut membeli tanpa tahu rekor caller, dan caller yang jujur tidak bisa memonetisasi keyakinannya secara transparan. User: caller (micro-KOL, admin channel) dan follower (retail yang membaca call setiap hari).
4. **Kenapa Solana (spesifik):**
   - **Blinks/Actions**: transaksi bisa menempel langsung di tempat call dibuat (X). Standar ini hanya ada di Solana.
   - **pm-AMM hanya ada di Solana.**
   - **Pyth pull oracle + update historis Hermes**: resolusi permissionless murah pada timestamp tepat.
   - Fee per transaksi sepersekian sen, jadi bet $1 masuk akal.
   - Slot ±400 ms: market per jam terasa live.
   - Phantom/Solflare mobile in-app browser untuk distribusi dari HP.
5. **Arsitektur (Tier 2):**
   - **On-chain (sudah ada):** program pm-AMM `GV1FM…N16y` untuk market, swap, LP, claim.
   - **On-chain (baru): program Anchor `receipts_resolver`**
     - Accounts:
       - `Config`: admin, treasury, `fee_split_bps`, `max_publish_delay`
       - `Call` PDA `["call", pm_market]`: caller, pm_market, `feed_id [u8;32]`, target (i64 + expo), direction Above/Below, `end_ts`, status
       - `CallerAuthority` PDA `["caller", caller]`: menjadi `market.authority` dan memegang ATA USDC tempat creator fee masuk
     - Instruksi:
       - `create_call(market_id, feed_id, target, expo, direction, end_ts, name)`: CPI `initialize_market` dengan PDA sebagai signer (`invoke_signed`), lalu menyimpan `Call`. Di sisi client, `deposit_liquidity` dari wallet caller ditambahkan di transaksi yang sama.
       - `resolve_call()`: **permissionless**. Menerima `PriceUpdateV2`, lalu memeriksa owner = Pyth receiver, `feed_id` cocok, `publish_time ∈ [end_ts, end_ts + max_publish_delay]`, verifikasi Full. Hasilnya dibandingkan dengan target, kemudian CPI `resolve_market` dengan signer PDA.
       - `withdraw_creator_fees()`: memindahkan saldo dari ATA PDA ke caller (dikurangi bagian treasury).
   - **Off-chain:**
     - Next.js di Vercel: UI + endpoint Solana Actions (`/actions.json`, `/api/actions/call/[market]`)
     - Keeper (Vercel Cron atau GitHub Actions, tiap 5–15 menit): membuat call house dan me-resolve market yang sudah lewat (ambil update Hermes pada `end_ts`, lalu post + resolve dalam satu transaksi)
     - Webhook Helius → Supabase untuk leaderboard, rekor, dan dashboard traction
   - **Pihak ketiga & sponsor:** pm-AMM SDK + burner kit, Pyth (Hermes + receiver), Helius, OrbitFlare, Solflare deeplink, Dialect dial.to untuk render Blink [perlu cek devnet].
6. **Tech stack:**
   - Rust/Anchor: `declare_program!` dari IDL pm-AMM, `pyth-solana-receiver-sdk`
   - Test: LiteSVM atau Bankrun dengan `.so` pm-AMM hasil `solana program dump` dari devnet
   - Frontend: Next.js 15 + TypeScript + Tailwind, `@pm-amm/sdk`, `@solana/web3.js` (pastikan satu salinan saja), `@solana/actions`, `@pythnetwork/hermes-client`, `@pythnetwork/pyth-solana-receiver`
   - Backend ringan: Supabase, Vercel Cron
7. **Scope bertahap:**
   - **MVP (sampai Selasa):**
     - Program resolver di devnet (create, resolve, withdraw fee)
     - Feed call (house + user)
     - Halaman call: target vs grafik harga Pyth live, odds, beli YES/NO $1/$5/$20 lewat burner
     - Form buat call, tombol Resolve, Claim
     - Profil caller (fee yang terkumpul, rekor)
     - Endpoint Blink + share card
     - Keeper market house per jam
     - Halaman traction
   - **V1:**
     - Tautkan handle X ke wallet caller (signed message)
     - Leaderboard kalibrasi caller
     - Bot Telegram yang memposting call dan hasil
     - Sweep burner ke Solflare
     - Badge posisi Phoenix lewat Rise SDK
     - Mainnet dengan geofencing
   - **V2:**
     - Resolusi pakai mark price Phoenix untuk aset khusus Phoenix (CPI view)
     - Theta Vault: follower mendanai likuiditas caller
     - Oracle kedua dan dispute window
     - Solana Mobile dApp Store
     - Call non-harga dengan resolusi optimistis
8. **Skrip demo (≈3 menit):**
   - **0:00–0:15, hook:** "CT bikin ribuan call harga per hari, tanpa satu pun receipt." Tampilkan call bergaya tweet.
   - **0:15–0:45, buat call:** caller mengetik "SOL ≥ $60 by Tue 20:00 UTC" dan seed 50 mUSDC. Satu transaksi berisi CPI `initialize_market` dengan PDA sebagai authority + `deposit_liquidity`. Buka di explorer.
   - **0:45–1:15, sisi follower (di HP):** dari link Blink → "Buka di Solflare" → beli NO $5 → odds bergerak di kurva pm-AMM. Tunjukkan 1% fee masuk ke vault caller.
   - **1:15–1:45, kenapa pm-AMM:** grafik V(P) dan peluruhan √(T−t). Bandingkan ekonomi caller-sebagai-LP dengan LMSR/CPMM/orderbook.
   - **1:45–2:15, resolusi:** market house 1 jam yang sudah berakhir. Siapa pun menekan Resolve → update Hermes pada `end_ts` + CPI resolve dalam satu transaksi. Pemenang claim 1 mUSDC per token.
   - **2:15–2:40, traction:** dashboard live (wallet, trade, volume, fee) dari webhook Helius + leaderboard caller.
   - **2:40–3:00, roadmap:** Phoenix (badge, lalu resolusi mark price), mainnet, Theta Vault. Kredit untuk Helius dan OrbitFlare.
9. **Risiko + mitigasi:**
   - **CPI dengan authority PDA ditolak pm-AMM** (misalnya constraint pada `creator_usdc`/ATA PDA). Mitigasi: **spike 2 jam di Hari 0**. Fallback: wallet house sebagai authority + keeper off-chain yang resolve dari Pyth, diberi label jujur "v0 terpusat".
   - **Pyth receiver atau update historis tidak tersedia di devnet** [perlu cek]. Fallback: pakai update pertama dengan `publish_time ≥ end_ts` dalam N menit, atau Switchboard.
   - **Blink devnet tidak ter-unfurl di X.** Fallback: link dial.to + halaman share sendiri dengan burner.
   - **RPC 429.** Mitigasi: Helius/OrbitFlare dan baca data secara batch.
   - **SlippageExceeded (6007).** Mitigasi: pakai `quoteSwap` dari `pm-amm-helpers.ts`, dan buat ATA YES+NO sebelum swap.
   - **Sybil dari burner.** Mitigasi: laporkan metrik terpisah dan sertakan metodologi.
   - **Manipulasi:** caller bisa trading melawan call-nya sendiri. Mitigasi: posisi caller ditampilkan publik dari chain (swap langsung ke pm-AMM tidak bisa diblokir).
   - **Konten:** jangan membuat market atas nama orang lain; call dibuat dari wallet caller sendiri atau diberi label "community market".
   - **Regulasi:** market uang asli atas harga = binary option/derivatif (CFTC di AS; di Indonesia derivatif diatur OJK/Bappebti dan perjudian dilarang KUHP). **Hackathon cukup di devnet.** Mainnet butuh geofencing dan nasihat hukum sebelum dipasarkan.
   - **Pesaing:** World bisa meniru. Moat: lapisan kreator + permissionless + open source.
10. **Potensi setelah hackathon:** revenue = bagian treasury dari creator fee (misalnya 20% dari 1%) + alat premium untuk caller (analitik, auto-post). Jalur pendanaan: Spark/Backable (hadiah bounty). Potensi startup sedang; penghambat utamanya regulasi uang asli.

### 5.2 Ticks (cadangan, subset dari kode Receipts)

1. **Ticks:** market naik/turun per jam di pm-AMM, diselesaikan Pyth, satu tap tanpa wallet.
2. **Strategi A:** PIRY (kontrak periodik ber-cap + settlement otomatis) + Eros (trading probabilitas selama berjalan).
3. **Masalah & user:** retail ingin eksposur arah jangka pendek tanpa risiko likuidasi; perps menakutkan bagi pemula.
4. **Solana:** slot 400 ms, trade $1 murah, Pyth pull, pm-AMM. Strike ATM di 50% cocok dengan seed default pm-AMM.
5. **Arsitektur (Tier 2):** program resolver yang sama, keeper per jam, Next.js + burner, indexer Helius.
6. **Stack:** sama dengan Receipts.
7. **Scope:**
   - MVP: market per jam SOL/BTC/ETH (strike = harga saat market dibuka), streak, leaderboard.
   - V1: market 15 menit, bot Telegram, Solflare.
   - V2: LP house yang di-hedge lewat Phoenix, mainnet.
8. **Demo:** buka situs → 1 tap beli UP → grafik Pyth bergerak → resolve → claim → leaderboard → angka traction.
9. **Risiko:** "me-too" terhadap World (kebaruan rendah); ekonomi LP house (LVR); regulasi binary option.
10. **Potensi:** rendah–sedang karena bersaing langsung dengan World.

### 5.3 Pact

1. **Pact:** taruhan antar teman di bet vault pm-AMM, diputuskan voting k-dari-n + masa sanggah.
2. **Strategi B:** Chainwall (registry policy, approval, timelock) diterapkan ke resolusi taruhan grup.
3. **Masalah & user:** taruhan antar teman tidak punya escrow, sering ribut, dan pembayaran terlupa. User: grup teman dan komunitas.
4. **Solana:** link/Blink di Telegram, biaya murah, burner, bet vault yang hanya ada di pm-AMM Solana.
5. **Arsitektur (Tier 1, +bot = Tier 2):** program `pact_resolver` sebagai authority bet vault (pola PDA yang sama; CPI `resolveBetVault` [perlu cek]): voting k-dari-n dari juri yang ditunjuk + dispute window, allowlist ≤8 key.
6. **Stack:** sama.
7. **Scope:**
   - MVP: buat pact → commit stake → launch → voting → masa sanggah → settle → claim.
   - V1: Telegram Mini App/bot.
   - V2: liga berulang, reputasi.
8. **Demo:** grup 3 orang di HP, satu pact dari awal sampai claim.
9. **Risiko:** **hukum perjudian (Indonesia: KUHP; banyak yurisdiksi lain) tinggi**; kolusi saat voting; volume per pact kecil sehingga lemah untuk bounty.
10. **Potensi:** app sosial; monetisasi dari creator fee; berat secara regulasi.

---

## 6. Tahap 6: Skoring & rekomendasi

Skor 1–10. Feasibility dinilai untuk **±3,5 hari solo**, dan Risiko terbalik (makin tinggi = makin aman).

| Ide | Tier | User nyata | Feasibility solo | Alasan Solana | Potensi adopsi | Sponsor fit | Kebaruan | Risiko (terbalik) | **Total /70** |
|---|---|---|---|---|---|---|---|---|---|
| **5 Receipts** | 2 | 8 | 6 | 9 | 7 | 8 | 8 | 5 | **51** |
| 6 Ticks | 2 | 7 | 8 | 7 | 6 | 7 | 4 | 6 | **45** |
| 1 Strike | 1 | 4 | 8 | 7 | 3 | 7 | 6 | 8 | **43** |
| 2 Pact | 1 | 7 | 6 | 7 | 6 | 6 | 6 | 4 | **42** |
| 3 Liq Shield | 1 | 6 | 4 | 6 | 4 | 8 | 7 | 4 | **39** |
| 4 Risk X-ray | 1 | 4 | 7 | 5 | 3 | 6 | 4 | 8 | **37** |
| 7 Theta Vault | 2 | 3 | 4 | 6 | 3 | 7 | 7 | 3 | **33** |
| 10 Prob. Perps | 3 | 6 | 1 | 6 | 4 | 7 | 7 | 2 | **33** |
| 8 Factory Agent | 3 | 5 | 3 | 5 | 5 | 6 | 5 | 3 | **32** |
| 9 Compute Index | 3 | 3 | 3 | 4 | 2 | 5 | 6 | 3 | **26** |

### Rekomendasi

**Utama: Receipts** (dengan Strike sebagai komponen on-chain dan market house ala Ticks sebagai mesin traction).
- Satu wedge yang jelas, sesuai saran panitia: *call harga di X jadi market*.
- Argumen "kenapa pm-AMM" paling kuat. Call harga = skor Gaussian (harga − target), kasus buku teks di paper pm-AMM. pm-AMM dinamis meluruhkan likuiditas sebesar √(T−t), sehingga caller-LP secara ekspektasi menyisakan ±setengah modal, bukan ±nol. Creator fee 50% dari fee menjadi insentif kreator bawaan.
- Pm-AMM juga **kurang cocok** untuk event lompatan sekali jadi, sehingga MVP sengaja dibatasi ke call harga. Ini menunjukkan pemahaman teknologinya, poin penilaian bounty.
- Alasan Solana paling spesifik: Blinks di X, Pyth pull, pm-AMM.
- Mekanisme distribusi sudah terpasang di produknya: caller menyebar link sendiri karena dibayar.
- Sebagai builder Rust yang mahir, program resolver adalah kontribusi on-chain yang nyata, bukan sekadar frontend.

**Cadangan: Ticks.** Ini subset ketat dari kode Receipts, jadi tidak ada kerja yang terbuang. **Pemicu pindah:** jika sampai **Senin 7 Des pukul 14:00 WIB** alur create call atau Blink belum jalan, rilis sebagai Ticks (market house per jam) dan ubah pitch-nya.

**Hadiah yang realistis dikejar:**
- **Bounty PREDICTSpark pm-AMM.** Peluang paling realistis jika ada traction nyata. Ingat hadiahnya investasi $1.000 + bantuan raise, bukan uang tunai.
- **Main track top-6.** Kompetitif (184+ submission). Peluangnya nyata jika demo live, ada angka traction, dan eksekusinya bersih. Perkiraan kasar saya 10–20%; ini tebakan, bukan data.
- Helius/OrbitFlare tidak menilai apa pun, cukup dikreditkan.

### Roadmap eksekusi Receipts

Deadline Rabu 9 Des 04:00 WIB. Target submit pertama **Selasa 8 Des pukul 22:00 WIB**; edit masih boleh sampai ditutup, jadi angka traction diperbarui menjelang deadline.

| Kapan | Milestone | Task | Jam |
|---|---|---|---|
| **Sab 5 Des (sisa hari)** | M0: setup + spike GO/NO-GO | • Klaim Helius (Telegram @bradyowen) dan OrbitFlare (tiket Discord) • Gabung Telegram PREDICTSpark, tanya: traction devnet dihitung? CPI dengan authority PDA aman? • Jalankan quickstart pm-AMM, `solana program dump` pm-AMM • **Spike:** di LiteSVM, CPI `initialize_market` dengan PDA signer → `deposit_liquidity` → `swap` (dengan `creator_usdc` = ATA PDA) → `resolve_market` via CPI. Lulus = jalur trustless; gagal = fallback v0 | 4 |
| **Min 6 Des** | M1: resolver + kerangka app | • `receipts_resolver` lengkap: verifikasi `PriceUpdateV2` dan window waktu, `withdraw_creator_fees`, test, deploy ke devnet • Next.js + burner kit + feed + halaman call (beli/jual pakai `quoteSwap`) di devnet | 9 |
| **Sen 7 Des** | M2: produk utuh + **soft launch** | • Form buat call (dengan relayer untuk rent), tombol Resolve, Claim, profil caller • Keeper cron (market house + auto-resolve) • Webhook Helius → Supabase → halaman traction + leaderboard • Endpoint Blink + share card • **Siang: sebar ke komunitas dan caller**, kumpulkan feedback, perbaiki | 9 |
| **Sel 8 Des** | M3: polish + submit | • Deeplink Solflare (+ sweep jika sempat) • Polish UI dan state error • README + rekam demo 3 menit • Screenshot angka traction • **Submit 22:00 WIB** | 7 |
| **Rab 9 Des 00:00–03:30 WIB** | Buffer | Perbarui angka traction di submission | — |

Total ±29 jam. **Daftar yang dipotong jika telat (urutan):**
1. Sweep Solflare dan badge Phoenix
2. Blink: cukup link share + burner
3. Supabase: baca langsung dari chain
4. Keeper cron: diganti skrip manual

**Wajib tetap ada:** program resolver, loop trade satu tap, dan user nyata.

### Draf submission (bahasa Inggris, untuk juri internasional)

- **Judul:** Receipts: every CT price call becomes a pm-AMM market
- **Deskripsi 3 kalimat:** Crypto Twitter makes thousands of price calls a day with zero accountability; Receipts turns any call into a live prediction market on Solana in one transaction, where followers back or fade it from a Blink and the caller earns the creator half of the trading fees. Markets run on PREDICTSpark's pm-AMM, whose time-decaying liquidity is built for price-target outcomes, and settle permissionlessly from Pyth prices through our open-source resolver program. Built during the hackathon: the resolver program, the app with one-tap burner wallets, Blinks, an auto-market keeper and a live on-chain traction dashboard.

### Struktur README

1. One-liner, link demo live, video
2. Problem & users
3. How it works (diagram: Call → pm-AMM market → trades → Pyth resolve → claim)
4. **Why the pm-AMM** (vs order book, LMSR, constant-product, parimutuel; plus batasannya dan kenapa MVP dibatasi ke call harga)
5. Why Solana
6. Architecture: program, account, instruksi, PDA; komponen off-chain
7. **Traction:** angka live, cara mengukur, metodologi (burner vs wallet yang di-connect)
8. **Sponsor & partner integrations**, dengan status jujur per item dan lokasi di kode:
   - PREDICTSpark pm-AMM
   - Pyth
   - Helius (RPC + webhook)
   - OrbitFlare (RPC keeper)
   - Solflare (deeplink/sweep)
   - Phoenix (sudah diimplementasikan atau roadmap)
9. **Built during the hackathon vs open source yang dipakai** (disclosure)
10. Program ID devnet, cara menjalankan lokal, deploy
11. Security & limitations: aturan resolusi, window publish time, belum diaudit
12. Roadmap
13. Lisensi

---

## 7. Asumsi yang harus diuji HARI INI

- [ ] PREDICTSpark: apakah traction **devnet** dihitung untuk bounty? Kalau tidak, berapa minimal di mainnet?
- [ ] pm-AMM menerima PDA sebagai `authority` lewat CPI, dan `creator_usdc` boleh berupa ATA milik PDA (spike).
- [ ] Program Pyth Solana Receiver ada di devnet, dan Hermes menyediakan update historis per timestamp.
- [ ] Blink devnet bisa dirender (dial.to dengan parameter cluster).
- [ ] Solflare: dukungan devnet dan Blinks.
- [ ] Rent `initialize_market` (±0,05 SOL): siapa yang membayar untuk caller yang memakai burner?

## Sumber

- hackathons.solana.com/hackathons/perps-and-prediction-markets
- predict-pm-amm.dev
- predict-pm-amm.dev/hackathon.md
- github.com/sparkfun-labs/pm-amm (doc/api-reference.md)
- monad.xyz/metropolis
- x.com/monad/status/2120551113610953111
- docs.phoenix.trade/sdk/rise
- github.com/ellipsis-labs/rise-public
- docs.bitquery.io (Phoenix Perpetuals API)
- beincrypto.com (World di Phantom, 1 Jul 2026)
- crypto-economy.com via cryptonews.net (World 1 juta user, 10 Sep 2026)
- crypto.news (Solflare bunker mode, 3 Nov 2026)
- docs.solflare.com (deeplinks)
- galaxy.com (Solana Q1 2026)
- world.org (World ID Verify, IDKit)
