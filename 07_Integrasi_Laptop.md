# Integrasi laptop · Host, proyektor, dan server pertandingan

Laptop menjalankan server Node.js + Socket.IO dan browser host. Proyektor menampilkan sinyal bersama serta hasil delapan pemain (kursi A–H) dari satu kelompok. Siapkan tampilan kelas yang tetap terbaca lewat layar laptop jika proyektor tidak tersedia. Host mengendalikan pertandingan dari laptop yang sama.

## Persiapan ruang

1. Hubungkan laptop dan HP ke satu router atau hotspot yang mengizinkan akses ke laptop. Jalankan server pada antarmuka LAN. QR menunjuk ke alamat LAN yang sedang dipakai, misalnya `http://192.168.137.1:3000/join`. Cantumkan juga alamat singkat yang bisa diketik. Uji dari HP.
2. Buka halaman host melalui loopback di laptop. Berikan kredensial host melalui sesi lokal terpisah. Endpoint pemain hanya menerima tindakan peserta. Simpan CSS, skrip, grafik dan audio di laptop agar arena bisa dipakai di LAN lokal.
3. Tampilkan delapan kursi A–H. Host memeriksa nama dan koneksi sebelum menekan **Mulai**. Host bisa mengosongkan kursi pemain yang salah masuk sebelum sesi dimulai. Aktifkan audio lewat satu klik dan cek volume sebelum lomba.
4. Jika memakai layar eksternal, buka tampilan publik baca-saja di proyektor dan kontrol host di layar laptop. Pada satu layar, gunakan mode presentasi dengan toolbar host yang bisa dilipat.

## Tata layar

| Fase | Proyektor | Kontrol host |
| --- | --- | --- |
| Lobby | QR besar, alamat join, delapan kursi A–H berdiri di lantai panggung, Prof. Hertz memberi arahan | Kosongkan kursi yang salah sebelum mulai |
| Bersiap | Judul materi, kartu poin per level, Prof. Hertz menjelaskan aturan, delapan kursi dengan titik level yang dipilih (Mudah, Sedang, atau Sulit) | Mulai ronde |
| Aktif | Grafik versi Sedang di tengah, timer di atas, Prof. Hertz memberi petunjuk, delapan kursi dengan titik level dan status terkunci di bawah | Jeda sesudah soal ini |
| Buka hasil | Jawaban acuan ketiga level, efek pada grafik, peringkat dan poin di atas tiap kursi, reaksi Prof. Hertz | Putar contoh saat rekap |
| Klasemen ronde | Lintasan skor per pemain menuju bendera 100, diurutkan dari skor tertinggi. Batang dan angka memakai warna pemain, chip level di bawah nama, critter di ujung batang. Tampil di rekap lima detik akhir ronde | Lanjut ke ronde berikutnya |
| Podium | Tiga besar di podium, lintasan skor 4–8 menuju bendera 500, rincian per materi, status seri, ucapan Prof. Hertz | Jalankan soal seri untuk posisi 1–3 lalu akhiri sesi |

Pada Nyquist, proyeksikan dua kurva beserta titik sampel. Pada kuantisasi, perbesar beda sampel terhadap level hasil. Pada encoding, baca kedelapan kata biner menjadi delapan angka. Pada μ-law, tampilkan kurva dengan bar jarak level sinyal pelan dan keras, lalu putar contoh lewat speaker laptop. Pada DM, animasikan satu langkah sesudah waktu habis. Selama soal berikutnya berlangsung, pertahankan feedback soal lama di area kecil agar tidak menutup stimulus baru.

## Dialog Prof. Hertz

Prof. Hertz berdiri di kanan proyektor dan berbicara lewat satu balon teks. Di HP, versi kecilnya membawakan petunjuk soal. Simpan kalimat sebagai data per fase dan per ronde, maksimal dua baris di proyektor. Isi `{nama}` dan `{n}` dari hasil server.

