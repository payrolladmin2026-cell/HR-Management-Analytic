# Setup Admin dan Master Wilayah

## Instalasi awal

1. Backup Google Spreadsheet.
2. Pastikan Script Property `SPREADSHEET_ID` benar.
3. Sebelum setup pertama, isi Script Property `INITIAL_ADMIN_PASSWORD` dengan password kuat (minimal 10 karakter). Tidak ada password default yang ditanam di Code.gs.
4. Jalankan `setupDatabase()` dari editor Apps Script.
5. Deployment Web App harus menunjuk project Apps Script yang sama dengan spreadsheet tersebut.

Akun Admin awal dibuat oleh setup hanya bila sheet Users belum memiliki akun. Untuk akun yang sudah ada dan lupa password, gunakan prosedur reset password yang disediakan/ditinjau khusus; jangan menjalankan setup database sebagai cara reset password.

## Master Wilayah Dinamis

Admin dapat menambah wilayah di menu Pengaturan → Master Wilayah. Format kode: `K` + dua digit, misalnya `K39`. Kode harus unik. Sistem menambahkan wilayah baru ke dropdown/kartu yang membaca master.

Wilayah yang sudah memiliki unit atau histori tidak dihapus. Ubah statusnya menjadi Nonaktif agar data lama tetap terkait.

## Role

- Admin: semua wilayah dan pengelolaan master.
- HRPA: seluruh wilayah, modul sesuai izin operasional.
- HROPS: seluruh wilayah, Budget baca-saja, standar inventaris baca-saja, monitoring sesuai kewenangan backend.
- KTU: wilayah yang ditugaskan.

Backend melakukan validasi pada permintaan sinkronisasi; menyembunyikan tombol pada frontend bukan satu-satunya pengamanan.
