# Informasi Paket Full Pack Terbaru

**Nama aplikasi:** HR — Management Housing Analytic  
**Basis kode:** SIM_MESS Full Pack sumber yang diberikan pengguna, diperbarui dengan LoginPage HR HUB terbaru.  
**Versi proyek:** 2.0.0

## Isi paket

- Frontend React + TypeScript + Vite.
- Backend Google Apps Script pada `apps-script/Code.gs` dan `apps-script/appsscript.json`.
- LoginPage HR HUB terbaru: background pixel art, emblem HR HUB ber-orbit, login Cloud Apps Script, tes koneksi, dan tema terang/gelap. Tidak ada Mode Lokal / Preview Offline pada LoginPage.
- Pusat navigasi Unit Wilayah Housing untuk Data Perumahan, Inventaris, Kelayakan, dan Data Penghuni.
- Template Excel operasional di folder `templates/`.
- README, panduan setup Admin, deployment, implementasi, dan catatan batasan.

## Pemeriksaan yang dilakukan saat paket disusun

- 33 file TypeScript/TSX diproses melalui TypeScript `transpileModule`: tidak ditemukan diagnostic sintaks.
- `apps-script/Code.gs` diperiksa menggunakan `node --check`: lolos parser JavaScript.
- Endpoint pada `src/config/appConfig.ts`, `.env.example`, dan dokumentasi disamakan dengan endpoint yang tertanam di proyek.
- Struktur ZIP diperiksa dengan `unzip -t` setelah dibuat.

## Pemeriksaan yang belum dapat diklaim lulus

Dependensi npm tidak berhasil dipasang pada lingkungan pembuatan paket karena proses instalasi tidak selesai. Karena itu `npm run typecheck` penuh dan `npm run build` Vite belum dapat diverifikasi di lingkungan ini. Pemeriksaan sintaks di atas bukan pengganti kedua proses tersebut.

Setelah ZIP diekstrak pada komputer pengembang, jalankan dari folder proyek:

```powershell
npm install
npm run typecheck
npm run build
npm run dev
```

## Penting sebelum deployment Apps Script

1. Buat backup Google Spreadsheet yang sedang digunakan.
2. Pastikan Script Property `SPREADSHEET_ID` menunjuk Spreadsheet yang benar. Properti ini mengesampingkan ID bawaan dalam `Code.gs`.
3. Jika sheet `Users` benar-benar kosong, isi Script Property `INITIAL_ADMIN_PASSWORD` dengan password awal minimal 10 karakter sebelum `setupDatabase()` dijalankan. Source code tidak lagi menyimpan password Admin default.
4. `setupDatabase()` menambah sheet/header yang kurang; kode paket tidak dimaksudkan untuk menghapus transaksi lama.
5. Cocokkan backend yang akan di-deploy dengan project Apps Script dan spreadsheet yang benar. Uji dengan spreadsheet cadangan terlebih dahulu.

## Batasan fungsional yang masih diketahui

- Template standar inventaris tipe E belum tersedia pada data sumber. Tidak ada bobot atau Qty standar E yang dibuat berdasarkan asumsi.
- Bobot komponen dan skor kondisi Kelayakan belum ditentukan. Skor kelayakan baru muncul setelah konfigurasi resmi lengkap dan total bobot 100%.
- Catat Visit sudah terkait unit dan mendukung banyak temuan, tetapi upload foto lampiran visit belum selesai.
- Service Request HRPA → HROPS secara lengkap, termasuk revisi, approval, teknisi/vendor, biaya aktual, foto penyelesaian, dan audit status, masih memerlukan pengembangan.
- Pengajuan inventaris dari QR, verifikasi identitas penghuni, dan selfie kamera belum lengkap.
- Monitor Admin granular, sesi, force logout, serta audit keamanan penuh belum selesai.
- Budget memiliki pembatasan role, tetapi alur pagu, komitmen, realisasi, dan sisa anggaran belum lengkap.
- Builder 2D/3D sudah memiliki kamera, pemilihan, dan pemindahan dasar, tetapi harus diuji langsung di desktop dan perangkat mobile sebelum digunakan untuk layout operasional.
- Apps Script belum di-deploy atau diuji terhadap Spreadsheet produksi dalam proses pembuatan paket ini.

**Paket ini adalah baseline pengembangan terbaru yang sudah dikonsolidasikan, bukan sertifikasi bahwa seluruh fitur lanjutan sudah siap produksi.**