| Fase | Contoh kalimat |
| --- | --- |
| Lobby | "Scan QR-nya, ketik nama. Kursi diisi urut A sampai H!" |
| Bersiap | "Lihat frekuensi tertinggi, lalu pilih laju sampling terendah yang masih aman: minimal 2 × frekuensi itu." |
| Aktif, Nyquist | "Ingat: 2 × komponen tertinggi. Lalu pilih yang paling hemat!" |
| Aktif, kuantisasi | "Cari interval tempat sampel jatuh, lalu ambil titik tengahnya." |
| Aktif, encoding | "Bobotnya 4, 2, 1. Nyalakan yang jumlahnya pas!" |
| Aktif, μ-law | "Lihat bar pink: makin lebar, makin kasar." |
| Aktif, DM | "Bandingkan target dengan tangga sekarang, bukan target sebelumnya!" |
| Buka hasil, banyak salah | "Wah, {n} orang kena aliasing! 2 × 3 kHz = 6, jadi 8 kS/s sudah cukup." |
| Buka hasil, semua benar | "Semua benar! Sekarang tinggal adu cepat." |
| Podium | "Selamat, {nama}! {nama2} dan {nama3} cuma beda tipis." |
| HP, terkunci | "Sudah terkunci. Hasilnya keluar bareng saat waktu habis." |
| HP, benar tercepat | "Paling cepat! Poin penuh 25." |
| HP, benar peringkat 2 ke bawah | "Cepat! Cuma {peringkat−1} orang yang lebih dulu." |
| HP, salah | Satu kalimat petunjuk dari penjelasan soal, misalnya "Hampir! Ingat: minimal 2 × frekuensi tertinggi." |

## Kontrak dengan HP

| Event | Pengirim → penerima | Isi dan perilaku |
| --- | --- | --- |
| `player.join` | HP → server | roomCode, nickname atau resumeToken. Server menetapkan playerId serta kursi A–H dan mengirim token secara privat pada join pertama. Join kesembilan ditolak dengan status full. |
| `session.snapshot` | Server → perangkat | phase, revision, serverNow, heatId, questionId, deadline, data tampilan sesuai peran. Snapshot pribadi juga memuat level ronde aktif, status jawaban, dan skor milik pemain. |
| `tier.select` | HP → server | roundId, tier (`"mudah"`, `"sedang"`, atau `"sulit"`). Diterima hanya selama fase contoh ronde tersebut, dan kiriman terakhir yang diterima berlaku. Di luar contoh, server menolak dan level lama tetap dipakai. Server mengonfirmasi lewat snapshot pribadi. Tanpa kiriman, level ronde itu Sedang. |
| `question.open` | Server → layar aktif | questionId unik per slot soal dan sama untuk ketiga level, gameId, tier, prompt, controls, stimulus, opensAt, deadline. Tiap HP menerima versi sesuai levelnya. Seluruh waktu berupa milidetik epoch. |
| `answer.submit` | HP → server | questionId, submissionId, value. Identitas pemain dan levelnya berasal dari sesi koneksi. Server mencatat receivedAt saat kiriman pertama yang sah diterima. |
| `answer.ack` | Server → HP | questionId, submissionId, status. accepted mengunci jawaban. late, inactive, stale, invalid, dan alreadyLocked menjelaskan hasil permintaan lain. |
| `player.locked` | Server → laptop | playerId dan questionId. Isi jawaban tetap privat sampai tenggat. |
| `question.result` | Server → perangkat | questionId, jawaban acuan sesuai level, penjelasan, rank, points, skor terbaru. rank bernilai null untuk jawaban salah atau kosong, dan points bernilai 0. HP menerima hasil pribadi. Laptop menerima hasil semua pemain aktif. |
| `host.command` | Host → server | commandId, expectedRevision, action dan target bila diperlukan. Server menolak aksi yang sudah kedaluwarsa atau berasal dari sesi pemain. |

## Mesin pertandingan dan penyimpanan

Simpan room, pemain beserta kursinya, pertandingan, bank soal, dan jawaban di laptop. Satu pertandingan memiliki satu heatId, roster aktif, urutan soal, fase, revision, dan deadline. Gunakan SQLite untuk menyimpan jawaban dan hasil sebelum server mengirim pengakuan. Kunci unik (heatId, questionId, playerId) mencegah skor ganda. Simpan level per pemain per ronde dengan kunci unik (heatId, roundId, playerId), serta receivedAt dalam milidetik server, rank, dan points pada setiap jawaban.

