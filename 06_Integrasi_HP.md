# Integrasi HP · Kontrol pemain Signal Arena

Satu halaman web melayani delapan pemain dari satu kelompok, kursi A–H. Kedelapan HP aktif sepanjang sesi dan tidak ada final. Pemain memakai browser yang sama dari scan QR hingga podium.

## Perjalanan pemain

| Keadaan | Yang terlihat | Aksi pemain |
| --- | --- | --- |
| Masuk | Nama arena, nama panggilan, dan jumlah kursi tersisa dari 8 | Scan QR lalu tekan Gabung. Server memberi kursi kosong berikutnya. Jika delapan kursi sudah terisi, tampilkan **Arena penuh** dan minta pemain menghubungi host. |
| Menunggu | Nama, huruf kursi, dan jumlah pemain yang sudah masuk | Biarkan halaman terbuka. Saat host menekan Mulai, layar otomatis berubah ke hitung mundur. |
| Siap | Instruksi satu kalimat dan contoh kontrol bebas skor | Coba tombol untuk mengenali mekanik. |
| Pilih level | Tiga tombol besar di bawah instruksi Siap selama contoh 20 detik, masing-masing dengan satu baris petunjuk: **Mudah**: poin turun cepat. **Sedang**: poin turun bertahap. **Sulit**: soal lebih berat, poin turun pelan. Level aktif diberi tanda dan teks "Dipilih". | Ketuk satu level. Boleh ganti sampai contoh selesai, dan pilihan terakhir yang diterima server berlaku untuk keempat soal ronde ini. Tanpa pilihan, server memakai Sedang. Setelah contoh selesai, tombol terkunci dan level tampil sebagai label kecil. |
| Soal aktif | Stimulus ringkas versi level sendiri, label level, satuan, kontrol, dan sisa waktu | Ketuk pilihan atau susun bit dan tekan Kirim. |
| Mengirim | Indikator menunggu konfirmasi | Simpan submissionId dan nilai selama status belum pasti. |
| Terkunci | Tanda centang serta pilihan sendiri | Tunggu hasil. Tampilkan centang hanya setelah ack atau snapshot mengonfirmasi. |
| Hasil | Jawaban sendiri, acuan, peringkat dan poin dalam satu baris, misalnya **Kamu ke-2 · +20**, lalu total. Jawaban salah atau kosong tampil **Belum tepat · +0** tanpa peringkat | Lanjut otomatis. Jika soal baru sudah dibuka, prioritaskan kontrolnya dan tampilkan hasil sebelumnya dalam satu baris. |
| Rekap | Posisi akhir dari 8, lintasan skor kedelapan pemain menuju bendera 500 dengan lintasan sendiri ditandai, skor per materi, dan total | Tiga besar melihat posisi podiumnya. Pemain lain melihat peringkatnya. Sesi selesai. |

## Kontrol per materi

| Materi | Kontrol dan data | Contoh nilai yang dikirim |
| --- | --- | --- |
| Pilih level | Tiga tombol besar Mudah / Sedang / Sulit dengan satu baris petunjuk penurunan poin | `"sulit"` |
| Nyquist | Tiga tombol berlabel kS/s, label komponen frekuensi dalam kHz. Soal alias Sulit memakai tombol berlabel kHz | `"fs8000"`, `"alias3000"` |
| Kuantisasi | Tombol level dengan tanda dan satuan V, atau pilihan anggaran dalam bit. Soal Sulit selalu menampilkan rentang, misalnya ±8 V | `"level_2500mV"` |
| Encoding | Sakelar bit berurutan dari bobot terbesar, lalu Kirim. Mudah 2 sakelar, Sedang 2–3, Sulit 4 | `"011"`, `"1001"` |
| μ-law | Pertanyaan sebab-akibat singkat dan dua tombol jawaban A/B, urutan diacak server. Soal Sulit menulis angka celah di pertanyaan | `"kasar"`, `"mu255"` |
| DM | Dua tombol besar ▲ Naik / ▼ Turun, target dan tangga acuan | `"1"` |
| Seri (posisi 1–3) | Input angka dengan satuan error mV dan Kirim | `200` |

Gunakan layout portrait satu layar dengan prompt di atas dan kontrol di bawah. Beri tiap tombol area sentuh minimal 48 × 48 piksel CSS dan jarak antartombol. Pertahankan satuan, tanda minus, dan grafik kecil ketika pemain memperbesar teks. Sertakan simbol dan teks pada setiap status. HP tetap senyap saat laptop memutar audio.

## Kontrak dengan laptop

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

Contoh kiriman encoding setelah pemain menyalakan dua sakelar:

```json
{"questionId":"enc-04","submissionId":"p7-104","value":"011"}
```

Gunakan waktu server untuk menghitung sisa waktu. Estimasi selisih jam ketika handshake dengan memakai titik tengah waktu kirim dan terima di HP. Saat tab kembali aktif, minta snapshot terbaru. Animasi timer boleh diperbarui lokal setiap frame. Server yang menentukan apakah kiriman diterima sebelum deadline.

## Refresh dan kiriman ulang

1. Simpan resumeToken per room di browser. Saat koneksi terputus, tampilkan **Menghubungkan ulang**, pertahankan draf lokal untuk questionId tersebut, dan hentikan input sampai status server diketahui.
2. Setelah terhubung, minta snapshot. Jika sudah terkunci, pulihkan pilihan dari snapshot. Jika soal yang sama masih terbuka, pemain masih aktif, dan ack kiriman sebelumnya hilang, ulangi dengan submissionId dan value yang sama.
3. Bila questionId berubah, hapus draf soal lama. Abaikan event lama berdasarkan revision dan ID soal. Jangan menambahkan skor secara lokal. Ganti total dengan nilai yang dikonfirmasi server.
4. Pemain yang refresh kembali ke kursi yang sama lewat resumeToken. Kursinya tidak diberikan ke orang lain selama sesi berjalan.

## Uji dengan perangkat asli

Pada delapan HP, kirim pilihan yang berbeda-beda untuk satu soal dan cocokkan lintasan laptop dengan pilihan masing-masing. Refresh satu HP setelah ack. Pastikan kursi dan skor kembali. Matikan Wi-Fi sesaat setelah submit dan cek hasil setelah reconnect. Coba join dari HP kesembilan dan cek bahwa server menolak dengan full. Uji encoding 000 dan 011, rotasi layar, serta satu HP yang tertinggal satu soal. Akhiri dengan podium dan pastikan kedelapan HP menampilkan posisi yang sama dengan laptop.

Untuk pilihan level, pilih Sulit lalu ganti ke Mudah selama contoh dan pastikan Mudah yang berlaku. Biarkan satu HP tanpa pilihan dan cek labelnya Sedang. Kirim `tier.select` setelah contoh selesai dan pastikan server menolak tanpa mengubah level. Refresh HP setelah memilih dan cek level kembali dari snapshot. Pastikan HP Sulit menerima soal versi Sulit, misalnya encoding 4 sakelar. Jawab benar dari dua HP dengan urutan berbeda dan cek baris Hasil, misalnya pemain Mudah tercepat melihat **Kamu ke-1 · +25** dan pemain Sulit kedua melihat **Kamu ke-2 · +20**. Jawaban salah harus tampil **Belum tepat · +0** tanpa peringkat.
