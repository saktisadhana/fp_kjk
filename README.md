# Signal Arena

Kuis 8 pemain untuk sampling, kuantisasi, PCM encoding, µ-law, dan delta modulation.
Laptop jadi server sekaligus layar proyektor; pemain menjawab dari HP lewat Wi-Fi yang sama.

## Menjalankan dari awal

### 1. Siapkan laptop

- Pasang Node.js **22.13 atau lebih baru** dari https://nodejs.org/. Node.js sudah menyertakan npm; tidak perlu memasang database terpisah.
- Buka terminal di folder proyek, yaitu folder yang berisi `package.json`. Contoh di PowerShell, ganti path sesuai lokasi proyek:

```powershell
cd "C:/path/to/reveal_jarkom"
node --version
npm --version
npm install
npm start
```

Tunggu sampai terminal mencetak **Signal Arena siap**. Biarkan terminal tetap terbuka selama permainan. Buka `http://localhost:3000/host` di browser laptop. Untuk berhenti, tekan **Ctrl+C** di terminal. Setelah mengubah kode server, hentikan lalu jalankan `npm start` lagi; refresh browser saja tidak memuat ulang backend.

### 2. Hubungkan HP

1. Sambungkan laptop dan semua HP ke Wi-Fi yang sama. Alternatif yang lebih mudah dikontrol: aktifkan **Mobile hotspot** laptop, lalu sambungkan semua HP ke hotspot itu.
2. Buka lobi di laptop. HP memindai **QR pemain** atau mengetik alamat **HP pemain** yang dicetak terminal.
3. Di HP, isi nama panggilan lalu tekan **Gabung ke kursi**. Kode arena terisi otomatis. Karakter dan nama harus muncul di laptop, dan HP menampilkan **Tunggu host mulai, ya!**
4. Pilih set soal dari laptop atau remote operator, lalu tekan **Mulai permainan**.

**Jangan buka `localhost` atau `127.0.0.1` dari HP.** Alamat itu menunjuk HP sendiri, bukan laptop. Gunakan IPv4 laptop, misalnya `http://192.168.137.1:3000/join`. Tidak perlu tunnel atau internet untuk bermain; semua aset dan Socket.IO disajikan server lokal setelah dependensi terpasang.

| Perangkat | Alamat | Fungsi |
|---|---|---|
| Laptop host | `http://localhost:3000/host` | Layar permainan dan kontrol host; `F` untuk layar penuh. |
| Proyektor lain | `http://<ip-laptop>:3000/screen` | Layar baca-saja. |
| HP pemain | `http://<ip-laptop>:3000/join` | Sama dengan QR di lobi. |
| HP operator | QR **Remote HP** dari laptop | Remote khusus, bukan QR pemain. |

Kontrol host tersedia dari laptop itu sendiri atau HP operator yang sudah dipasangkan.
`/host` dari perangkat lain dialihkan ke `/screen`.

Kalau QR memilih adaptor yang salah, tentukan IP LAN laptop:

```powershell
$env:HOST_IP = "192.168.137.1"; npm start
```

Port default `3000`, bisa diganti melalui `PORT`. Server mendengarkan pada `0.0.0.0`, supaya bisa diakses dari LAN. Deteksi alamat memprioritaskan hotspot/Wi-Fi fisik dan menghindari VirtualBox, WSL, VPN, serta adaptor virtual yang dikenali. Jika ada beberapa koneksi fisik, gunakan `HOST_IP` untuk memilih jaringan HP secara eksplisit. Alamat QR ditetapkan saat server mulai; **restart server setelah pindah Wi-Fi/hotspot**.

## Mengecek koneksi dan mengatasi masalah

Jalankan ini dari terminal kedua di folder proyek:

```powershell
npm run test:connection
```

Tes membuka **server sementara dengan database terpisah dan port kosong**, lalu memeriksa HTTP/aset lewat IPv4 LAN, alamat QR, WebSocket, fallback polling, pemain masuk, reconnect ke kursi yang sama, serta sinkronisasi set. Sesi permainan di port 3000 tidak diubah. Hasil sukses berakhir dengan **CONNECTION OK**. Tes dari laptop ini belum membuktikan HP lain bisa melewati firewall/router.

### Tes terakhir dari HP sungguhan

Buka alamat **HP pemain** yang baru dicetak terminal. Kalau form terbuka dan nama yang didaftarkan muncul di laptop, koneksi antarperangkat sudah berjalan. Coba refresh HP: nama/kursi yang sama harus kembali tanpa mendaftar ulang.