- **Terima level.** Selama fase contoh, terima `tier.select` untuk roundId yang sedang berjalan dan timpa level sebelumnya. Kiriman untuk ronde lain atau di luar contoh ditolak. Saat contoh selesai, isi Sedang untuk pemain yang belum memilih, lalu kunci level ronde itu sebelum soal pertama dibuka.
- **Buka soal.** Server memilih stimulus dan kunci ketiga level dari bank soal, memisahkan data publik, menetapkan waktu mulai serta tutup yang sama, lalu menyiarkan question.open. Tiap HP menerima versi sesuai levelnya, dan proyektor menampilkan versi Sedang. Jalankan penjadwal di server agar browser host yang kehilangan fokus tidak menghentikan sesi.
- **Terima jawaban.** Periksa keanggotaan aktif, ID soal, waktu penerimaan, tipe nilai dan pilihan sah. Catat receivedAt dari jam server saat kiriman pertama yang sah diterima. Untuk retry identik dari pemain yang sama, kembalikan ack penerimaan sebelumnya meski deadline telah lewat, tanpa mengubah receivedAt. Kiriman berbeda setelah terkunci mendapat alreadyLocked. Penonton hanya menerima tampilan publik.
- **Tutup soal.** Setelah deadline, cocokkan tiap jawaban dengan kunci level pemain tersebut. Urutkan jawaban benar menurut receivedAt dari kedelapan pemain, tanpa memisahkan level. Peringkat = 1 + jumlah jawaban benar dengan receivedAt lebih kecil, sehingga waktu yang sama persis berbagi peringkat (1, 1, 3). Poin = max(5, 25 − (peringkat − 1) × langkah), dengan langkah dari level pemain di ronde ini: Mudah 10, Sedang 7, Sulit 5. Jawaban salah atau kosong mendapat nol, rank null, dan tidak dihitung dalam peringkat. Simpan hasil secara atomik. Hitung total dari hasil tersimpan. Siarkan satu hasil dengan revision baru. Pemain yang sudah menjawab lebih awal tetap mengikuti tenggat bersama, meski kedelapan jawaban sudah masuk.
- **Jeda dan pulihkan.** Simpan permintaan jeda sampai batas antarsoal. Saat lanjut, tetapkan deadline baru untuk soal yang baru dibuka. Setelah restart server, muat hasil yang sudah selesai. Jika gangguan memotong soal aktif, tandai soal batal untuk semua peserta, gunakan soal cadangan setara dan lanjutkan atas perintah host. Snapshot memulihkan lintasan pemain, status jawaban, dan skor.
- **Seri.** Soal seri hanya dipakai untuk posisi 1–3. Aktifkan hanya pemain yang seri pada posisi tersebut. Pakai selisih absolut jawaban terhadap kunci numerik. Pemain tanpa jawaban berada di bawah peserta yang menjawab. Ulangi dengan soal baru bila posisi masih seri. Hasil seri menentukan posisi podium, sementara skor materi tetap berasal dari lima ronde. Seri pada posisi 4–8 berbagi peringkat.

## Rundown operator

Mulai dengan 60 detik join untuk delapan HP. Tiap ronde memerlukan 75 detik: 20 detik contoh bebas skor sekaligus pemilihan level, empat soal lima detik, rekap lima detik, dan 30 detik pembahasan. Lima ronde selesai di 07:15. Podium tiga besar dan lintasan skor 4–8 memakai 30 detik. Sisa sekitar dua menit menjadi cadangan untuk soal seri atau jeda jaringan dalam slot 10 menit.

## Gladi bersih dan kriteria selesai

Jalankan satu alur lengkap menggunakan delapan HP. Cek proyektor dari baris belakang, ukuran label sumbu, nama di delapan lintasan, serta perbedaan garis acuan dan hasil pemain. Pastikan jawaban belum muncul ketika baru tujuh lintasan terkunci. Beri satu pemain jawaban benar tercepat pada keempat soal tiap ronde dan cek 100 poin per ronde serta 500 per sesi, apa pun levelnya.

Uji skor dinamis dengan satu soal berskenario tetap. A (Mudah) benar pada 1200 ms, C (Sedang) salah pada 1300 ms, B (Sulit) benar pada 1450 ms, D dan E (Sedang) benar tepat pada 1800 ms, dan F (Mudah) benar pada 2100 ms. Hasil yang benar: A ke-1 +25, B ke-2 +20 karena jawaban salah C tidak memakai peringkat, D dan E sama-sama ke-3 +11, F ke-5 +5, dan C +0 tanpa peringkat. Uji juga `tier.select` yang ditolak setelah contoh selesai, pemain tanpa pilihan yang tercatat Sedang, dan level yang kembali dari snapshot setelah reload host. Uji submit ganda, reconnect, jeda, reload host, dan join kesembilan yang ditolak. Pada podium, verifikasi urutan tiga besar dan 4–8 sama dengan total di HP, lalu uji soal seri untuk posisi 1–3.
