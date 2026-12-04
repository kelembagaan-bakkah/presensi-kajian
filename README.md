# Presensi Kajian Pegawai

Web app presensi kajian berbasis lokasi. Pegawai memilih **Mulai** atau **Selesai**, mengisi **PIN** (nama yang sesuai PIN tampil otomatis, nama pegawai lain tidak ditampilkan), lalu presensi hanya bisa dicatat bila posisi GPS berada dalam radius **20 m** dari **Masjid Syarifah Shalihah** (-3.4331621, 114.845775). Semua data tersimpan di Google Sheets.

**Stack:** Next.js (App Router) + Google Apps Script + Google Sheets, deploy di Vercel.

```
Browser (GPS) -> Next.js /api/presensi -> Apps Script (validasi jarak, PIN, duplikat) -> Google Sheets
```

Jarak dihitung ulang di Apps Script, jadi validasi tidak hanya bergantung pada browser.

## 1. Siapkan Spreadsheet dan Apps Script

1. Buat Google Spreadsheet baru.
2. Buka **Extensions > Apps Script**, hapus isi default, tempel seluruh isi `gas/Code.gs`.
3. Pilih fungsi `setup` lalu klik **Run**, dan izinkan akses. Fungsi ini membuat sheet `Config`, `Pegawai`, `Presensi`, dan membuat `API_KEY`.
4. Buka **View > Logs** (atau Execution log), salin nilai `API_KEY`.
5. Klik **Deploy > New deployment > Web app**:
   - Execute as: **Me**
   - Who has access: **Anyone**
6. Salin URL Web App (berakhiran `/exec`).

Setiap mengubah `Code.gs`, buat **New deployment / Manage deployments > New version** agar perubahan aktif.

## 2. Isi data di spreadsheet

- **Config**: koordinat, `radiusMeter` (default 20), `maxAkurasi` (default 100 m), dan `toleransiMeter` (default 0). Ubah di sini tanpa deploy ulang.
- **Pegawai**: kolom `ID`, `Nama`, `Jabatan`, `PIN`. Ganti dua baris contoh dengan data asli. Kolom PIN berformat teks. PIN sebaiknya unik per pegawai; bila dua pegawai memakai PIN yang sama, setelah PIN diisi muncul pilihan nama yang hanya berisi pegawai dengan PIN itu.
- **Presensi**: terisi otomatis (Timestamp, Tanggal, Jam, pegawai, Jenis, koordinat, akurasi, jarak, status). Sheet ini juga menjadi sumber **Riwayat presensi** di bagian bawah halaman.

## Riwayat dan export Excel

- Riwayat tampil 10 baris per halaman, dengan tombol Sebelumnya dan Berikutnya. Pilih tanggal untuk melihat hari lain.
- Tombol **Excel** mengunduh `riwayat-presensi-yyyy-mm-dd.xlsx` berisi semua pegawai pada tanggal terpilih (bukan hanya halaman yang tampil): No, Nama, Jabatan, Mulai, Selesai, Durasi, Status. File dibuat di server Next.js memakai paket `exceljs`, jadi jalankan `npm install` setelah memperbarui proyek.

## Presensi marbot masjid (halaman `/marbot`)

> **Batas tegas: jam kerja marbot yang dihitung tidak boleh lebih dari 9 jam (540 menit) per hari.** Batas ini berlaku pada menit yang dikreditkan, total di riwayat, Excel, dan rentang Jam Masuk sampai Jam Keluar di sheet rekap. Kelebihan tidak dihitung.

Marbot presensi pada setiap shift di sheet **JadwalMarbot**. Jadwal totalnya 11 jam, tetapi yang dihitung maksimal 9 jam per hari. Lokasi dan radius memakai pengaturan yang sama dengan kajian (sheet Config).

| No | Shift | Jam | Durasi |
|---|---|---|---|
| 1 | Pagi | 04.30 - 07.30 | 3 jam |
| 2 | Siang | 10.30 - 13.30 | 3 jam |
| 3 | Sore | 15.00 - 16.00 | 1 jam |
| 4 | Malam | 17.30 - 21.30 | 4 jam |
| | Jumlah jadwal | | 11 jam |
| | Maksimal dihitung | | 9 jam |