| Gejala | Yang diperiksa |
|---|---|
| `npm` tidak dikenali | Pasang Node.js, tutup terminal, lalu buka terminal baru. Jalankan `node --version` dan `npm --version`. |
| `package.json` tidak ditemukan | Terminal belum berada di folder proyek; pindah ke folder yang berisi file itu. |
| `ERR_UNKNOWN_BUILTIN_MODULE: node:sqlite` | Node.js terlalu lama. Gunakan 22.13 atau lebih baru. |
| `EADDRINUSE` / port 3000 terpakai | Hentikan proses proyek lama dengan Ctrl+C. Alternatif: `$env:PORT = "3001"; npm start`, lalu gunakan port 3001 pada semua alamat. |
| Laptop bisa membuka, HP timeout | Pastikan server masih hidup, alamat/port benar, dan kedua perangkat memakai jaringan yang sama. Izinkan Node.js pada **Windows Firewall untuk jaringan privat yang tepercaya**. Jangan mematikan firewall seluruhnya. |
| QR menunjuk `192.168.56.x` atau adaptor lain | Jalankan `ipconfig`; ambil IPv4 pada bagian **Wireless LAN adapter Wi-Fi** atau adaptor hotspot, bukan VirtualBox/WSL. Set `$env:HOST_IP = "IPv4-yang-benar"; npm start` setelah menghentikan server lama. |
| QR menunjuk `127.0.0.1` | Belum ada LAN fisik yang terdeteksi atau `HOST_IP` masih disetel ke loopback. Sambungkan Wi-Fi/hotspot; hapus override dengan `Remove-Item Env:HOST_IP -ErrorAction SilentlyContinue`, lalu restart. |
| Wi-Fi kampus sama tetapi HP tetap gagal | Jaringan kampus/guest bisa mengaktifkan **client/AP isolation**. Pakai hotspot pribadi atau router yang mengizinkan perangkat saling terhubung; kode aplikasi tidak bisa melewati kebijakan router itu. |
| Masih muncul “Menyambung ulang…” | Periksa koneksi Wi-Fi, VPN/proxy, dan server. Browser memakai WebSocket dengan fallback HTTP polling. Jangan menghapus penyimpanan browser jika ingin mempertahankan kursi. |
| Remote operator ditolak | Gunakan QR **Remote HP** yang baru dari Kontrol host, bukan QR pemain. Kode pairing operator berlaku sekali. |

Untuk firewall Windows, buka **Windows Security → Firewall & network protection → Allow an app through firewall**, lalu izinkan Node.js pada profil **Private** untuk jaringan pribadi yang tepercaya. Jika jaringan sedang Public dan tidak boleh diubah, gunakan hotspot pribadi atau minta bantuan pengelola jaringan; jangan membuka port ke semua jaringan hanya untuk mengatasi timeout.

`HOST_IP` hanya mengubah alamat yang diumumkan dalam QR; variabel itu tidak mengubah IP laptop, konfigurasi router, atau aturan firewall.

## Satu grup, satu set soal

1. Pemain pindai QR, ketik nama, lalu mendapat kursi A sampai H. Kode arena terisi otomatis dan bisa diperbaiki dari form. Host bisa mengosongkan kursi melalui tombol ×.
2. Host memilih **Set 1**, **Set 2**, atau **Set 3** di lobi laptop atau Remote HP. Pilihan langsung disinkronkan; set tidak bisa diganti setelah permainan dimulai.
3. Semua pemain mendapat **soal yang sama**, tanpa memilih level. Tiap set berisi lima ronde, masing-masing empat soal. Materinya sama, soal/angkanya berbeda menurut set.
4. Tiap ronde dimulai dengan pengantar dan latihan 20 detik. Latihan tidak menambah skor; host bisa menekan **Mulai ronde** untuk mempercepatnya.
5. Empat soal beruntun, **25 detik per soal**. Jawaban terkunci sekali. Kalau semua pemain sudah menjawab, server menutup soal setelah jeda singkat tanpa menunggu sisa waktu.
6. Pembahasan muncul setelah empat soal. HP menampilkan cap hasil, poin ronde, dan alasan per soal. Laptop menampilkan pembahasan bergantian; panah kiri/kanan memilih soal secara manual. Lalu tampil klasemen ronde.
7. Setelah ronde kelima muncul podium. Kalau posisi 1 sampai 3 seri, host bisa membuka soal seri. **Grup baru** kembali ke lobi dengan kode baru dan set berikutnya: 1 → 2 → 3 → 1. Host masih bisa menggantinya sebelum mulai.

