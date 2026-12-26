# HR — Management Housing Analytic
## Ringkasan Perubahan Full Pack

Dokumen ini membedakan bagian yang sudah diperbarui dalam sumber proyek dengan bagian yang masih parsial atau membutuhkan standar/ujian lanjutan.

## A. Perubahan yang masuk ke kode

### Login dan identitas
- `src/pages/LoginPage.tsx` memakai file HR HUB terbaru dari pengguna, bukan LoginPage lama dalam ZIP sumber.
- Mempertahankan login Cloud Apps Script, Test Koneksi, toggle tema, dan kontrol password.
- Tidak menampilkan Mode Lokal / Preview Offline.
- Branding frontend dan metadata halaman memakai HR · Management Housing Analytic.

### Unit Wilayah Housing
- `App.tsx` mengarahkan empat halaman lama ke satu pusat halaman `UnitWilayahHousingPage`.
- Landing mempunyai empat kartu: Data Perumahan, Inventaris, Kelayakan, dan Data Penghuni.
- Alur kartu menggunakan Wilayah → Tipe Rumah → Nomor Rumah → detail.
- Data unit dibuat satu kali. Record Inventaris, Kelayakan, dan Penghuni menggunakan `unit_id` sebagai penghubung.
- Wilayah aktif dibaca dari master, sehingga K39 atau kode Kxx berikutnya dapat ditambahkan tanpa mengubah daftar di setiap halaman.
- Kartu nomor rumah, ringkasan jumlah unit, pencarian, breadcrumb, dan perpindahan antarbagian tersedia.

### Inventaris
- Modul mempunyai bagian **Checklist Unit** serta **Standar Template**.
- Master standar inventaris tampil untuk Admin (kelola) dan HROPS (baca saja). HRPA/KTU tidak memperoleh tab standar.
- Template standar menyimpan nama barang, spesifikasi, prioritas, Qty Standar, bobot, dan masa pakai. Identitas item checklist/import memakai pasangan nama + spesifikasi untuk membedakan nama barang yang sama dengan standar berbeda.
- Checklist unit dibangkitkan dari standar tipe rumah ketika diminta, dan data aktual diisi untuk unit terpilih.
- Perhitungan bobot inventory memakai total bobot template sebagai denominator, bukan hanya total bobot baris yang sudah diisi.
- Contoh kontribusi AC: 1 aktual dari standar 4 dengan bobot 8% menyumbang 2 poin persentase.
- Tombol operasional tidak ditampilkan untuk HROPS karena backend membatasi penulisan HROPS pada koleksi operasional tertentu.

### Kelayakan
- Checklist komponen dapat dibuat per unit memakai komponen dan jumlah standar yang sudah tersedia.
- Kondisi pemeriksaan mencakup Baik, Rusak Ringan, Rusak Sedang, dan Rusak Berat; jumlah seluruh kondisi wajib sama dengan jumlah standar komponen.
- Master bobot/faktor skor kelayakan dapat diatur Admin.
- Skor ditampilkan hanya jika semua komponen relevan mempunyai bobot positif, total bobot 100%, dan checklist lengkap/valid.
- Bobot dan skor kondisi tidak dibuat berdasarkan asumsi.

### Data Penghuni
- Tampilan kartu dan detail penghuni mengikuti unit rumah yang dipilih.
- `nik` ditambahkan ke tipe dan header sheet Penghuni.
- Excel impor dapat membuat record penghuni yang terhubung ke `unit_id`.

### Excel Import / Export
- Import/Export per modul tersedia dari halaman Unit Wilayah Housing.
- Template operasional: Unit Rumah, Inventaris, Kelayakan, Penghuni.
- Satu file modul dapat berisi satu atau beberapa wilayah yang dapat diakses akun.
- Unit harus dibuat lebih dahulu sebelum import inventaris, kelayakan, atau penghuni.
- Import memvalidasi wilayah, tipe, nomor rumah, master item/komponen, duplikasi, dan jumlah aktual; hasil ditampilkan sebagai pratinjau sebelum masuk antrean draf.
- Template Inventaris/Kelayakan dapat dihasilkan dengan baris standar untuk seluruh unit dalam cakupan yang dipilih. Template Inventaris menyertakan Spesifikasi untuk membedakan nama barang yang sama pada tipe tertentu; kolom ini diisi otomatis dari master. Template Penghuni juga diprafill dengan daftar unit dalam cakupan, lalu pengguna hanya mengisi data penghuni.
- Global Import/Export diposisikan sebagai arsip multi-sheet dan import rekap ringkasan lama, bukan sebagai jalur transaksi detail modul.
- Workbook referensi disertakan di `templates/Template_Import_Export_HR_Housing_Analytic.xlsx`.

### Dashboard
- Filter/label Periode, Oktober, dan November tidak lagi ditampilkan.
- Ringkasan dashboard menggunakan kondisi aktual unit, inventaris, kelayakan berbobot yang sudah lengkap, penghuni, dan statistik unit.
- Skor kelayakan yang bobotnya belum dikonfigurasi tidak ikut dihitung sebagai nol.

### Catat Visit dan modal
- Catat Visit memakai langkah kartu Wilayah → Tipe Rumah → Nomor Rumah → form temuan.
- Satu kunjungan dapat menyimpan beberapa temuan, masing-masing dengan komponen, kondisi, prioritas, deskripsi, dan rekomendasi tindak lanjut.
- Visit menyimpan `unit_id`, tipe rumah, nomor rumah, serta `temuan_json`.
- Modal memakai React Portal ke `document.body`, terpusat pada desktop dan mobile, dengan scroll internal dan penutupan Escape.