Cara batas 9 jam bekerja: saat marbot presensi, menit yang dikreditkan dikurangi bila totalnya hari itu akan melewati batas. Contoh: hadir tepat waktu di empat shift = 3 + 3 + 1 + 4 = 11 jam, tercatat 9 jam (shift Malam dikreditkan 2 jam). Riwayat dan Excel juga membatasi total harian ke 9 jam. Batas ini bisa diubah di sheet **Config** pada kunci `marbotMaksJam` (dalam jam, `0` = tanpa batas).

Sheet yang dibuat otomatis oleh `setup()`:

- **Marbot**: `ID`, `Nama`, `PIN`. Ganti dua baris contoh dengan data asli.
- **JadwalMarbot**: `No`, `Shift`, `Kegiatan`, `Mulai`, `Selesai`, `Durasi (menit)`, `Keterangan`, `Break`. Tulis jam sebagai teks, mis. `04:30`. Durasi dihitung otomatis. `Kegiatan` boleh kosong (nama sesi memakai nama shift). Isi kolom `Break` (mis. `Break`) bila setelah sesi itu ada waktu istirahat. Kolom dibaca berdasarkan nama header. Jadwal dapat diubah kapan saja tanpa deploy ulang.
- **PresensiMarbot**: satu baris per sesi per marbot: data **masuk** di kolom A sampai O (waktu, sesi, kegiatan, status, menit dikreditkan, koordinat, jarak, shift) dan data **keluar** di kolom P sampai T (jam keluar, koordinat, akurasi, jarak).
- **rekap-presensi-marbot**: kolom `Timestamp`, `ID Pegawai`, `Nama`, `Jam Masuk`, `Jam Keluar`. Hanya **satu baris per marbot per hari**, berapa pun sesi yang sudah dipresensi. Baris dibuat saat presensi pertama hari itu dan diperbarui setiap presensi berikutnya.
  - `Jam Masuk`: jam presensi **masuk** paling awal hari itu.
  - `Jam Keluar`: jam presensi **keluar** paling akhir hari itu; kosong bila belum ada sesi yang keluar (sesi yang lupa keluar tidak punya jam keluar). Selisih dengan Jam Masuk tidak boleh lebih dari 9 jam; bila lebih, Jam Keluar = Jam Masuk + 9 jam (batas mengikuti `marbotMaksJam` di sheet Config). Contoh: masuk 04:30:12 dan keluar terakhir 21:30:00 menjadi keluar 13:30:12.
  - `Timestamp`: waktu aktivitas terakhir (masuk atau keluar) hari itu.
  - Untuk mengisi rekap dari data presensi yang sudah ada, jalankan fungsi `bangunUlangRekapMarbot` sekali dari editor Apps Script. Fungsi ini menyusun ulang seluruh isi sheet rekap dari PresensiMarbot dan aman diulang.

Aturan presensi (server yang menentukan sesi dari jam WITA, bukan pilihan marbot). Setiap sesi punya **presensi masuk** dan **presensi keluar**; keluar menandai sesi berakhir. Di halaman `/marbot` pilih **Masuk** atau **Keluar**, lalu isi nama dan PIN.

Masuk:
- Sesi dibuka `marbotBukaSebelumMenit` (default 15) menit sebelum jam mulai dan tertutup saat jam selesai.
- Masuk sampai `marbotToleransiMenit` (default 10) menit setelah jam mulai dinilai **Tepat waktu**; lebih dari itu **Terlambat**.
- Satu sesi hanya bisa masuk satu kali per marbot per hari.

Keluar:
- Berlaku untuk sesi yang sudah masuk dan belum keluar (yang paling awal dulu). Toleransi presensi keluar adalah **5 menit setelah sesi berakhir** (`marbotKeluarSetelahMenit`). Lokasi dan PIN diperiksa seperti presensi masuk.
- Menit dihitung dari awal kredit sampai jam keluar, paling banyak sampai sesi berakhir. Tepat waktu mulai dari jam mulai sesi; terlambat mulai dari jam masuk. Keluar sebelum sesi berakhir, di luar toleransi `marbotToleransiMenit`, memotong menit sampai jam keluar; dalam toleransi dihitung sampai akhir sesi.
- **Lupa presensi keluar:** bila sampai 5 menit setelah sesi berakhir marbot belum keluar, menit sesi itu dihitung **1/3 dari durasi sesi** (mis. sesi 3 jam menjadi 60 menit, sesi 1 jam menjadi 20 menit). Bila menit yang dikreditkan sebelumnya lebih kecil dari 1/3 itu (mis. masuk sangat terlambat), yang dipakai nilai yang lebih kecil. Sesi tersebut ditandai `Lupa keluar` di kolom U sheet PresensiMarbot dan tidak bisa lagi dikeluarkan.
- Sebelum batas keluar lewat, menit dikreditkan sementara seperti bila marbot bertahan sampai sesi berakhir (kolom U = `Menunggu`). Perubahan ke 1/3 diproses otomatis setiap ada presensi atau riwayat dibuka. Agar tetap terproses walau tidak ada yang membuka aplikasi, jalankan `pasangPemicuFinalisasi` sekali dari editor Apps Script (pemicu tiap 10 menit, memanggil `finalisasiLupaKeluar`).
- Batas 9 jam per hari tetap berlaku pada total menit, dan dihitung setelah sesi yang lupa keluar diubah menjadi 1/3.
- Presensi lama sebelum fitur keluar (kolom U kosong) tidak diubah.

