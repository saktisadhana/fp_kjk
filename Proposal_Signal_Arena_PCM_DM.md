# Signal Arena — Duel PCM & Delta Modulation

**Format:** satu kelompok berisi 8 pemain (kursi A–H) bermain dalam satu sesi. Satu laptop untuk host dan proyektor, satu HP per pemain.  
**Usulan:** delapan orang beradu skor lewat lima mini-game. Tidak ada final. Di akhir sesi laptop menampilkan podium tiga besar beserta urutan 4–8.

## Konsep permainan

Pemain berperan sebagai operator yang harus mengirimkan sinyal suara. Laptop menampilkan sinyal yang sedang dikerjakan, lalu tiap pemain memilih cara memprosesnya lewat HP. Setelah waktu habis, laptop memperlihatkan dampak pilihan mereka: gelombang bisa terlihat berfrekuensi salah, amplitudo bisa bergeser, bitstream bisa berubah, atau tangga DM bisa meleset.

Yang diambil dari *Big Brain Academy: Brain vs. Brain* adalah ritme tantangannya: aturan satu kalimat, input cepat, dan soal yang makin menantang tanpa mengganti kontrol. Setiap ronde punya empat tantangan pendek. Tantangan pertama memperjelas pola, lalu tiga berikutnya mengubah angka atau bentuk sinyal. Pemain langsung melihat hasil pilihannya dan bisa membandingkan skor begitu satu ronde selesai.

### Alur satu ronde

1. **Lihat.** Laptop menampilkan grafik, nilai target, dan hitung mundur. HP menampilkan kontrol untuk tantangan aktif.
2. **Kunci.** Kedelapan pemain mengirim jawaban masing-masing. Pilihan laju sampling atau tombol atas/bawah bisa langsung mengunci. Encoding memakai tombol **Kirim** setelah bit disusun.
3. **Buka hasil.** Setelah waktu satu soal habis, tampilkan umpan balik ringkas di samping soal berikutnya. Setelah empat tantangan, laptop memperlihatkan efek pada sinyal, skor ronde, dan total.

Contoh pengalaman langsung. Laptop menampilkan sinyal dengan frekuensi tertinggi **3 kHz**. HP menawarkan **4, 8, atau 12 kHz** untuk laju sampling. Setelah jawaban terkunci, laptop memperlihatkan mengapa **8 kHz** adalah opsi terendah yang aman pada soal itu, lalu menggambar hasil aliasing dari pilihan **4 kHz**.

## Lima mini-game

