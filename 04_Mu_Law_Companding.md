# Cari Detail · Mu Law Companding

**PIC Rafa · Ronde 4 dari 5**

Baca jarak antarlevel untuk memilih pengaturan yang mempertahankan detail sinyal pelan atau keras. Audio memberi pengalaman mendengar trade-off yang terlihat pada grafik.

## Materi dan komponen yang dibangun

Ambil kurva, indikator jarak level, dan audio asli/linear/μ-law dari Game μ-law_ Dengarkan Kurvanya.html. Untuk pertandingan, buka kontrol jawab sejak awal. Tiga pemutaran yang ada di prototipe cocok untuk eksplorasi saat briefing.

Untuk besar amplitudo a dalam [0,1], kompres dengan ln(1+μa)/ln(1+μ), kuantisasi seragam pada domain terkompresi, lalu ekspansi dengan ((1+μ)^y−1)/μ. Pertahankan tanda saat memproses audio. Mode linear memakai pemetaan identitas. Pada bit tetap, μ yang lebih besar memperkecil celah pertama dan memperlebar celah terakhir di domain input.

## Pengalaman satu ronde

Gaya soal mengikuti prototipe Rafa: satu pertanyaan sebab-akibat yang pendek ("μ makin besar, apa dampaknya bagi sinyal keras?") dan dua jawaban A/B dalam bahasa sehari-hari. Laptop menampilkan kurva μ-law 4 bit dengan area biru untuk level pelan, area pink untuk level keras, serta dua bar "jarak level, sinyal pelan" dan "jarak level, sinyal keras". HP hanya menampilkan pertanyaan dan dua tombol jawaban. Urutan A/B diacak per soal. Soal bisa dimainkan tanpa suara karena buktinya terlihat pada bar.

Host memperagakan satu contoh bebas skor sebelum sesi kompetisi. Server membuka empat soal berurutan selama lima detik per soal. Delapan lintasan pemain di proyektor cukup menunjukkan siapa yang sudah mengunci. Saat waktu habis, HP menampilkan hasil pribadi dan laptop menyimpan hasil kedelapan pemain untuk rekap lima detik di akhir ronde.

## Paket soal siap pakai

Semua soal memakai 4 bit. Angka jarak level dihitung dengan konvensi prototipe (M = 7 level di sisi positif): μ=255 memberi celah pertama 0,005 dan celah dekat puncak 0,55, μ=10 memberi celah pertama 0,041, dan tanpa companding semua celah 0,14.

Tiap slot soal punya tiga versi. Pemain mendapat versi sesuai level yang dipilih selama contoh, dan ketiga versi dibuka serta ditutup bersamaan. Proyektor menampilkan grafik versi Sedang, sedangkan soal Mudah dan Sulit dibaca di HP. Semua level tetap memakai dua tombol A/B. Mudah memakai soal sebab-akibat kasar/teliti tanpa angka. Sulit menuliskan angka celah di soal dan meminta pemain membacanya.

**Mudah**

| Soal | Pilihan A / B | Jawaban dan bukti di grafik |
| --- | --- | --- |
| Bisikan lewat μ=255. Hasilnya? | Teliti, level rapat / Kasar, level jarang | Teliti. Celah pertama 0,005, jauh lebih rapat dari 0,14 tanpa companding. |
| Teriakan lewat μ=255. Hasilnya? | Kasar, level jarang / Teliti, level rapat | Kasar. Celah dekat puncak 0,55, hampir empat kali 0,14. |
| Level ditumpuk dekat nol. Siapa yang untung? | Sinyal pelan / Sinyal keras | Sinyal pelan. Bar "sinyal pelan" memendek, bar "sinyal keras" memanjang. |
| Bit tetap 4. Bisa teliti di semua amplitudo? | Tidak, ada yang dikorbankan / Bisa, tinggal naikkan μ | Tidak. Jumlah level tetap, jadi level rapat dekat nol dibayar dengan celah 0,55 dekat puncak. |

**Sedang**

| Soal | Pilihan A / B | Jawaban dan bukti di grafik |
| --- | --- | --- |
| μ makin besar. Apa dampaknya bagi sinyal keras? | Makin kasar, noise kuantisasi membesar / Makin teliti, level makin rapat | Makin kasar. Jarak level dekat puncak melebar dari 0,14 (tanpa companding) menjadi 0,55 pada μ=255. |
| μ makin besar. Apa dampaknya bagi sinyal pelan? | Makin teliti, level makin rapat / Makin kasar, noise membesar | Makin teliti. Jarak level pertama menyempit dari 0,14 menjadi 0,005 pada μ=255. |
| Tanpa companding, bagaimana jarak level sinyal pelan dan keras? | Sama rata / Lebih rapat di sinyal pelan | Sama rata. Kuantisasi seragam memberi jarak 1/7 ≈ 0,14 di semua amplitudo. |
| Telepon memakai μ=255. Kenapa? | Suara bicara banyak yang pelan / Supaya suara keras lebih jernih | Suara bicara banyak yang pelan. Level dipindahkan ke dekat nol, dan harganya dibayar sinyal keras. |