- Riwayat menampilkan semua marbot terdaftar, termasuk yang belum hadir, 10 baris per halaman. Tombol **Excel** menghasilkan dua sheet: Ringkasan (per marbot) dan Detail (per sesi, lengkap dengan shift, kegiatan, jam masuk, dan jam keluar). Titik kehadiran yang belum keluar tampak lebih pudar, dan tooltipnya menulis "belum keluar" atau "lupa keluar".

## Alur presensi kajian

1. Pilih jenis presensi (Mulai atau Selesai).
2. Isi PIN. Setelah berhenti mengetik, aplikasi mencari nama yang PIN-nya cocok dan menampilkannya. Daftar nama semua pegawai tidak lagi dikirim ke browser.
3. Pastikan lokasi sesuai, lalu klik **Catat presensi**. Server tetap memeriksa ulang PIN, jarak, dan duplikat.

Pencarian nama dibatasi 10 percobaan PIN yang tidak cocok per 10 menit per alamat IP, supaya PIN tidak bisa ditebak untuk mengetahui nama. Hanya PIN dengan panjang yang dipakai pegawai yang dihitung sebagai percobaan. Bila banyak pegawai memakai Wi-Fi yang sama, batas ini dihitung bersama untuk IP tersebut.

## Rekap presensi pegawai (bagian Riwayat, tab Rekap)

Di halaman utama, bagian **Riwayat presensi** punya dua tab: **Harian** (tampilan lama per tanggal) dan **Rekap**.

- Pilih rentang tanggal lewat **Dari** dan **Sampai** lalu **Tampilkan**, atau pakai tombol cepat: Bulan ini, Bulan lalu, 3 bulan, Tahun ini. Rentang maksimal 1 tahun. Nama bisa dicari lewat kotak pencarian.
- Setiap pegawai tampil sebagai kartu (10 per halaman) berisi rincian per tanggal: jam **Mulai** dan **Selesai**. Di akhir kartu ada **jumlah hadir per bulan** (hadir dari jumlah hari kajian pada bulan itu) dan **Total hadir**. Tombol **Tutup semua / Buka semua** melipat atau membuka kartu.
- Di akhir halaman ada tabel **Jumlah hadir per bulan** untuk semua pegawai: baris per pegawai, kolom per bulan, kolom Total, baris **Hari kajian** di atas dan baris **Jumlah hadir** di bawah.
- **Hadir** berarti pegawai punya minimal satu presensi (Mulai atau Selesai) pada tanggal itu. **Hari kajian** berarti tanggal yang ada pegawai yang presensi. Pegawai yang tidak presensi sama sekali tetap tampil dengan total 0.
- Tombol **Excel** mengunduh `rekap-presensi-<dari>_<sampai>.xlsx` dengan dua sheet: **Rincian** (satu baris per pegawai per tanggal) dan **Rekap Bulanan** (jumlah hadir per bulan, total dihitung dengan rumus SUM).
- Data dibaca lewat aksi `rekap` di Apps Script (tanpa lock, cache 30 detik) sehingga tidak mengganggu presensi yang sedang berlangsung.

### Rekap serupa untuk marbot dan kajian bulanan

