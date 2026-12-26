# HR — Management Housing Analytic

WebApp manajemen hunian berbasis React + TypeScript + Vite, Google Apps Script + Google Sheets, dan Three.js untuk Builder 2D/3D.

## Perubahan utama paket ini

- Login memakai versi HR HUB terbaru: logo orbit, kartu login ringkas, background pixel-art, login Cloud Google Apps Script, tes koneksi, dan pengaturan tema. Tidak ada tombol Mode Lokal / Preview Offline pada LoginPage.
- Menu **Unit Wilayah Housing** menyatukan Data Perumahan, Inventaris, Kelayakan, dan Data Penghuni. Keempatnya memakai alur kartu Wilayah → Tipe Rumah → Nomor Rumah.
- Satu unit rumah dibuat sekali pada Data Perumahan. Inventaris, Kelayakan, Penghuni, Catat Visit, dan objek Builder mengacu pada `unit_id` yang sama.
- Dashboard memakai ringkasan aktual tanpa filter Periode/Oktober/November.
- Inventaris mempunyai tampilan Checklist Unit serta Standar Template. Standar inventaris hanya tampil untuk Admin (kelola) dan HROPS (baca saja); KTU dan HRPA tidak mendapat tampilan master standar.
- Import/Export Excel per modul berada di Unit Wilayah Housing. Template sederhana, dapat memuat beberapa wilayah yang diizinkan akun, dan import menampilkan pratinjau sebelum masuk antrean draf.
- Catat Visit memakai langkah kartu Wilayah → Tipe Rumah → Nomor Rumah → form banyak temuan.
- Modal dipusatkan menggunakan React Portal dan batas tinggi mengikuti viewport.
- Builder menggunakan kamera perspektif untuk 3D dan kamera ortografis untuk 2D, dengan kontrol navigasi, pemilihan, dan pemindahan objek.

## Wilayah dan tipe rumah awal

22 kode awal: `K05, K06, K07, K09, K10, K11, K12, K13, K14, K15, K18, K19, K21, K23, K24, K25, K26, K27, K28, K29, K33, K34`.

Admin dapat menambahkan kode wilayah baru seperti `K39` melalui **Pengaturan → Master Wilayah**. Wilayah tidak dihapus jika sudah pernah dipakai; nonaktifkan untuk mempertahankan histori.

Tipe rumah: `GH`, `CM`, `C`, `D`, `D+`, `E`.

## Hak akses wilayah dan Budget

- Admin, HRPA, HROPS: cakupan seluruh wilayah aktif.
- KTU: hanya wilayah yang ditugaskan pada akun.
- Budget: Admin dapat mengelola; HROPS hanya baca; HRPA dan KTU tidak mendapat akses.
- Master standar inventaris: Admin mengelola; HROPS melihat; HRPA dan KTU tidak melihat menu standar.
- Backend Apps Script tetap memvalidasi role dan wilayah pada permintaan sinkronisasi.

## Menjalankan lokal

1. Install Node.js LTS.
2. Buka folder proyek ini di VS Code.
3. Jalankan `npm install`.
4. Jalankan `npm run typecheck`.
5. Jalankan `npm run build`.
6. Jalankan `npm run dev` untuk membuka WebApp lokal.

## Menghubungkan Google Apps Script

Endpoint bawaan frontend dipertahankan:

`https://script.google.com/macros/s/AKfycbwc17XkHoqmkg0G8LaRxTzCPK6_C-YH49a8EYfB1cpxRLbkyWiU2WW3rkAXYwYI9BFz/exec`

Baca `docs/PANDUAN_IMPLEMENTASI_DAN_MIGRASI.md` sebelum mengganti backend atau menjalankan `setupDatabase()`.

## Excel

- Template operasional per modul diunduh dari masing-masing modul pada **Unit Wilayah Housing**.
- `templates/Template_Import_Export_HR_Housing_Analytic.xlsx` adalah template referensi dengan empat sheet data dan sheet Petunjuk.
- `Import / Export Global` tetap disediakan untuk arsip multi-sheet dan import rekap ringkasan legacy; bukan jalur import detail unit.
- Login hanya melalui autentikasi Cloud Apps Script. Tombol Mode Lokal / Preview Offline tidak disertakan pada LoginPage.

## Batasan yang perlu diketahui

Paket ini adalah baseline pengembangan terbaru, bukan pernyataan bahwa semua fitur lanjutan sudah siap produksi. Standar bobot inventaris tipe E belum tersedia di sumber awal. Bobot komponen dan faktor kondisi kelayakan perlu ditentukan Admin berdasarkan standar yang disetujui. Lampiran foto Catat Visit, Service Request HRPA → HROPS yang lengkap, pemantauan biaya/teknisi sampai selesai, serta pengujian end-to-end produksi masih memerlukan pekerjaan lanjutan. Lihat `RINGKASAN_PERUBAHAN_DAN_BATASAN.md`.
