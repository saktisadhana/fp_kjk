# Pasang Level · Kuantisasi

**PIC Ata · Ronde 2 dari 5**

Temukan level tempat sampel analog akan disimpan. Pada tantangan anggaran bit, pilih jumlah bit terkecil yang masih memenuhi batas error.

## Materi dan komponen yang dibangun

Gunakan grafik midrise dan logika quant dari game_kuantisasi_simple.html. Pertahankan garis batas interval, titik sampel, dan titik hasil. Gunakan server arena untuk skor dan timer.

Dengan L = 2ⁿ dan Δ = (maks − min)/L, indeks i = floor((x − min)/Δ), dibatasi antara 0 dan L−1. Level hasil = min + (i + ½)Δ. Gunakan |x − hasil| untuk error. Dalam rentang input, batas error maksimum Δ/2. Pakai rentang −4 sampai +4 V untuk paket berikut, kecuali soal yang mencantumkan ±8 V.

## Pengalaman satu ronde

Tampilkan rentang, jumlah bit, dan sampel. Sediakan tiga tombol nilai dalam volt pada HP. Setelah dikunci, laptop menandai garis dari sampel ke titik tengah interval. Untuk tantangan anggaran bit, ganti label tombol menjadi jumlah bit.

Host memperagakan satu contoh bebas skor sebelum sesi kompetisi. Server membuka empat soal berurutan selama lima detik per soal. Delapan lintasan pemain di proyektor cukup menunjukkan siapa yang sudah mengunci. Saat waktu habis, HP menampilkan hasil pribadi dan laptop menyimpan hasil kedelapan pemain untuk rekap lima detik di akhir ronde.

## Paket soal siap pakai

Tiap slot soal punya tiga versi. Pemain mendapat versi sesuai level yang dipilih selama contoh, dan ketiga versi dibuka serta ditutup bersamaan. Proyektor menggambar versi Sedang, sedangkan versi Mudah dan Sulit dibaca di HP. Mudah memakai 2 bit dan sampel positif. Sulit memakai sampel negatif, rentang ±8 V, dan anggaran bit. Rentang selalu tertulis di soal Sulit.

**Mudah** (rentang −4 sampai +4 V, level −3, −1, +1, +3 V)

| Input | Pilihan | Kunci dan pembahasan |
| --- | --- | --- |
| 2 bit, +2,6 V | +1 / +3 / +2 V | +3 V, indeks 3 dan error 0,4 V. Intervalnya [+2, +4). |
| 2 bit, +1,5 V | +2 / +1 / +3 V | +1 V, indeks 2 dan error 0,5 V. +2 V bukan level, melainkan batas interval. |
| 2 bit, +3,8 V | +3 / +4 / +2 V | +3 V, error 0,8 V. Level teratas +3 V, bukan +4 V. |
| 2 bit, +0,6 V | 0 / +1 / +2 V | +1 V, error 0,4 V. Intervalnya [0, +2). |

**Sedang** (rentang −4 sampai +4 V)

| Input | Pilihan | Kunci dan pembahasan |
| --- | --- | --- |
| 3 bit, +2,3 V | +1,5 / +2,5 / +3,5 V | +2,5 V, indeks 6 dan error 0,2 V. |
| 3 bit, −1,2 V | −0,5 / −2,5 / −1,5 V | −1,5 V. Intervalnya [−2, −1). |
| 2 bit, +0,2 V | +1 / 0 / +2 V | +1 V. Empat levelnya −3, −1, +1, +3 V. |
| Batas error maksimum 0,5 V | 2 / 3 bit | 3 bit. Pada 2 bit batasnya 1 V. |

**Sulit**

| Input | Pilihan | Kunci dan pembahasan |
| --- | --- | --- |
| ±8 V, 3 bit, −2,6 V | −3 / −2 / −1 V | −3 V. Δ = 2 V, intervalnya [−4, −2), error 0,4 V. |
| ±4 V, 3 bit, −3,3 V | −3,5 / −3 / −2,5 V | −3,5 V, indeks 0 dan error 0,2 V. Intervalnya [−4, −3). |
| ±8 V, 2 bit, −0,5 V | −2 / 0 / −1 V | −2 V. Δ = 4 V, level −6, −2, +2, +6 V. Error 1,5 V. |
| ±8 V, batas error maksimum 0,5 V | 3 / 4 / 5 bit | 4 bit. Δ = 16/16 = 1 V, batas 0,5 V. Pada 3 bit batasnya 1 V. |

## Soal cadangan dan penilaian

Pakai soal cadangan dengan level yang sama bila soal aktif dibatalkan karena gangguan koneksi.

- **Mudah.** 2 bit, rentang ±4 V, x = +3,2 V. Pilihan +3, +2, +4 V. Jawaban +3 V, error 0,2 V.
- **Sedang.** Rentang −8 sampai +8 V, 3 bit dan x = −4,9 V. Pilihan −4, −5, −6 V. Jawaban −5 V, error 0,1 V. Proyeksikan titik tengah di antara batas −6 dan −4.
- **Sulit.** Rentang ±8 V, 4 bit dan x = −5,3 V. Pilihan −5,5, −5, −4,5 V. Jawaban −5,5 V, error 0,2 V. Intervalnya [−6, −5).

Poin mengikuti level yang dipilih di HP selama contoh 20 detik (Mudah, Sedang, atau Sulit, default Sedang). Hanya jawaban benar yang diberi peringkat menurut `receivedAt` server, di antara kedelapan pemain tanpa memisahkan level. Poin = max(5, 25 − (peringkat − 1) × langkah), dengan langkah Mudah 10, Sedang 7, Sulit 5. Lihat tabel poin di Proposal, bagian Skor, podium, dan alokasi waktu. Jawaban kosong atau salah bernilai nol dan tidak memakai peringkat. Benar tercepat selalu mendapat 25, sehingga nilai maksimum ronde ini tetap 100. Server menilai dengan kunci sesuai level pemain dan menyimpan level per pemain per ronde serta hasil per pemain per soal.

## Integrasi dan uji penerimaan

HP mengirim `answer.submit` dengan `questionId`, `submissionId`, dan `value`. Kirim ID opsi level atau jumlah bit. Bedakan tipe soal pada definisi bank agar nilai volt tidak dibandingkan dengan nilai bit. Laptop mendapat distribusi jawaban setelah tenggat. Server memisahkan nilai acuan, penjelasan, dan kunci dari data soal yang dikirim sebelum tenggat.

Simpan angka bank dalam mV agar batas interval konsisten. Uji x = +4 V masuk level paling atas dan x = 0 masuk interval sebelah kanan. Hindari titik batas pada soal ‘terdekat’ agar pilihannya unik. Pastikan tanda minus dan koma desimal terbaca pada HP.

Teruskan indeks level ke ronde encoding. Untuk +2,3 V, tampilkan tiga besaran berbeda di layar: sampel +2,3 V, hasil +2,5 V, indeks 6.