- **Presensi marbot** (`/marbot`): bagian Riwayat punya tab **Harian** dan **Rekap**. Rincian per marbot per tanggal berisi Sesi (mis. 3/4), Waktu (menit dihitung, dibatasi maksimal harian), jam Masuk pertama, dan jam Keluar terakhir. Di akhir kartu dan di tabel penutup ada jumlah hari hadir dan total waktu per bulan. Excel berisi tiga sheet: **Rincian**, **Rekap Bulanan** (hari hadir), **Waktu per Bulan** (jam). Sesi yang lupa keluar diproses lebih dulu seperti pada riwayat harian.
- **Kajian bulanan** (`/kajian-bulanan`): panel **Rekap presensi kajian bulanan** di bagian bawah halaman, bawaan Januari sampai hari ini (tombol cepat: Tahun ini, Tahun lalu, 6 bulan, 3 bulan). Rincian per peserta berisi tanggal beserta jam Mulai dan Selesai. Jumlah hadir per bulan bernilai 1 bila peserta presensi pada bulan itu, dibandingkan dengan jumlah bulan yang kajiannya terlaksana. Excel berisi sheet **Rincian** dan **Rekap Bulanan**.
- Aksi Apps Script baru: `marbot_rekap` dan `kb_rekap` (tanpa lock, cache 30 detik). Rentang tanggal maksimal 1 tahun.
- Catatan privasi: rekap menampilkan nama dan kehadiran semua peserta kepada siapa saja yang memiliki tautan halaman, sama seperti riwayat kajian pegawai dan marbot. Halaman kajian bulanan sebelumnya tidak menampilkan daftar nama, jadi pertimbangkan membatasi akses halaman bila itu tidak diinginkan.

## Presensi kajian bulanan (halaman `/kajian-bulanan`)

Presensi untuk kajian yang diadakan sebulan sekali. Pesertanya adalah sheet **Pegawai1**, bukan sheet Pegawai.

Alur: pilih jenis presensi **Mulai** atau **Selesai**, isi **PIN**, nama peserta yang cocok tampil otomatis (nama peserta lain tidak ditampilkan), pastikan lokasi sesuai, lalu **Catat presensi**. Lokasi dan radius memakai pengaturan yang sama dengan kajian (sheet Config). Presensi hanya diterima pada **pukul 12.30 sampai 14.30 WITA** (dibuka tepat 12.30, ditutup tepat 14.30); di luar jam itu tombol dinonaktifkan dan server menolak. Jam ini bisa diubah lewat kunci `kbBuka` dan `kbTutup` di sheet Config (format `HH:mm`). Setiap peserta hanya bisa presensi **Mulai satu kali dan Selesai satu kali per bulan**; presensi ganda untuk jenis yang sama ditolak dan menampilkan tanggal serta jam presensi sebelumnya. Pencarian nama dibatasi 10 percobaan PIN yang tidak cocok per 10 menit per IP, sama seperti kajian pegawai.

Tiga sheet yang dipakai:

- **Pegawai1** (peserta): header `ID`, `Nama`, `Jabatan`, `PIN`. Kolom dibaca berdasarkan nama header, jadi urutan kolom bebas. Kolom `Nama` dan `PIN` wajib ada; `ID` dan `Jabatan` boleh kosong (bila `ID` kosong, nama dipakai sebagai ID). Peserta tanpa PIN tetap muncul di rekap tetapi belum bisa presensi. Bila sheet ini belum ada, `setup()` membuatnya dengan dua baris contoh; bila sudah ada, isinya tidak diubah. Kolom PIN sebaiknya berformat teks.
- **respon-kajian-bulanan** (hasil respon): satu baris per presensi, kolom `Timestamp (WITA)`, `Bulan`, `Tanggal`, `Jam (WITA)`, `ID Pegawai`, `Nama`, `Jabatan`, `Latitude`, `Longitude`, `Akurasi (m)`, `Jarak (m)`, `Status`, `Jenis` (Mulai atau Selesai). Baris lama tanpa `Jenis` dianggap Mulai.
- **rekap-kajian-bulanan** (rekap): satu blok per tahun. Baris per peserta, kolom `Jan` sampai `Des`, lalu `Jumlah Hadir`, `Bulan Terlaksana`, dan `Persentase`, dengan baris **JUMLAH HADIR** di akhir tiap tahun. Isi sel bulan:
  - `Hadir`: peserta presensi (Mulai atau Selesai) pada bulan itu.
  - `Tidak hadir`: bulan sudah lewat, kajiannya terlaksana (ada peserta yang presensi), tetapi peserta ini tidak.
  - `Belum hadir`: bulan berjalan dan peserta belum presensi.
  - kosong: bulan tanpa kajian (belum ada yang presensi).
  - `Bulan Terlaksana` adalah jumlah bulan pada tahun itu yang punya minimal satu presensi, dan `Persentase` = Jumlah Hadir / Bulan Terlaksana.

