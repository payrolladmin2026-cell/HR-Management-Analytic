# Panduan Implementasi dan Migrasi

## 1. Prasyarat

- Node.js LTS dan npm.
- VS Code.
- Akses ke Google Apps Script yang terhubung ke Google Spreadsheet tujuan.
- Hak pemilik/editor project Apps Script dan spreadsheet.

## 2. Jalankan Frontend

Dari direktori utama proyek:

```powershell
npm install
npm run typecheck
npm run build
npm run dev
```

Buka URL lokal yang ditampilkan oleh Vite. Jangan melakukan deployment sebelum typecheck dan build selesai tanpa error.

## 3. Google Apps Script

1. Buat salinan/backup Google Spreadsheet yang sedang dipakai.
2. Buka project Apps Script yang benar-benar terhubung ke spreadsheet tersebut.
3. Bandingkan kode backend saat ini dengan `apps-script/Code.gs` dalam ZIP.
4. Pastikan Script Property `SPREADSHEET_ID` menunjuk spreadsheet yang benar. Jika diisi, properti ini mengesampingkan ID bawaan pada Code.gs.
5. Jika sheet Users masih kosong, tetapkan Script Property `INITIAL_ADMIN_PASSWORD` minimal 10 karakter sebelum menjalankan setup. Tidak ada password Admin default di source code. Bila akun Admin sudah ada, setup tidak mengubah passwordnya.
6. Jalankan `setupDatabase()` hanya setelah backup. Implementasi ini menambah sheet/header yang kurang dan tidak dimaksudkan menghapus baris transaksi lama.
7. Deploy Web App sebagai versi baru. Bila memperbarui deployment yang sama, gunakan URL Web App yang sama. Jika membuat deployment baru dengan URL berbeda, perbarui `VITE_GAS_WEBAPP_URL` atau endpoint `DEFAULT_GAS_URL` pada konfigurasi frontend.
8. Uji `Test Koneksi Apps Script`, lalu login dengan akun uji.

Endpoint default saat paket dibuat:

`https://script.google.com/macros/s/AKfycbwc17XkHoqmkg0G8LaRxTzCPK6_C-YH49a8EYfB1cpxRLbkyWiU2WW3rkAXYwYI9BFz/exec`

## 4. Unit Wilayah Housing

Navigasi utama:

`Unit Wilayah Housing → salah satu modul → Kartu Wilayah → Tipe Rumah → Nomor Rumah → Detail`

Unit rumah dibuat sekali pada Data Perumahan. Modul Inventaris, Kelayakan, Penghuni, Catat Visit, dan Builder mengacu pada `unit_id`.

### Import Unit Rumah

Header:

`Wilayah | Tipe Rumah | Nomor Rumah | Keterangan`

### Import Inventaris

Header:

`Wilayah | Tipe Rumah | Nomor Rumah | Nama Inventaris | Spesifikasi | Qty Baik | Qty Service | Qty Rusak | Qty Hilang | Keterangan`

### Import Kelayakan

Header:

`Wilayah | Tipe Rumah | Nomor Rumah | Komponen | Baik | Rusak Ringan | Rusak Sedang | Rusak Berat | Keterangan`

### Import Penghuni

Header:

`Wilayah | Tipe Rumah | Nomor Rumah | NIK / ID Karyawan | Nama Penghuni | Jabatan | Golongan | Status Nikah | Jenis Karyawan`

### Aturan impor

- File boleh berisi satu atau beberapa wilayah yang dapat diakses akun.
- Jangan mengubah header.
- Unit harus sudah terdaftar sebelum memasukkan inventaris, kelayakan, atau penghuni.
- Nama inventaris dan komponen harus sesuai master.
- Import melakukan validasi dan menampilkan pratinjau sebelum menambah antrean draf.
- Setelah diperiksa, tekan tombol sinkronisasi draf untuk mengirim perubahan ke Apps Script.

## 5. Hak akses ringkas

- Admin, HRPA, HROPS: seluruh wilayah aktif.
- KTU: wilayah yang ditugaskan saja.
- Budget: Admin edit penuh, HROPS baca saja, role lain tidak memperoleh akses.
- Master standar Inventaris: Admin kelola, HROPS baca, HRPA/KTU tidak melihat menu standar.

## 6. Bobot penilaian

### Inventaris

Penyebut persentase berasal dari total bobot template tipe rumah, bukan hanya item yang sudah terisi. Contoh satu unit AC aktual dari standar empat unit dengan bobot 8% memberikan kontribusi 2% terhadap skor keseluruhan.

### Kelayakan

Bobot per komponen dan skor untuk kondisi Baik/Rusak Ringan/Rusak Berat belum ditetapkan oleh pengguna. Jangan memasukkan bobot asumsi. Atur master hanya berdasarkan standar resmi. Skor tidak akan ditampilkan sebelum seluruh komponen relevan memiliki bobot dan total bobot 100% serta data checklist valid.

## 7. Data lama dan pemulihan

- Jangan menghapus sheet atau baris lama secara manual sebelum backup.
- Perubahan schema tidak otomatis mengosongkan transaksi.
- Jika perlu reset data operasional, lakukan proses terpisah dengan persetujuan eksplisit dan backup yang dapat dipulihkan.


## Format kondisi kelayakan

Setiap komponen kelayakan menggunakan empat kategori: Baik, Rusak Ringan, Rusak Sedang, dan Rusak Berat. Jumlah keempatnya harus sama dengan jumlah standar komponen. Bobot komponen dan skor tiap kondisi tetap harus ditetapkan berdasarkan standar yang disahkan; aplikasi tidak menebak angka tersebut.

## Import inventaris

Template Inventaris mengikutsertakan kolom Spesifikasi agar nama barang yang sama, tetapi memiliki spesifikasi standar berbeda, dapat dipetakan tanpa ambigu. Kolom Spesifikasi disediakan otomatis dari master dan tidak perlu diubah pengguna.