### Builder
- 3D menggunakan PerspectiveCamera dan OrbitControls.
- 2D menggunakan OrthographicCamera untuk tampilan denah dari atas.
- Kontrol kamera mencakup orbit, pan, zoom, keyboard WASD dan Shift untuk gerak lebih cepat.
- Objek dapat dipilih; Move mode mendukung drag dan snap grid; tombol R memutar objek.
- Terdapat kontrol Fit All, Reset View, Zoom, dan fokus objek.
- Unit rumah aktual dapat disinkronkan menjadi objek Builder yang memiliki `unit_id`.
- Dukungan perangkat sentuh disetel melalui OrbitControls, tetapi masih perlu pengujian perangkat nyata.

### Apps Script / data
- Endpoint bawaan frontend dipertahankan.
- Sheet bobot kelayakan dan kolom NIK Penghuni/tautan unit/visit ditambahkan pada skema.
- Setup database menambah header yang kurang dan tidak membersihkan transaksi lama. Password Admin awal tidak lagi di-hardcode; jika sheet Users kosong, Script Property `INITIAL_ADMIN_PASSWORD` minimal 10 karakter wajib disetel.
- Admin, HRPA, HROPS mendapatkan cakupan wilayah global; KTU dibatasi wilayah penugasannya.
- Budget hanya dapat diubah Admin; HROPS baca-saja.
- HROPS tidak dapat mengubah koleksi operasional yang ditolak oleh backend.
- Admin mengelola Master Wilayah dinamis; kode `K39` diterima selama format dan keunikannya valid.

## B. Master yang dipertahankan dan data awal

- 22 master wilayah awal: K05, K06, K07, K09, K10, K11, K12, K13, K14, K15, K18, K19, K21, K23, K24, K25, K26, K27, K28, K29, K33, K34.
- Tipe rumah: GH, CM, C, D, D+, E.
- Template inventaris existing dipertahankan; template bobot tersedia untuk GH, CM, C, D, D+.
- Data operasional awal disiapkan kosong; tidak ada pengisian rumah/penghuni/transaksi contoh secara otomatis dari seed ketika Cloud mengembalikan array kosong.
- Data lama Google Sheets tidak dihapus otomatis.

## C. Batasan / pekerjaan berikutnya

1. **Tipe E:** master tipe rumah E tersedia, tetapi sumber awal tidak mempunyai template inventaris E. Jangan isi bobot, Qty standar, spesifikasi, atau prioritas tipe E tanpa standar resmi.
2. **Bobot Kelayakan:** daftar komponen tersedia, tetapi bobot per komponen dan score faktor tiap kondisi belum ditetapkan. Admin harus mengisi nilai yang disetujui, untuk setiap tipe rumah yang relevan, dan total bobot harus 100%.
3. **Foto Catat Visit:** form kunjungan dan banyak temuan sudah dibuat, tetapi upload/penyimpanan lampiran foto visit belum diselesaikan.
4. **Service Request HRPA → HROPS:** alur review lengkap beserta revisi, approval, teknisi/vendor, tanggal pekerjaan, biaya aktual, foto penyelesaian, serta log status belum dibangun sebagai modul terpisah yang lengkap. Repair request QR lama tetap berbeda.
5. **Pengajuan inventaris dari QR + selfie:** verifikasi identitas penghuni, selfie kamera, dan alur pengajuan barang dari QR belum lengkap.
6. **Budget:** akses baca/tulis dibatasi, tetapi fitur pagu awal, komitmen pengajuan, realisasi aktual, sisa anggaran, dan workflow budget secara penuh masih perlu dikembangkan.
7. **Monitor Admin:** beberapa fitur akun/pengaturan yang diwarisi masih ada, tetapi dashboard aktivitas, sessions, force logout, granular permission per akun, dan audit security penuh belum sepenuhnya selesai.
8. **Builder:** kontrol dasar dan koneksi unit sudah dibangun, namun belum menggantikan seluruh fitur editor site-planning profesional. Perlu uji klik/drag, multi-touch, performa, dan skenario penyimpanan di browser desktop dan HP.
9. **Hak akses:** pemeriksaan role/wilayah backend tersedia; matriks permission granular View/Create/Update/Delete/Approve/Reject/Import/Export per akun belum seluruhnya selesai.
10. **Typecheck/build dan integrasi produksi:** build penuh dan test Google Sheets deployment perlu dijalankan dari mesin pengembang serta spreadsheet uji/produksi yang telah dicadangkan.

## D. Yang tidak dilakukan

- Tidak menghapus baris transaksi lama Google Sheets.
- Tidak menghapus akun Admin atau master data existing.
- Tidak mengganti endpoint Apps Script bawaan.
- Tidak menciptakan bobot inventaris tipe E atau bobot kelayakan tanpa persetujuan standar.
- Tidak membuat data contoh operasional untuk rumah, penghuni, inventaris, kunjungan, dan budget.

## E. Pemeriksaan paket

- Sintaks TS/TSX diparsing menggunakan TypeScript `transpileModule` untuk mendeteksi kesalahan sintaks; ini bukan pengganti `npm run typecheck` penuh.
- Apps Script `Code.gs` diperiksa secara sintaks JavaScript.
- ZIP diperiksa dengan `unzip -t`.
- Instalasi dependency/build Vite tidak dapat diklaim lulus di lingkungan pembuatan paket jika proses dependency tidak selesai. Jalankan ulang `npm install`, `npm run typecheck`, `npm run build` di komputer pengembang.
- Belum ada test deployment atau perubahan langsung terhadap spreadsheet produksi.
