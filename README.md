# Aplikasi Bucket Storage (UAS Cloud Computing)

Proyek aplikasi web simulasi Bucket Storage untuk pengelolaan dokumen akademik institusi pendidikan.

## Struktur Folder
- `frontend/` : Kode tampilan web (`index.html`, `style.css`, `app.js`)
- `backend/` : Kode server Node.js Express (`server.js`) dan folder penyimpanan (`storage/buckets/`)
- `nginx.conf` & `vercel.json` : Berkas konfigurasi web server dan deployment cloud

## Cara Menjalankan
1. Install dependency:
   ```bash
   npm install
   ```
2. Jalankan server:
   ```bash
   npm start
   ```
3. Buka browser di `http://localhost:3000`
