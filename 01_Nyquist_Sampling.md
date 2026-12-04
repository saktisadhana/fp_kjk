# Pilih Laju Sampling · Nyquist Sampling

**PIC Julian · Ronde 1 dari 5**

Pilih laju sampling paling rendah yang masih bisa menangkap seluruh komponen sinyal. Pemain yang selalu mengambil angka terbesar akan kehilangan poin ketika ada pilihan lebih hemat.

## Materi dan komponen yang dibangun

Game baru. Buat grafik dari persamaan sinus dan waktu sampling yang sama untuk semua perangkat. Bedakan garis sumber, titik pengukuran, dan garis hasil rekonstruksi dengan bentuk serta legenda.

Gunakan sinyal baseband ideal. Untuk bank ini pilih minimum dari opsi yang lebih besar dari 2 × frekuensi tertinggi. Hindari pilihan tepat pada batas karena hasil sampling sinus di batas dapat bergantung pada fase. Opsi lebih tinggi juga dapat menangkap sinyal, tetapi melewatkan tujuan penghematan sampel.

## Pengalaman satu ronde

Tampilkan frekuensi komponen dalam kHz di atas grafik. HP menampilkan tiga tombol laju sampling dalam kS/s. Satu ketukan langsung mengunci pilihan. Pada soal dua nada, tampilkan kedua label sekaligus agar waktu lima detik cukup.

Host memperagakan satu contoh bebas skor sebelum sesi kompetisi. Server membuka empat soal berurutan selama lima detik per soal. Delapan lintasan pemain di proyektor cukup menunjukkan siapa yang sudah mengunci. Saat waktu habis, HP menampilkan hasil pribadi dan laptop menyimpan hasil kedelapan pemain untuk rekap lima detik di akhir ronde.

## Paket soal siap pakai

Tiap slot soal punya tiga versi. Pemain mendapat versi sesuai level yang dipilih selama contoh, dan ketiga versi dibuka serta ditutup bersamaan. Proyektor menggambar versi Sedang, sedangkan versi Mudah dan Sulit dibaca di HP. Mudah memakai satu nada dengan angka bulat. Sulit memakai dua nada atau meminta pemain membaca frekuensi alias. Pada soal alias, tombol HP berlabel kHz.

**Mudah**

| Komponen | Opsi laju sampling | Kunci dan pembahasan |
| --- | --- | --- |
| 2 kHz | 2 / 5 / 10 | 5 kS/s. Ambang 4 kS/s. Pada 2 kS/s tiap sampel jatuh di fase yang sama sehingga nada terlihat diam. |
| 4 kHz | 10 / 4 / 20 | 10 kS/s. Ambang 8 kS/s. Pilihan 20 aman, tetapi dua kali lebih boros. |
| 5 kHz | 12 / 25 / 6 | 12 kS/s. Ambang 10 kS/s. 6 kS/s di bawah ambang. |
| 10 kHz | 50 / 15 / 25 | 25 kS/s. Ambang 20 kS/s. 15 kS/s di bawah ambang. |

**Sedang**

| Komponen | Opsi laju sampling | Kunci dan pembahasan |
| --- | --- | --- |
| 1 kHz | 1,5 / 3 / 6 | 3 kS/s. Ambang 2 kS/s. |
| 3 kHz | 12 / 4 / 8 | 8 kS/s. Pada 4 kS/s, nada 3 kHz mengalami aliasing menjadi 1 kHz. |
| 2,5 kHz | 4 / 12 / 6 | 6 kS/s. Pilihan 12 menggandakan jumlah sampel selama interval yang sama. |
| 1 dan 4 kHz | 6 / 10 / 16 | 10 kS/s. Komponen 4 kHz menentukan ambang 8 kS/s. |

**Sulit**

| Komponen | Opsi laju sampling | Kunci dan pembahasan |
| --- | --- | --- |
| 2 dan 7 kHz | 10 / 16 / 30 | 16 kS/s. Komponen 7 kHz menentukan ambang 14 kS/s. 10 kS/s hanya cukup untuk 2 kHz. |
| 5 kHz pada 8 kS/s, terdengar sebagai? | 3 / 5 / 13 kHz | 3 kHz. Ambang 10 kS/s tidak terpenuhi, alias = 8 − 5 = 3 kHz. |
| 3 dan 4,5 kHz | 8 / 10 / 12 | 10 kS/s. Komponen 4,5 kHz menentukan ambang 9 kS/s. 8 kS/s hanya cukup untuk 3 kHz. |
| 6 kHz pada 8 kS/s, terdengar sebagai? | 2 / 6 / 14 kHz | 2 kHz. Alias = 8 − 6 = 2 kHz. 14 kHz adalah 8 + 6 dan tidak muncul di bawah 4 kHz. |

## Soal cadangan dan penilaian

Pakai soal cadangan dengan level yang sama bila soal aktif dibatalkan karena gangguan koneksi.

- **Mudah.** 6 kHz dengan opsi 8, 15, 30 kS/s. Kunci 15, ambang 12 kS/s.
- **Sedang.** 2 dan 5 kHz dengan opsi 8, 12, 20 kS/s. Kunci 12. Saat membuka hasil, tampilkan komponen mana yang hilang identitasnya pada 8 kS/s.
- **Sulit.** 2,5 dan 6 kHz dengan opsi 10, 13, 20 kS/s. Kunci 13. Komponen 6 kHz menentukan ambang 12 kS/s.

Poin mengikuti level yang dipilih di HP selama contoh 20 detik (Mudah, Sedang, atau Sulit, default Sedang). Hanya jawaban benar yang diberi peringkat menurut `receivedAt` server, di antara kedelapan pemain tanpa memisahkan level. Poin = max(5, 25 − (peringkat − 1) × langkah), dengan langkah Mudah 10, Sedang 7, Sulit 5. Lihat tabel poin di Proposal, bagian Skor, podium, dan alokasi waktu. Jawaban kosong atau salah bernilai nol dan tidak memakai peringkat. Benar tercepat selalu mendapat 25, sehingga nilai maksimum ronde ini tetap 100. Server menilai dengan kunci sesuai level pemain dan menyimpan level per pemain per ronde serta hasil per pemain per soal.

## Integrasi dan uji penerimaan

HP mengirim `answer.submit` dengan `questionId`, `submissionId`, dan `value`. Kirim ID opsi laju sampling, misalnya fs8000, dan petakan ke 8000 sampel/detik di server. Soal alias Sulit mengirim ID frekuensi, misalnya alias3000. Bedakan kedua tipe pada definisi bank. Laptop mendapat distribusi jawaban setelah tenggat. Server memisahkan nilai acuan, penjelasan, dan kunci dari data soal yang dikirim sebelum tenggat.

Untuk soal 3 kHz, gambar sampel pada t = n/4000 detik. Gambar sinus alias dengan fase yang sesuai agar melewati titik yang sama. Beri keterangan bahwa garis patah penghubung titik hanyalah panduan visual. Uji opsi 12 pada soal tersebut menghasilkan umpan balik ‘aman, tetapi 8 sudah cukup’.

Hubungkan ke kuantisasi dengan membekukan satu titik sampel dan menampilkan nilai amplitudonya.
