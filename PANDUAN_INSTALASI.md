# Panduan Instalasi, Pengelolaan Akun Admin Pertama, & Penggantian Aset Visual SILOKA

## 1. Struktur Folder Proyek
- `server.ts` — Server utama Express + API REST + Vite middleware (port `3000`)
- `server/db.ts` — Inisialisasi database relasional SQLite (`data/siloka.db`) dan data contoh awal
- `server/auth.ts` — Autentikasi (`scrypt` password hashing), token sesi HMAC-SHA256, rate limiter, RBAC, dan audit log
- `database/siloka_mysql.sql` — Skema SQL relasional kompatibel MySQL 8.0+ / MariaDB 10.6+
- `public/assets/branding/` — Folder penyimpanan logo instansi dan foto latar login resmi
- `src/components/` — Seluruh modul antarmuka SILOKA (Login, Dashboard, Peta Web GIS Leaflet, Inventaris, Kondisi, Pemeliharaan, Import/Ekspor Excel, Laporan PDF, Audit Log, Pengguna, Pengaturan, Pemindai QR)
- `src/utils/silokaLogic.ts` — Logika validasi koordinat GPS, perhitungan jarak Haversine, validasi import Excel, dan agregasi metrik

## 2. Instalasi di Localhost & Server Hosting
1. Pastikan **Node.js v20+** telah terpasang.
2. Jalankan instalasi dependensi:
   ```bash
   npm install
   ```
3. Salin `.env.example` menjadi `.env` (opsional, untuk mengatur `SILOKA_ADMIN_PASSWORD` atau `SESSION_SECRET`).
4. Mode pengembangan (localhost):
   ```bash
   npm run dev
   ```
   Akses melalui browser di `http://localhost:3000`.
5. Mode produksi (VPS / Cloud Hosting):
   ```bash
   npm run build
   npm start
   ```
6. Jika ingin menggunakan MySQL/MariaDB eksternal, impor berkas `database/siloka_mysql.sql` melalui phpMyAdmin atau CLI MySQL.

## 3. Pembuatan Akun Administrator Pertama
- Pada peluncuran pertama ketika database pengguna masih kosong (dan variabel `SILOKA_ADMIN_PASSWORD` tidak diisi), halaman login otomatis menampilkan tautan **Setup Administrator**.
- Klik **Setup Administrator**, isi Nama Lengkap, Jabatan, NIP, Username, dan Kata Sandi (minimal 8 karakter).
- Setelah Super Admin pertama dibuat, fitur setup awal **otomatis terkunci** secara permanen demi keamanan.
- Penambahan akun **Admin / Operator** dan **Viewer / Pimpinan** selanjutnya dilakukan oleh Super Admin melalui menu **Manajemen Pengguna**.

## 4. Penggantian Logo Resmi & Foto Background Kota Pematangsiantar
1. Siapkan file resmi:
   - `logo-pemko.png` (Logo Pemerintah Kota Pematangsiantar)
   - `logo-kemenhub.png` (Logo Kementerian Perhubungan RI)
   - `bg-pematangsiantar.jpg` (Foto landscape Tugu Becak / Jl. Merdeka / pusat kota)
2. Salin berkas ke folder `public/assets/branding/`.
3. Masuk sebagai **Super Admin** → buka menu **Pengaturan** → ubah kolom URL Logo Pemko (`/assets/branding/logo-pemko.png`), URL Logo Kemenhub (`/assets/branding/logo-kemenhub.png`), URL Foto Background Login (`/assets/branding/bg-pematangsiantar.jpg`), dan Kredit Foto, lalu klik **Simpan Pengaturan Identitas**.
