# Kejar Kurva · Delta Modulation

**PIC Rizki · Ronde 5 dari 5**

Kirim satu bit untuk menggerakkan tangga ke arah target. Keputusan ditentukan oleh posisi target terhadap tangga saat ini, sehingga arah gerak kurva asli saja belum cukup.

## Materi dan komponen yang dibangun

Gunakan grafik target, stepGame, dan tombol naik/turun dari Games delta modulation.html. Adaptasi menjadi empat langkah dengan target yang sudah ditentukan untuk satu kelompok.

Mulai dari tinggi acuan 0. Jika target ≥ acuan, bit 1 dan tinggi baru = acuan + Δ. Jika target lebih rendah, bit 0 dan tinggi baru = acuan − Δ. Semua HP pada level yang sama lanjut dari tinggi acuan level itu, hasil keputusan benar. Simpan pilihan pemain untuk umpan balik per langkah. Paket contoh memakai Δ = 0,25.

## Pengalaman satu ronde

Laptop menandai tinggi tangga terakhir dengan garis horizontal dan target berikutnya dengan titik bernomor. HP memiliki dua tombol besar ▲ 1 dan ▼ 0. Setelah tenggat, tunjukkan segmen yang benar dan satu segmen putus-putus jika ada pemain memilih arah lain.

Host memperagakan satu contoh bebas skor sebelum sesi kompetisi. Server membuka empat soal berurutan selama lima detik per soal. Delapan lintasan pemain di proyektor cukup menunjukkan siapa yang sudah mengunci. Saat waktu habis, HP menampilkan hasil pribadi dan laptop menyimpan hasil kedelapan pemain untuk rekap lima detik di akhir ronde.

## Paket soal siap pakai

Tiap slot soal punya tiga versi. Pemain mendapat versi sesuai level yang dipilih selama contoh, dan ketiga versi dibuka serta ditutup bersamaan. Proyektor menggambar tangga versi Sedang, sedangkan target dan tangga Mudah serta Sulit tampil di grafik kecil HP. Tiap level punya rangkaian tangga acuan sendiri, semuanya mulai dari 0 dengan Δ = 0,25. Mudah meletakkan target jauh dari tangga, minimal 0,75. Sulit membuat arah gerak target menipu. Target naik padahal masih di bawah tangga, atau turun padahal masih di atas tangga.

**Mudah**

| Langkah dan target | Acuan sebelum tap | Bit dan tinggi berikutnya |
| --- | --- | --- |
| 1 · −0,80 | 0,00 | 0 → −0,25 |
| 2 · −1,00 | −0,25 | 0 → −0,50 |
| 3 · +0,60 | −0,50 | 1 → −0,25 |
| 4 · +0,90 | −0,25 | 1 → 0,00 |

**Sedang**

| Langkah dan target | Acuan sebelum tap | Bit dan tinggi berikutnya |
| --- | --- | --- |
| 1 · +0,60 | 0,00 | 1 → +0,25 |
| 2 · +0,40 | +0,25 | 1 → +0,50 meskipun target menurun dari +0,60. |
| 3 · +0,10 | +0,50 | 0 → +0,25 |
| 4 · −0,20 | +0,25 | 0 → 0,00 |

**Sulit** (target sebelum langkah 1 adalah −0,50, ditampilkan sebagai titik pudar)

| Langkah dan target | Acuan sebelum tap | Bit dan tinggi berikutnya |
| --- | --- | --- |
| 1 · −0,20 | 0,00 | 0 → −0,25 meskipun target naik dari −0,50. |
| 2 · −0,70 | −0,25 | 0 → −0,50 |
| 3 · −0,60 | −0,50 | 0 → −0,75 meskipun target naik dari −0,70. |
| 4 · −0,65 | −0,75 | 1 → −0,50 meskipun target turun dari −0,60. |

## Soal cadangan dan penilaian

Pakai soal cadangan dengan level yang sama bila soal aktif dibatalkan karena gangguan koneksi. Ketiganya memakai satu keputusan dengan Δ = 0,25.

- **Mudah.** Tangga saat ini 0,00, target −0,90. Jawaban turun ke −0,25.
- **Sedang.** Target sebelumnya 0,80, target sekarang 0,65, tangga saat ini 0,50. Jawaban naik ke 0,75. Tunjukkan mengapa melihat arah target saja menghasilkan bit yang salah.
- **Sulit.** Target sebelumnya −0,90, target sekarang −0,40, tangga saat ini −0,25. Jawaban turun ke −0,50, meskipun target naik.

Poin mengikuti level yang dipilih di HP selama contoh 20 detik (Mudah, Sedang, atau Sulit, default Sedang). Hanya jawaban benar yang diberi peringkat menurut `receivedAt` server, di antara kedelapan pemain tanpa memisahkan level. Poin = max(5, 25 − (peringkat − 1) × langkah), dengan langkah Mudah 10, Sedang 7, Sulit 5. Lihat tabel poin di Proposal, bagian Skor, podium, dan alokasi waktu. Jawaban kosong atau salah bernilai nol dan tidak memakai peringkat. Benar tercepat selalu mendapat 25, sehingga nilai maksimum ronde ini tetap 100. Server menilai dengan kunci sesuai level pemain dan menyimpan level per pemain per ronde serta hasil per pemain per soal.

## Integrasi dan uji penerimaan

HP mengirim `answer.submit` dengan `questionId`, `submissionId`, dan `value`. Kirim string "1" atau "0". Server memakai indeks langkah dan tangga acuan dalam bank untuk menilai. Laptop mendapat distribusi jawaban setelah tenggat. Server memisahkan nilai acuan, penjelasan, dan kunci dari data soal yang dikirim sebelum tenggat.

Uji bit acuan Sedang 1100 menghasilkan tinggi 0,25, 0,50, 0,25, 0. Bit acuan Mudah 0011 menghasilkan −0,25, −0,50, −0,25, 0, dan bit acuan Sulit 0001 menghasilkan −0,25, −0,50, −0,75, −0,50. Pemain yang salah pada langkah pertama tetap melihat acuan 0,25 untuk langkah kedua. Pada target tepat sama gunakan konvensi naik seperti prototipe dan jelaskan saat latihan. Hindari kasus seri ini di bank kompetisi.

Saat rekap, putar ulang empat langkah. Sorot bahwa 1 berarti naik sebesar Δ. Bandingkan dengan encoding PCM sebelumnya, saat satu kata biner mewakili indeks level absolut.