| Ronde dan PIC | Yang dilakukan pemain di HP | Yang dilakukan laptop | Adaptasi prototipe |
| --- | --- | --- | --- |
| **1. Nyquist — Pilih Laju Sampling** · Julian | Pilih laju sampling terendah yang aman dari tiga opsi berdasarkan frekuensi tertinggi yang ditampilkan. | Gambar sampel di atas sinyal asli, lalu tampilkan pembanding rekonstruksi yang mengalami aliasing. | Buat baru. Gunakan sinus tunggal dulu, lalu satu tantangan dengan dua komponen frekuensi berlabel. Pakai frekuensi komponen tertinggi dan hindari opsi tepat di batas Nyquist. |
| **2. Kuantisasi — Pasang Level** · Ata | Ketuk level terdekat. Pada tantangan terakhir, pilih 2 atau 3 bit yang memenuhi batas error dengan bit sesedikit mungkin. | Tampilkan sampel, garis level, dan selisih amplitudo. Perlihatkan perubahan jarak level saat jumlah bit ditambah. | Ambil grafik midrise, grid level, dan ide anggaran bit dari `game_kuantisasi_simple.html`. Pindahkan soal SQNR yang panjang ke sesi pembahasan. |
| **3. Encoding — Rakit Bit** · Nayarfa | Susun kode 2–3 bit lewat sakelar besar, lalu tekan **Kirim**. Contoh, level **6** pada 3 bit menjadi **110**. | Setelah waktu habis, tampilkan potongan bitstream tiap pemain dan level yang dibaca dari kode tersebut. | Ambil sakelar bit dan tampilan bitstream dari `pcm_encoding_challenge.html`. Satu indeks level per tantangan menggantikan misi multi-sampel. Simpan kuis bit rate dan decoding untuk latihan. |
| **4. Companding — Cari Detail** · Rafa | Pilih salah satu dari dua kurva atau wilayah amplitudo yang memenuhi target. Pakai pertanyaan **“Mana yang memberi jarak level lebih rapat untuk sinyal pelan?”** | Tampilkan jarak level pada amplitudo kecil dan besar di input, dengan kedalaman bit yang sama. Putar satu perbandingan audio singkat saat briefing atau pembahasan. | Ambil grafik μ-law, indikator jarak level, dan pasangan audio seragam/μ-law dari `Game μ-law_ Dengarkan Kurvanya.html`. Buka tombol jawab langsung. Grafik menyediakan semua informasi yang dibutuhkan untuk mendapat poin. |
| **5. Delta Modulation — Kejar Kurva** · Rizki | Tekan **▲ 1** atau **▼ 0** sesuai posisi sampel target terhadap tinggi tangga saat ini. | Perlihatkan bagaimana satu bit memindahkan tangga sebesar Δ, lalu gambar tangga referensi untuk target berikutnya. | Ambil grafik target dan kontrol dua tombol dari `Games delta modulation.html`. Pakai empat langkah tetap sebagai pengganti sepuluh langkah acak dalam pertandingan. |

**Satu sinyal untuk mengikat kelima ronde.** Laptop memakai potongan gelombang yang sama sebagai contoh. Misalnya, setelah sampling menghasilkan satu titik **2,3 V**, kuantisasi midrise 3 bit pada rentang **−4 sampai +4 V** memetakannya ke **2,5 V**. Dengan indeks level **0–7** dari amplitudo terendah, hasilnya adalah indeks **6**, lalu encoding mengirim **110**. Contoh dan pembahasan tiap ronde memakai nilai acuan yang sama untuk semua pemain, apa pun level yang dipilih, sehingga jawaban meleset di ronde sebelumnya bisa langsung diperbaiki lewat pembahasan.

Saat membahas μ-law, tampilkan versi PCM yang **mengompresi sampel sebelum kuantisasi** dan **mengekspansi kembali setelah decoding**. Setelah itu, jalankan DM sebagai jalur pembanding pada potongan sinyal yang sama. Di DM, tiap pemain mendapat tinggi tangga acuan yang sama setiap langkah. Saat jawaban dibuka, tunjukkan efek bit salah sebagai satu langkah alternatif, lalu lanjutkan tangga acuan untuk soal berikutnya.

## Laptop dan delapan HP

**Satu web app, dua tampilan.** Host membuka layar laptop yang diproyeksikan. Pemain memindai satu QR, mengisi nama panggilan, lalu langsung mendapat kursi kosong berikutnya (A–H). Tidak ada pilihan kelompok dan tidak ada antrean. Pemain kesembilan mendapat pesan bahwa arena penuh.

| Layar | Saat bermain | Saat jawaban dibuka |
| --- | --- | --- |
| **Laptop / proyektor** | Tampilkan sinyal bersama, nomor ronde, timer, dan delapan lintasan pemain. Lintasan berubah ke **Terkunci** ketika jawaban masuk. | Tampilkan hasil pada grafik, penjelasan singkat, lalu skor ronde. Lintasan maju sesuai skor menuju 500. Beri tombol **Mulai**, **Jeda**, dan **Akhiri sesi** kepada host. |
| **HP pemain A–H** | Selama contoh, tampilkan tiga tombol level. Saat soal, tampilkan tombol jawaban yang sesuai dengan ronde dan level, status koneksi, dan skor pribadi. Sediakan salinan prompt/grafik kecil jika pemain sulit melihat proyektor. | Tampilkan pilihan pemain, hasilnya, serta peringkat dan poin, misalnya **Kamu ke-2 · +20**, lalu otomatis pindah ke tantangan berikutnya. Jawaban dikunci satu kali per tantangan. |

