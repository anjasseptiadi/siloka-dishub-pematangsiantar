-- =====================================================================
-- SILOKA — Sistem Informasi Lokasi dan Kondisi Aset
-- Dinas Perhubungan Kota Pematangsiantar, Sumatera Utara
-- Skema Database Relasional (Kompatibel MySQL 8.0+ / MariaDB 10.6+)
-- =====================================================================

CREATE DATABASE IF NOT EXISTS siloka_dishub_siantar
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE siloka_dishub_siantar;

-- 1. Tabel Pengaturan Identitas Aplikasi
CREATE TABLE IF NOT EXISTS pengaturan (
  kunci VARCHAR(64) PRIMARY KEY,
  nilai TEXT NOT NULL,
  diperbarui_pada TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- 2. Tabel Pengguna & Hak Akses (RBAC)
CREATE TABLE IF NOT EXISTS pengguna (
  id INT AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(60) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  nama_lengkap VARCHAR(120) NOT NULL,
  nip VARCHAR(30) DEFAULT '',
  jabatan VARCHAR(120) DEFAULT '',
  role ENUM('super_admin', 'admin_operator', 'viewer') NOT NULL DEFAULT 'viewer',
  foto_profil VARCHAR(255) DEFAULT '',
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  last_login DATETIME NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- 3. Tabel Kategori & Subkategori Perlengkapan Jalan
CREATE TABLE IF NOT EXISTS kategori_inventaris (
  id INT AUTO_INCREMENT PRIMARY KEY,
  nama VARCHAR(120) NOT NULL UNIQUE,
  kode_singkat VARCHAR(20) NOT NULL,
  ikon VARCHAR(40) NOT NULL DEFAULT 'MapPin',
  supports_line TINYINT(1) NOT NULL DEFAULT 0,
  subkategori_json TEXT NOT NULL,
  urutan INT NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1
) ENGINE=InnoDB;

-- 4. Tabel Utama Inventaris Perlengkapan Jalan
CREATE TABLE IF NOT EXISTS inventaris (
  id INT AUTO_INCREMENT PRIMARY KEY,
  kode_aset VARCHAR(60) NOT NULL UNIQUE,
  nama_aset VARCHAR(180) NOT NULL,
  kategori_id INT NOT NULL,
  subkategori VARCHAR(120) DEFAULT '',
  nama_jalan VARCHAR(160) NOT NULL,
  nama_persimpangan VARCHAR(160) DEFAULT '',
  kecamatan VARCHAR(80) NOT NULL,
  kelurahan VARCHAR(80) DEFAULT '',
  latitude DECIMAL(10, 6) NULL,
  longitude DECIMAL(10, 6) NULL,
  line_coordinates JSON NULL,
  jumlah_unit INT NOT NULL DEFAULT 1,
  satuan VARCHAR(30) NOT NULL DEFAULT 'Unit',
  tahun_pemasangan SMALLINT NULL,
  kondisi_fisik ENUM('Baik', 'Rusak Ringan', 'Rusak Sedang', 'Rusak Berat', 'Belum Terverifikasi') NOT NULL DEFAULT 'Belum Terverifikasi',
  status_operasional ENUM('Berfungsi', 'Berfungsi Sebagian', 'Tidak Berfungsi', 'Dalam Perbaikan') NOT NULL DEFAULT 'Berfungsi',
  status_kewenangan ENUM('Kota Pematangsiantar', 'Provinsi Sumatera Utara', 'Nasional / Kemenhub') NOT NULL DEFAULT 'Kota Pematangsiantar',
  foto_url VARCHAR(255) DEFAULT '',
  tanggal_survei DATE NULL,
  tanggal_pemeliharaan_terakhir DATE NULL,
  nama_petugas VARCHAR(120) DEFAULT '',
  keterangan TEXT,
  is_archived TINYINT(1) NOT NULL DEFAULT 0,
  is_sample TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_inventaris_kategori FOREIGN KEY (kategori_id) REFERENCES kategori_inventaris(id),
  INDEX idx_inventaris_kecamatan (kecamatan),
  INDEX idx_inventaris_kondisi (kondisi_fisik),
  INDEX idx_inventaris_koordinat (latitude, longitude)
) ENGINE=InnoDB;

-- 5. Tabel Riwayat Perubahan Kondisi Aset
CREATE TABLE IF NOT EXISTS riwayat_kondisi (
  id INT AUTO_INCREMENT PRIMARY KEY,
  inventaris_id INT NOT NULL,
  kode_aset VARCHAR(60) NOT NULL,
  kondisi_sebelum VARCHAR(60) NOT NULL,
  kondisi_sesudah VARCHAR(60) NOT NULL,
  status_sebelum VARCHAR(60) NOT NULL,
  status_sesudah VARCHAR(60) NOT NULL,
  petugas VARCHAR(120) NOT NULL,
  catatan TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_riwayat_inventaris FOREIGN KEY (inventaris_id) REFERENCES inventaris(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- 6. Tabel Pemeliharaan & Perbaikan Aset
CREATE TABLE IF NOT EXISTS pemeliharaan (
  id INT AUTO_INCREMENT PRIMARY KEY,
  inventaris_id INT NULL,
  kode_aset VARCHAR(60) NOT NULL,
  nama_aset VARCHAR(180) NOT NULL,
  lokasi VARCHAR(180) NOT NULL,
  kecamatan VARCHAR(80) NOT NULL DEFAULT '',
  jenis_kerusakan TEXT NOT NULL,
  tanggal_pelaporan DATE NOT NULL,
  tingkat_prioritas ENUM('Rendah', 'Sedang', 'Tinggi', 'Darurat') NOT NULL DEFAULT 'Sedang',
  status_penanganan ENUM('Belum Ditangani', 'Dijadwalkan', 'Dalam Proses', 'Selesai') NOT NULL DEFAULT 'Belum Ditangani',
  nama_petugas VARCHAR(120) DEFAULT '',
  foto_sebelum VARCHAR(255) DEFAULT '',
  foto_sesudah VARCHAR(255) DEFAULT '',
  tanggal_penyelesaian DATE NULL,
  keterangan TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_pemeliharaan_inventaris FOREIGN KEY (inventaris_id) REFERENCES inventaris(id) ON DELETE SET NULL,
  INDEX idx_pemeliharaan_status (status_penanganan)
) ENGINE=InnoDB;

-- 7. Tabel Audit Log Aktivitas Pengguna
CREATE TABLE IF NOT EXISTS audit_log (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NULL,
  username VARCHAR(60) NOT NULL,
  nama_lengkap VARCHAR(120) NOT NULL,
  role VARCHAR(40) NOT NULL,
  aksi VARCHAR(40) NOT NULL,
  modul VARCHAR(60) NOT NULL,
  entitas_kode VARCHAR(80) DEFAULT '',
  deskripsi TEXT NOT NULL,
  ip_address VARCHAR(45) DEFAULT '',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_audit_user FOREIGN KEY (user_id) REFERENCES pengguna(id) ON DELETE SET NULL,
  INDEX idx_audit_created (created_at)
) ENGINE=InnoDB;