**Sulit**

| Soal | Pilihan A / B | Jawaban dan bukti di grafik |
| --- | --- | --- |
| Celah pertama 0,041. Pengaturannya? | μ=10 / μ=255 | μ=10. Celah pertama μ=255 adalah 0,005, dan tanpa companding 0,14. |
| Mana yang punya level di bawah 0,02? | μ=10 / μ=255 | μ=255. Level pertama dan keduanya 0,005 dan 0,015. Level pertama μ=10 baru 0,041. |
| μ=10 diganti μ=255. Celah pertama mengecil berapa kali? | Kurang dari 10× / Lebih dari 25× | Kurang dari 10×. 0,041 ÷ 0,005 ≈ 8 (tepatnya 8,6). Lebih dari 25× adalah lompatan dari tanpa companding, 0,14 ÷ 0,005 ≈ 30. |
| μ=255: celah dekat puncak 0,55. Dibanding 0,14? | Hampir 4× lebih kasar / Hampir 4× lebih teliti | Hampir 4× lebih kasar. 0,55 ÷ 0,14 ≈ 3,8, dan celah yang lebih lebar berarti noise kuantisasi lebih besar. |

## Soal cadangan dan penilaian

Pakai soal cadangan dengan level yang sama bila soal aktif dibatalkan karena gangguan koneksi.

- **Mudah.** "Mau bisikan jernih. Pilih?" dengan pilihan Pakai μ besar / Tanpa companding. Jawaban Pakai μ besar, karena celah pertama μ=255 adalah 0,005, sedangkan tanpa companding 0,14.
- **Sedang.** "Mana yang lebih teliti untuk bisikan?" dengan pilihan μ=10 / μ=255. Jawaban μ=255, karena jarak level pertamanya 0,005, sedangkan μ=10 masih 0,041. Tampilkan kedua bar "sinyal pelan" berdampingan.
- **Sulit.** "Celah pertama 0,14. Pengaturannya?" dengan pilihan Tanpa companding / μ=10. Jawaban Tanpa companding, karena 1/7 ≈ 0,14, sedangkan μ=10 memberi 0,041.

Poin mengikuti level yang dipilih di HP selama contoh 20 detik (Mudah, Sedang, atau Sulit, default Sedang). Hanya jawaban benar yang diberi peringkat menurut `receivedAt` server, di antara kedelapan pemain tanpa memisahkan level. Poin = max(5, 25 − (peringkat − 1) × langkah), dengan langkah Mudah 10, Sedang 7, Sulit 5. Lihat tabel poin di Proposal, bagian Skor, podium, dan alokasi waktu. Jawaban kosong atau salah bernilai nol dan tidak memakai peringkat. Benar tercepat selalu mendapat 25, sehingga nilai maksimum ronde ini tetap 100. Server menilai dengan kunci sesuai level pemain dan menyimpan level per pemain per ronde serta hasil per pemain per soal.

## Integrasi dan uji penerimaan

HP mengirim `answer.submit` dengan `questionId`, `submissionId`, dan `value`. Kirim ID opsi yang stabil meski urutan A/B diacak, misalnya `"kasar"` atau `"teliti"`, dan pada soal Sulit `"mu10"` atau `"mu255"`. Server menyimpan urutan tampil per soal. Laptop mendapat distribusi jawaban setelah tenggat. Server memisahkan nilai acuan, penjelasan, dan kunci dari data soal yang dikirim sebelum tenggat.

Ikuti konvensi prototipe M = 2^(bit−1)−1 untuk sisi positif. Pada 4 bit, M=7, celah linear 1/7 ≈ 0,143. Uji bahwa titik pertama setelah nol pada μ=255 lebih dekat daripada 0,143 dan titik ujung tetap 1. Gunakan klip sumber dan volume pemutaran yang sama pada perbandingan A/B. Host memulai audio dengan tombol Putar saat briefing.

Saat reveal, animasikan perjalanan satu sampel melalui compress, quantize, expand. Gunakan satu speaker laptop agar delapan pemutar HP tidak saling menutupi.
