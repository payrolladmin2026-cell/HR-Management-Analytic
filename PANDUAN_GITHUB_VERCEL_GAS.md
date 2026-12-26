# Panduan Deploy GitHub → Vercel + Google Apps Script (Tanpa Bridge Key)

Aplikasi menggunakan React + TypeScript + Vite dengan Google Apps Script sebagai backend. Integrasi saat ini tidak menggunakan Bridge Key atau serverless proxy. Environment Variable Vercel bersifat opsional selama endpoint bawaan `src/config/appConfig.ts` masih sesuai deployment Apps Script Anda.

## Langkah 1 — Deploy Backend Google Apps Script
1. Buka Google Sheets target → **Ekstensi → Apps Script**
2. Tempel seluruh isi `apps-script/Code.gs` dan `apps-script/appsscript.json`
3. Jalankan `setupDatabase()` sekali
4. Klik **Deploy → Manage deployments → Edit (ikon pensil)** (atau **New deployment**)
   - Type: **Web app**
   - Execute as: **Me**
   - Who has access: **Anyone**
5. Klik **Deploy**, salin URL Web App (`.../exec`)
6. URL Web App Anda sudah tertanam otomatis di `src/config/appConfig.ts`:
   `https://script.google.com/macros/s/AKfycbwc17XkHoqmkg0G8LaRxTzCPK6_C-YH49a8EYfB1cpxRLbkyWiU2WW3rkAXYwYI9BFz/exec`

## Langkah 2 — Upload ke GitHub
```bash
git init
git add .
git commit -m "Initial Housing Management Analytics v1"
git branch -M main
git remote add origin https://github.com/USERNAME/housing-management-analytics.git
git push -u origin main
```

## Langkah 3 — Deploy ke Vercel
1. Login ke [vercel.com](https://vercel.com) → **Add New → Project**
2. Pilih repo GitHub Anda
3. Vercel otomatis mendeteksi **Vite** (`npm run build`, output `dist`) — file `vercel.json` sudah siap!
4. Klik **Deploy** — **tidak perlu menambahkan Bridge Key atau env wajib!**
5. Setelah live, buka aplikasi dan uji tombol **Test Koneksi Apps Script**, kemudian login menggunakan akun resmi yang tersedia pada sheet Users.

## Mengapa Tidak Ada Error CORS Tanpa Bridge Key?
Frontend mengirim request ke Google Apps Script menggunakan `Content-Type: text/plain;charset=utf-8` (simple request), sehingga browser tidak memicu `OPTIONS` preflight CORS yang sering gagal di Apps Script.