Pada encoding, kedelapan lintasan di laptop baru menampilkan kata biner setelah waktu habis, misalnya `110`, `100`, `110`, `011`, `110`, `010`, `111`, `110`. Laptop lalu menyorot target **6** dan menunjukkan bahwa delapan kiriman tadi terbaca sebagai **6, 4, 6, 3, 6, 2, 7, 6**. Ini membuat proyektor berfungsi sebagai penerima yang membaca bitstream dari delapan pengirim sekaligus.

```mermaid
flowchart TB
    H["Laptop · host dan layar bersama"]
    S["Server di laptop · sesi, timer, skor"]
    P["HP A–H · delapan pemain"]
    H <--> S
    S <--> P
```

### Cara sinkronisasinya

- **Koneksi.** Jalankan satu server Node.js + Socket.IO di laptop, lalu hubungkan HP ke hotspot laptop atau router yang mengizinkan akses antardevice. Tampilkan QR menuju alamat LAN laptop, misalnya `http://192.168.137.1:3000/join` jika itu alamat yang didapat. Host membuka `/host` di laptop. Delapan HP membuka `/join` dan hanya menerima kontrol pemain. Server membatasi perintah mulai, jeda, dan akhiri sesi ke sesi host. Siapkan CSS dan aset lokal supaya arena tetap tampil tanpa internet. Prototipe encoding masih mengambil Tailwind dari CDN.
- **Timer dan jawaban.** Server mengirim ID tantangan, waktu mulai, dan batas jawab yang sama ke semua layar. HP mengirim ID soal dan pilihannya. Server mengonfirmasi jawaban pertama yang valid, mencatat `receivedAt` saat jawaban itu diterima, mengabaikan kiriman ganda atau telat, lalu menyiarkan status terkunci. Kunci jawaban dan hasil dibagikan setelah tantangan selesai.
- **Skor.** Server menyimpan level per pemain per ronde, serta peringkat dan poin per pemain per soal. Total dihitung dari hasil tersimpan, sehingga podium di akhir selalu memakai angka yang sama dengan yang dilihat pemain di HP.
- **Gangguan koneksi.** HP yang membuka ulang halaman memulihkan slot lewat token sesi dan menerima soal, waktu, serta skor terbaru. Jawaban yang sudah dikonfirmasi tetap tercatat. Jika koneksi kelas bermasalah, host bisa jeda sebelum soal berikutnya dan memindahkan semua perangkat ke jaringan cadangan. Uji akses QR dari delapan HP asli di jaringan yang akan dipakai saat demo.

## Skor, podium, dan alokasi waktu

- **Level.** Selama contoh 20 detik di awal tiap ronde, pemain memilih level di HP: **Mudah**, **Sedang**, atau **Sulit**. Pemain yang tidak memilih otomatis mendapat Sedang. Level berlaku untuk keempat soal ronde itu dan boleh diganti di ronde berikutnya. Ketiga level membuka soal pada slot yang sama dengan tenggat yang sama, tetapi angkanya berbeda. Soal Sulit adalah versi lebih berat dari soal yang sama.
- **Skor.** Hanya jawaban benar yang diberi peringkat. Server mengurutkannya menurut waktu terima (`receivedAt`, milidetik server) di antara kedelapan pemain, tanpa memisahkan level. Waktu terima yang sama persis berbagi peringkat, dan peringkat berikutnya dilewati (1, 1, 3). Poin = **max(5, 25 − (peringkat − 1) × langkah)**, dengan langkah Mudah **10**, Sedang **7**, dan Sulit **5**. Jawaban salah atau kosong mendapat 0 dan tidak memakai peringkat. Jawaban benar tercepat selalu mendapat 25, sehingga maksimum tetap **100 per ronde** dan **500 per sesi**. Karena kecepatan kini ikut dinilai, semua HP harus memakai jaringan yang sama dan hanya server yang mencatat waktunya.