### Skor

Hanya jawaban benar yang mendapat urutan berdasarkan waktu tiba di server:

| Urutan benar | Poin |
|---|---:|
| 1 | 25 |
| 2 | 18 |
| 3 | 11 |
| 4 dan seterusnya | 5 |
| Salah atau tidak menjawab | 0 |

Waktu tiba yang sama dalam milidetik berbagi urutan, misalnya 1, 1, 3. Maksimal 100 poin per ronde dan 500 per sesi. Tidak ada power-up, pengganda, perisai, 50:50, hadiah streak, atau pengaruh level pada skor.

## Remote HP operator

Buka **Kontrol host → Remote HP**, lalu pindai QR dengan HP operator. Remote menyediakan pilihan set di lobi, Mulai, Lewati, Jeda, Lanjut, Soal seri, Akhiri sesi, Grup baru, dan daftar pemain.

- QR operator berlaku sekali; setelah dipakai, kuncinya langsung berganti.
- HP operator menyimpan token sendiri sehingga refresh atau koneksi putus tidak perlu memasangkan ulang.
- **Putuskan semua** di panel Remote HP laptop mencabut akses semua operator.
- Remote yang ditolak menjelaskan cara meminta QR baru. Jangan membagikan QR operator kepada pemain.

## Tombol dan aksesibilitas

| Tombol laptop | Fungsi |
|---|---|
| `Spasi` | Jeda setelah soal berjalan / lanjut dari jeda |
| `N` | Lewati pengantar, pembahasan, atau klasemen |
| `←` / `→` | Pindah soal saat pembahasan |
| `F` | Layar penuh |

**Kontrol host** menyediakan tombol yang sama, tes suara, serta contoh suara µ-law pada ronde terkait. Tombol punya fokus keyboard yang terlihat. Karakter yang bisa melompat adalah tombol bernama dan bisa diaktifkan dengan Enter/Spasi; shortcut host tidak mengambil alih tombol yang sedang difokuskan. Preferensi sistem **reduced motion** mengurangi gerakan.

## Koneksi putus dan penyimpanan

- HP refresh atau menyambung ulang kembali ke kursi dan skor yang sama.
- Jawaban dikirim ulang dengan ID yang sama agar tidak dihitung dua kali.
- Server mati saat soal berjalan: soal dibatalkan untuk semua pemain. Setelah server hidup, host menekan **Lanjut** untuk membuka soal cadangan dengan waktu penuh.
- Hasil tersimpan di `data/arena.sqlite`; lokasi bisa diganti melalui `DATA_DIR` dan `DB_FILE`.
- Database lama tetap bisa dibuka. Kolom kompatibilitas historis bukan fitur level/power-up yang masih aktif. Jangan hapus database kalau hasil lama masih dibutuhkan.

## Tes

```powershell
npm test
npm run test:connection
npm run e2e
npm run test:browser
```

- `npm test`: skor, bank/set soal, dan regresi render/interaksi klien.
- `npm run test:connection`: tes koneksi LAN yang aman dengan server/database sementara, termasuk HTTP, WebSocket, polling, join dan reconnect.
- `npm run e2e`: server nyata dengan delapan bot; lima ronde, pilihan set, resume, jeda, restart SQLite, crash/soal cadangan, pasangan/revoke operator.
- `npm run test:browser`: Microsoft Edge headless melalui Playwright; laptop, HP pemain, Remote HP, semua 20 soal, pilihan set dua arah, keyboard, reduced motion, ukuran layar, dan asset loading. Database sementara, port `3998`; tidak mengubah sesi di port `3000`. Screenshot dan hasil JSON: `anti-slop/evidence-003/`.

Tes browser butuh Microsoft Edge. Alternatif: `npx playwright install chromium`, lalu `$env:BROWSER_CHANNEL = "chromium"; npm run test:browser`. Port tes bisa diganti lewat `BROWSER_TEST_PORT`.

## Desain dan laporan

`DESIGN.md` mencatat token, komposisi, dan perbedaan yang disengaja dari Figma v5: pilihan set menggantikan pilihan level, dan power-up dihapus. Audit lama tetap menjadi riwayat. Laporan tindak lanjut terbaru memuat hasil eksekusi serta Delivery Gate, bukan klaim bahwa setiap frame identik piksel demi piksel.