Rekap disusun ulang otomatis setiap ada presensi. Bila Anda mengubah isi Pegawai1 atau mengedit sheet respon secara manual, jalankan fungsi `bangunUlangRekapKajianBulanan` dari editor Apps Script. Jangan mengetik langsung di sheet rekap karena isinya akan ditimpa saat disusun ulang.

## Ketahanan saat trafik tinggi

Apps Script membatasi sekitar 30 eksekusi bersamaan; di atas itu Google mengembalikan error 503. Untuk menghindarinya:

- **Aksi baca tidak antre di lock.** Pencarian nama lewat PIN (`cari_pegawai`, `kb_cari`) tidak lagi memakai lock global. Hanya aksi yang menulis sheet yang memakai lock, dan bila lock tidak didapat dalam 20 detik, Apps Script membalas `busy` (belum ada yang tertulis) lalu Next.js mencoba lagi sendiri.
- **Cache di Apps Script** (CacheService): Config 60 detik, daftar Pegawai dan Pegawai1 120 detik, riwayat per tanggal 30 detik (dihapus otomatis saat ada presensi baru), ringkasan kajian bulanan 15 detik. Bila Anda mengubah Config, PIN, atau daftar pegawai dan ingin langsung berlaku, jalankan fungsi `bersihkanCache` dari editor Apps Script; kalau tidak, perubahan berlaku dalam maksimal 2 menit.
- **Rekap kajian bulanan tidak disusun saat presensi.** Dulu setiap presensi menyusun ulang seluruh rekap sambil memegang lock, sehingga antrean menumpuk. Sekarang presensi hanya menandai, dan pemicu per menit (`bangunRekapKBBerkala`, dipasang oleh `setup()`) menyusunnya. Rekap bisa terlambat sampai sekitar 1 menit. Jika pemicu belum terpasang, jalankan `pasangPemicuRekapKB` dari editor dan izinkan aksesnya.
- **Cache CDN Vercel** untuk konfigurasi (60 detik), riwayat penyegaran otomatis (15 detik, dengan jitter waktu antar klien), dan ringkasan kajian bulanan saat halaman dibuka (10 detik). Setelah peserta mencatat presensi, riwayat dan ringkasan diminta tanpa cache sehingga langsung terlihat.
- **Percobaan ulang di Next.js** (`lib/gas.js`): maksimal 3 kali dengan jeda bertambah dan acak, batas waktu 9 detik per percobaan. Aksi baca diulang untuk 429, 5xx, dan halaman error Google. Aksi tulis hanya diulang bila pasti belum diproses (429, 503, atau `busy`), supaya presensi tidak tercatat ganda. Bila akhirnya tetap sibuk, peserta melihat pesan "Server sedang ramai. Coba lagi dalam beberapa detik." dan boleh menekan tombol lagi.
- `maxDuration` 30 detik di setiap route API agar fungsi Vercel tidak terputus saat menunggu antrean.

## Memperbarui dari versi sebelumnya

Update kajian bulanan jam 12.30 sampai 14.30 dengan Mulai/Selesai, perbaikan trafik tinggi, dan rekap rentang tanggal (pegawai, marbot, kajian bulanan): tempel `gas/Code.gs` terbaru, jalankan `setup()` (menambah kunci Config `kbBuka`, `kbTutup`, kolom `Jenis` di respon-kajian-bulanan, dan pemicu rekap per menit; data lama aman; setujui izin pemicu bila diminta), lalu **Deploy > Manage deployments > Edit > New version** sebelum men-deploy Next.js.