| Level | Langkah | Ke-1 | Ke-2 | Ke-3 | Ke-4 | Ke-5 dst. |
| --- | --- | --- | --- | --- | --- | --- |
| Mudah | 10 | 25 | 15 | 5 | 5 | 5 |
| Sedang | 7 | 25 | 18 | 11 | 5 | 5 |
| Sulit | 5 | 25 | 20 | 15 | 10 | 5 |

Contoh: pemain Mudah yang benar paling cepat mendapat 25. Pemain Sulit yang benar di urutan kedua mendapat 20. Pemain Sulit yang benar paling cepat juga mendapat 25.

- **Podium.** Setelah ronde kelima, laptop menampilkan tiga besar di podium dan urutan 4–8 di bawahnya, lengkap dengan skor per materi. Tidak ada final.
- **Seri.** Seri hanya diselesaikan jika menyangkut posisi 1–3. Pemain yang seri menjawab satu soal tambahan dengan jawaban numerik, dan yang paling mendekati nilai acuan mendapat posisi lebih tinggi. Contoh, tampilkan sampel dan level kuantisasi, lalu minta pemain memasukkan besar error dalam mV. Siapkan dua soal cadangan jika hasil tetap seri. Seri pada posisi 4–8 berbagi peringkat.

Usulan untuk slot game **10 menit**. Karena hanya satu kelompok yang bermain, tiap ronde mendapat waktu untuk contoh bebas skor dan pembahasan. Satu ronde memuat **20 detik contoh + 4 × 5 detik menjawab + 5 detik rangkuman + 30 detik pembahasan = 75 detik**. Pemilihan level berlangsung di dalam 20 detik contoh, sehingga jadwal di bawah tidak berubah.

| Waktu | Kegiatan |
| --- | --- |
| 00:00–01:00 | Scan QR, delapan kursi terisi, cek koneksi, dan coba satu tombol. |
| 01:00–07:15 | Lima ronde × 75 detik. Lintasan skor maju setelah tiap ronde. |
| 07:15–07:45 | Podium tiga besar dan urutan 4–8. |
| 07:45–10:00 | Cadangan untuk soal seri dan jeda koneksi. |

Uji durasi dengan delapan HP sebelum presentasi. Jika rata-rata pemain belum sempat menyelesaikan encoding dalam lima detik, gunakan tantangan **2 bit** untuk seluruh ronde encoding. Pembahasan bisa dipersingkat bila slot lebih pendek.

## Urutan pengerjaan

1. Buat satu pertandingan Delta Modulation yang bisa diikuti delapan HP lewat QR. Cek alur dari soal yang dibuka di laptop hingga skor muncul setelah delapan jawaban masuk. Mulai dari DM karena hanya membutuhkan dua tombol dan perubahan grafiknya mudah terlihat.
2. Pindahkan kontrol dan visual empat prototipe ke arena. Buat Nyquist sebagai ronde baru dan pakai satu sistem sesi, timer, dan skor. Kuantisasi dan encoding saat ini menyimpan leaderboard di browser masing-masing sehingga skor pertandingan perlu dikirim ke server arena.
3. Isi paket soal lima materi dengan pola yang setara, masing-masing tiga level (Mudah, Sedang, Sulit). Uji dengan delapan HP, termasuk pemilihan level selama contoh, jawaban benar dengan waktu terima yang sama, satu pemain refresh di tengah ronde, pemain menekan tombol dua kali, layar diproyeksikan, podium dengan skor seri, dan μ-law dimainkan tanpa audio. Pastikan satu jawaban benar menghasilkan tepat satu penambahan poin di laptop.
