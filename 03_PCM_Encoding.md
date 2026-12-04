# Rakit Bit · PCM Encoding

**PIC Nayarfa · Ronde 3 dari 5**

Ubah indeks level kuantisasi menjadi satu kata biner dengan lebar tetap. Penerima di laptop langsung menunjukkan arti kiriman setiap pemain.

## Materi dan komponen yang dibangun

Ambil sakelar bobot, gambar sampel, dan render bitstream dari pcm_encoding_challenge.html. Pecah misi multi-sampel menjadi satu indeks per soal dan siapkan CSS lokal untuk kelas tanpa internet.

Gunakan indeks unsigned dari 0 hingga 2ⁿ−1. Kunci = representasi biner indeks sepanjang n karakter, termasuk nol di depan. Kirim string dan pertahankan lebar aslinya. Server memeriksa panjang serta karakter sebelum membandingkan.

## Pengalaman satu ronde

Letakkan indeks target di atas sakelar. Susun bobot terbesar di kiri. Setiap soal dimulai dengan seluruh bit 0. Ketukan membalik satu bit, lalu Kirim mengunci susunan. Sediakan ruang tetap untuk tombol Kirim agar posisi ibu jari konsisten.

Host memperagakan satu contoh bebas skor sebelum sesi kompetisi. Server membuka empat soal berurutan selama lima detik per soal. Delapan lintasan pemain di proyektor cukup menunjukkan siapa yang sudah mengunci. Saat waktu habis, HP menampilkan hasil pribadi dan laptop menyimpan hasil kedelapan pemain untuk rekap lima detik di akhir ronde.

## Paket soal siap pakai

Tiap slot soal punya tiga versi. Pemain mendapat versi sesuai level yang dipilih selama contoh, dan ketiga versi dibuka serta ditutup bersamaan. Proyektor menampilkan target versi Sedang, sedangkan target Mudah dan Sulit dibaca di HP. Mudah selalu 2 bit dengan dua sakelar. Sulit selalu 4 bit dengan empat sakelar berbobot 8, 4, 2, 1.

**Mudah**

| Lebar dan target | Aksi dari posisi nol | Kata yang dikirim |
| --- | --- | --- |
| 2 bit, level 3 | Aktifkan 2 dan 1 | 11 |
| 2 bit, level 0 | Langsung tekan Kirim | 00 |
| 2 bit, level 2 | Aktifkan bobot 2 | 10 |
| 2 bit, level 1 | Aktifkan bobot 1 | 01 |

**Sedang**

| Lebar dan target | Aksi dari posisi nol | Kata yang dikirim |
| --- | --- | --- |
| 2 bit, level 1 | Aktifkan bobot 1 | 01 |
| 2 bit, level 2 | Aktifkan bobot 2 | 10 |
| 3 bit, level 6 | Aktifkan 4 dan 2 | 110 |
| 3 bit, level 3 | Aktifkan 2 dan 1 | 011 |

**Sulit**

| Lebar dan target | Aksi dari posisi nol | Kata yang dikirim |
| --- | --- | --- |
| 4 bit, level 9 | Aktifkan 8 dan 1 | 1001 |
| 4 bit, level 6 | Aktifkan 4 dan 2, bit 8 tetap 0 | 0110 |
| 4 bit, level 13 | Aktifkan 8, 4, dan 1 | 1101 |
| 4 bit, level 10 | Aktifkan 8 dan 2 | 1010 |

## Soal cadangan dan penilaian

Pakai soal cadangan dengan level yang sama bila soal aktif dibatalkan karena gangguan koneksi.

- **Mudah.** Level 2 pada 2 bit. Pemain merakit 10. Karena 2 bit hanya punya empat kata, cadangan ini mengulang satu kata dari paket.
- **Sedang.** Level 5 pada 3 bit. Pemain merakit 101. Jika ada yang mengirim 110, laptop menampilkan level 6 dan menyorot dua posisi yang berbeda dari target.
- **Sulit.** Level 7 pada 4 bit. Pemain merakit 0111 dengan bobot 4, 2, dan 1. Kiriman 111 ditolak karena panjangnya tiga.

Poin mengikuti level yang dipilih di HP selama contoh 20 detik (Mudah, Sedang, atau Sulit, default Sedang). Hanya jawaban benar yang diberi peringkat menurut `receivedAt` server, di antara kedelapan pemain tanpa memisahkan level. Poin = max(5, 25 − (peringkat − 1) × langkah), dengan langkah Mudah 10, Sedang 7, Sulit 5. Lihat tabel poin di Proposal, bagian Skor, podium, dan alokasi waktu. Jawaban kosong atau salah bernilai nol dan tidak memakai peringkat. Benar tercepat selalu mendapat 25, sehingga nilai maksimum ronde ini tetap 100. Server menilai dengan kunci sesuai level pemain dan menyimpan level per pemain per ronde serta hasil per pemain per soal.

## Integrasi dan uji penerimaan

HP mengirim `answer.submit` dengan `questionId`, `submissionId`, dan `value`. Kirim kata sebagai string, misalnya "011". Simpan draf sakelar di HP hingga server mengonfirmasi jawaban. Laptop mendapat distribusi jawaban setelah tenggat. Server memisahkan nilai acuan, penjelasan, dan kunci dari data soal yang dikirim sebelum tenggat.

Di laptop, gambarkan tiap kata yang dikirim pada lintasan pemain dan beri tanda batas antarkata saat menampilkan rangkaian. Uji bahwa 011 dibaca 3, string 11 ditolak untuk soal 3 bit, 1101 dibaca 13 pada soal Sulit, 110 ditolak untuk soal 4 bit, dan 000 bisa dikirim dengan menekan Kirim. Tombol yang disentuh dua kali sebelum submit harus kembali ke keadaan awal.

Gunakan indeks 6 dari kuantisasi sebagai contoh briefing. Setelah hasil, MC bisa bertanya berapa bit yang dikirim untuk empat sampel 3 bit. Jawabannya 12 bit.