1. Ganti isi Apps Script dengan `gas/Code.gs` terbaru, lalu jalankan `setup()` sekali lagi. Fungsi ini menambah kunci Config baru, membuat sheet Marbot, JadwalMarbot, dan PresensiMarbot, serta mengubah `maxAkurasi` dari 50 menjadi 100 bila masih nilai lama. Data yang sudah ada tidak dihapus.
   `setup()` menulis ulang sheet **JadwalMarbot** dengan jadwal bawaan di atas satu kali setiap jadwal bawaan diganti versi (termasuk pada pembaruan ini). Perubahan jadwal yang Anda buat manual di sheet itu akan tertimpa saat itu, jadi catat dulu bila perlu; setelahnya `setup()` tidak menimpa lagi. Kunci `marbotMaksJam` ditambahkan otomatis ke sheet Config. Sheet **PresensiMarbot** hanya diubah header-nya (kolom G menjadi `Kegiatan`, kolom O `Shift`, dan kolom P sampai T untuk data keluar ditambahkan); data presensi lama tetap ada. Kolom U (`Status Keluar`) ditambahkan. Kunci `marbotKeluarSetelahMenit` ditambahkan ke Config; bila nilainya masih 60 dari versi sebelumnya, `setup()` mengubahnya menjadi 5. Kunci `marbotKeluarWajib` dari versi sebelumnya tidak dipakai lagi dan boleh dihapus. Setelah itu jalankan `bangunUlangRekapMarbot` bila ingin menyusun ulang sheet rekap.
2. **Deploy > Manage deployments > Edit > New version** agar kode baru aktif. URL tidak berubah. Lakukan langkah 1 dan 2 **sebelum** men-deploy Next.js, karena halaman kajian yang baru memakai aksi `cari_pegawai` dan halaman kajian bulanan memakai aksi `kb_*` di Apps Script. `setup()` juga membuat sheet respon-kajian-bulanan dan rekap-kajian-bulanan, serta sheet Pegawai1 bila belum ada (yang sudah ada tidak diubah).
3. **Zona waktu WITA**: di Apps Script buka **Project Settings (ikon roda gigi)**, centang **Show "appsscript.json" manifest file in editor**, lalu pastikan `"timeZone": "Asia/Makassar"` (contoh ada di `gas/appsscript.json`). Fungsi `setup()` juga menyetel zona waktu spreadsheet ke WITA. Cek manual di spreadsheet: **File > Settings > Time zone** harus `(GMT+08:00) Makassar`.
4. Ganti `public/logo.png` dan `app/icon.png` bila logo berubah.

## 3. Jalankan di VS Code

```bash
npm install
cp .env.example .env.local   # isi GAS_URL dan API_KEY
npm run dev
```

Buka http://localhost:3000. Geolocation butuh HTTPS, tetapi `localhost` tetap diizinkan browser. Untuk uji dari HP, gunakan URL Vercel.

## 4. Simpan ke GitHub

```bash
git init
git add .
git commit -m "Presensi kajian pegawai"
git branch -M main
git remote add origin https://github.com/USERNAME/presensi-kajian.git
git push -u origin main
```

`.env.local` sudah masuk `.gitignore`.

## 5. Deploy ke Vercel

1. Di Vercel: **Add New > Project**, impor repo GitHub.
2. Isi **Environment Variables**: `GAS_URL` dan `API_KEY`.
3. Klik **Deploy**. Setiap `git push` ke `main` akan otomatis deploy ulang.

## Bila GPS masih dinilai lemah

- Laptop atau PC tidak punya GPS. Browser memakai Wi-Fi atau IP dengan akurasi ratusan meter, sehingga selalu ditolak. Gunakan HP.
- Di HP: aktifkan GPS dengan mode akurasi tinggi, dan izinkan lokasi presisi (iPhone: Precise Location) untuk browser.
- Di dalam bangunan, dekati jendela atau pintu dan tunggu 10 sampai 20 detik. Aplikasi menggabungkan pembacaan 15 detik terakhir sehingga hasilnya makin stabil.
- Bila akurasi sudah baik tetapi jarak tampak berbeda 5 sampai 15 m dari kenyataan, isi `toleransiMeter` di sheet Config (misalnya 10). Batas presensi menjadi radius ditambah toleransi.

## Catatan keamanan

- GPS di browser tetap bisa dipalsukan (aplikasi fake GPS). PIN, batas akurasi, pencegahan presensi ganda, dan pembatasan percobaan PIN (5 kali per 10 menit) mengurangi risikonya, tetapi tidak menghilangkannya.
- `GAS_URL` dan `API_KEY` hanya dipakai di server Next.js, tidak dikirim ke browser.
- Ganti PIN contoh sebelum dipakai.
- Riwayat presensi (nama, jabatan, jam mulai dan selesai) dapat dilihat siapa pun yang memiliki URL web. PIN dan koordinat tidak ditampilkan.
