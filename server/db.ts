import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';

const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

export const DB_PATH = path.join(DATA_DIR, 'siloka.db');
export const db = new Database(DB_PATH);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export function initializeDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS pengaturan (
      kunci TEXT PRIMARY KEY,
      nilai TEXT NOT NULL,
      diperbarui_pada TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS pengguna (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      nama_lengkap TEXT NOT NULL,
      nip TEXT NOT NULL DEFAULT '',
      jabatan TEXT NOT NULL DEFAULT '',
      role TEXT NOT NULL DEFAULT 'viewer' CHECK(role IN ('super_admin', 'admin_operator', 'viewer')),
      foto_profil TEXT NOT NULL DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1,
      last_login TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS kategori_inventaris (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nama TEXT NOT NULL UNIQUE,
      kode_singkat TEXT NOT NULL,
      ikon TEXT NOT NULL DEFAULT 'MapPin',
      supports_line INTEGER NOT NULL DEFAULT 0,
      subkategori_json TEXT NOT NULL DEFAULT '[]',
      urutan INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS inventaris (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      kode_aset TEXT NOT NULL UNIQUE,
      nama_aset TEXT NOT NULL,
      kategori_id INTEGER NOT NULL,
      subkategori TEXT NOT NULL DEFAULT '',
      nama_jalan TEXT NOT NULL,
      nama_persimpangan TEXT NOT NULL DEFAULT '',
      kecamatan TEXT NOT NULL,
      kelurahan TEXT NOT NULL DEFAULT '',
      latitude REAL,
      longitude REAL,
      line_coordinates TEXT,
      jumlah_unit INTEGER NOT NULL DEFAULT 1,
      satuan TEXT NOT NULL DEFAULT 'Unit',
      tahun_pemasangan INTEGER,
      kondisi_fisik TEXT NOT NULL DEFAULT 'Belum Terverifikasi',
      status_operasional TEXT NOT NULL DEFAULT 'Berfungsi',
      status_kewenangan TEXT NOT NULL DEFAULT 'Kota Pematangsiantar',
      foto_url TEXT NOT NULL DEFAULT '',
      tanggal_survei TEXT NOT NULL DEFAULT '',
      tanggal_pemeliharaan_terakhir TEXT NOT NULL DEFAULT '',
      nama_petugas TEXT NOT NULL DEFAULT '',
      keterangan TEXT NOT NULL DEFAULT '',
      is_archived INTEGER NOT NULL DEFAULT 0,
      is_sample INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (kategori_id) REFERENCES kategori_inventaris(id)
    );

    CREATE TABLE IF NOT EXISTS riwayat_kondisi (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      inventaris_id INTEGER NOT NULL,
      kode_aset TEXT NOT NULL,
      kondisi_sebelum TEXT NOT NULL,
      kondisi_sesudah TEXT NOT NULL,
      status_sebelum TEXT NOT NULL,
      status_sesudah TEXT NOT NULL,
      petugas TEXT NOT NULL,
      catatan TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (inventaris_id) REFERENCES inventaris(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS pemeliharaan (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      inventaris_id INTEGER,
      kode_aset TEXT NOT NULL,
      nama_aset TEXT NOT NULL,
      lokasi TEXT NOT NULL,
      kecamatan TEXT NOT NULL DEFAULT '',
      jenis_kerusakan TEXT NOT NULL,
      tanggal_pelaporan TEXT NOT NULL,
      tingkat_prioritas TEXT NOT NULL DEFAULT 'Sedang',
      status_penanganan TEXT NOT NULL DEFAULT 'Belum Ditangani',
      nama_petugas TEXT NOT NULL DEFAULT '',
      foto_sebelum TEXT NOT NULL DEFAULT '',
      foto_sesudah TEXT NOT NULL DEFAULT '',
      tanggal_penyelesaian TEXT NOT NULL DEFAULT '',
      keterangan TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (inventaris_id) REFERENCES inventaris(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS audit_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      username TEXT NOT NULL,
      nama_lengkap TEXT NOT NULL,
      role TEXT NOT NULL,
      aksi TEXT NOT NULL,
      modul TEXT NOT NULL,
      entitas_kode TEXT NOT NULL DEFAULT '',
      deskripsi TEXT NOT NULL,
      ip_address TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES pengguna(id) ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_inventaris_kecamatan ON inventaris(kecamatan);
    CREATE INDEX IF NOT EXISTS idx_inventaris_kondisi ON inventaris(kondisi_fisik);
    CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_log(created_at);
  `);

  seedInitialSettings();
  seedCategories();
  seedSampleDataIfEmpty();
}

function seedInitialSettings(): void {
  const defaults: Record<string, string> = {
    app_name: 'SILOKA',
    app_subtitle: 'SISTEM INFORMASI LOKASI DAN KONDISI ASET',
    instansi: 'Dinas Perhubungan Kota Pematangsiantar',
    wilayah: 'Kota Pematangsiantar, Sumatera Utara',
    alamat_kantor: 'Jl. Merdeka No. 1, Kel. Proklamasi, Kec. Siantar Barat, Kota Pematangsiantar',
    kepala_dinas_nama: 'Kepala Dinas Perhubungan (Contoh)',
    kepala_dinas_nip: '19750101 200003 1 001',
    logo_pemko_url: '/assets/branding/logo-pemko-placeholder.svg',
    logo_kemenhub_url: '/assets/branding/logo-kemenhub-placeholder.svg',
    login_bg_url: '/src/assets/images/pematangsiantar_hero_road_1797263963830.jpg',
    photo_credit: 'Dokumentasi Lanskap Perkotaan Pematangsiantar',
  };

  const stmt = db.prepare(`INSERT OR IGNORE INTO pengaturan (kunci, nilai) VALUES (?, ?)`);
  for (const [kunci, nilai] of Object.entries(defaults)) {
    stmt.run(kunci, nilai);
  }
}

function seedCategories(): void {
  const count = db.prepare(`SELECT COUNT(*) AS cnt FROM kategori_inventaris`).get() as { cnt: number };
  if (count.cnt > 0) return;

  const categories = [
    { nama: 'APILL / Traffic Light', kode: 'APILL', ikon: 'TrafficCone', line: 0, sub: [], urutan: 1 },
    { nama: 'Warning Light', kode: 'WL', ikon: 'AlertTriangle', line: 0, sub: [], urutan: 2 },
    {
      nama: 'Rambu Lalu Lintas',
      kode: 'RMB',
      ikon: 'Signpost',
      line: 0,
      sub: ['Rambu Peringatan', 'Rambu Larangan', 'Rambu Perintah', 'Rambu Petunjuk', 'Papan Tambahan'],
      urutan: 3,
    },
    { nama: 'Marka Jalan', kode: 'MRK', ikon: 'Minus', line: 1, sub: ['Marka Membujur', 'Marka Melintang / Zebra Cross', 'Marka Lambang'], urutan: 4 },
    { nama: 'Alat Penerangan Jalan', kode: 'APJ', ikon: 'Lightbulb', line: 0, sub: ['LPJU Konvensional', 'LPJU Tenaga Surya'], urutan: 5 },
    { nama: 'Cermin Tikungan', kode: 'CRM', ikon: 'CircleDot', line: 0, sub: [], urutan: 6 },
    { nama: 'Pagar Pengaman Jalan / Guardrail', kode: 'GRD', ikon: 'Fence', line: 1, sub: [], urutan: 7 },
    { nama: 'Delineator', kode: 'DLN', ikon: 'Columns3', line: 0, sub: [], urutan: 8 },
    { nama: 'Alat Pembatas Kecepatan', kode: 'APK', ikon: 'Gauge', line: 0, sub: ['Speed Bump', 'Speed Hump', 'Rumble Strip'], urutan: 9 },
    { nama: 'Halte Angkutan Umum', kode: 'HLT', ikon: 'Bus', line: 0, sub: [], urutan: 10 },
    { nama: 'Fasilitas Pejalan Kaki', kode: 'FPK', ikon: 'Footprints', line: 0, sub: ['Trotoar', 'Pelican Crossing', 'JPO'], urutan: 11 },
    { nama: 'Perlengkapan Jalan Lainnya', kode: 'PJL', ikon: 'Wrench', line: 0, sub: [], urutan: 12 },
  ];

  const insert = db.prepare(`
    INSERT INTO kategori_inventaris (nama, kode_singkat, ikon, supports_line, subkategori_json, urutan)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  for (const c of categories) {
    insert.run(c.nama, c.kode, c.ikon, c.line, JSON.stringify(c.sub), c.urutan);
  }
}

function seedSampleDataIfEmpty(): void {
  const count = db.prepare(`SELECT COUNT(*) AS cnt FROM inventaris`).get() as { cnt: number };
  if (count.cnt > 0) return;

  const cats = db.prepare(`SELECT id, nama FROM kategori_inventaris`).all() as { id: number; nama: string }[];
  const catMap = new Map(cats.map((c) => [c.nama, c.id]));

  const sampleItems = [
    {
      kode_aset: 'CONTOH-APILL-001',
      nama_aset: 'APILL Simpang Empat Jl. Merdeka - Jl. Sutomo (Data Contoh)',
      kategori_id: catMap.get('APILL / Traffic Light')!,
      subkategori: '',
      nama_jalan: 'Jl. Merdeka',
      nama_persimpangan: 'Simpang Jl. Sutomo / Balai Kota',
      kecamatan: 'Siantar Barat',
      kelurahan: 'Proklamasi',
      latitude: 2.9618,
      longitude: 99.0616,
      line_coordinates: null,
      jumlah_unit: 4,
      satuan: 'Tiang',
      tahun_pemasangan: 2022,
      kondisi_fisik: 'Baik',
      status_operasional: 'Berfungsi',
      status_kewenangan: 'Kota Pematangsiantar',
      foto_url: '/src/assets/images/asset_traffic_light_sample_1797263963820.jpg',
      tanggal_survei: '2026-10-12',
      tanggal_pemeliharaan_terakhir: '2026-08-20',
      nama_petugas: 'Tim Survei Teknis (Contoh)',
      keterangan: 'Data contoh simulasi untuk pratinjau sistem. Controller otomatis 4 fase berjalan normal.',
    },
    {
      kode_aset: 'CONTOH-APILL-002',
      nama_aset: 'APILL Simpang Sambo Jl. Sisingamangaraja (Data Contoh)',
      kategori_id: catMap.get('APILL / Traffic Light')!,
      subkategori: '',
      nama_jalan: 'Jl. Sisingamangaraja',
      nama_persimpangan: 'Simpang Sambo',
      kecamatan: 'Siantar Utara',
      kelurahan: 'Bane',
      latitude: 2.9748,
      longitude: 99.0604,
      line_coordinates: null,
      jumlah_unit: 3,
      satuan: 'Tiang',
      tahun_pemasangan: 2020,
      kondisi_fisik: 'Rusak Sedang',
      status_operasional: 'Berfungsi Sebagian',
      status_kewenangan: 'Nasional / Kemenhub',
      foto_url: '/src/assets/images/asset_traffic_light_sample_1797263963820.jpg',
      tanggal_survei: '2026-11-05',
      tanggal_pemeliharaan_terakhir: '2025-11-10',
      nama_petugas: 'Tim Survei Teknis (Contoh)',
      keterangan: 'Data contoh: modul LED hijau sisi utara redup, perlu penggantian modul.',
    },
    {
      kode_aset: 'CONTOH-WL-001',
      nama_aset: 'Warning Light Tenaga Surya Jl. Medan Km 4.5 (Data Contoh)',
      kategori_id: catMap.get('Warning Light')!,
      subkategori: '',
      nama_jalan: 'Jl. Medan',
      nama_persimpangan: 'Simpang Pondok Sayur',
      kecamatan: 'Siantar Martoba',
      kelurahan: 'Sumber Jaya',
      latitude: 2.9892,
      longitude: 99.0764,
      line_coordinates: null,
      jumlah_unit: 1,
      satuan: 'Unit',
      tahun_pemasangan: 2023,
      kondisi_fisik: 'Baik',
      status_operasional: 'Berfungsi',
      status_kewenangan: 'Nasional / Kemenhub',
      foto_url: '/src/assets/images/asset_warning_light_sample_1797263963860.jpg',
      tanggal_survei: '2026-11-12',
      tanggal_pemeliharaan_terakhir: '2026-09-01',
      nama_petugas: 'Tim Survei Teknis (Contoh)',
      keterangan: 'Data contoh: baterai solar panel dalam kondisi optimal.',
    },
    {
      kode_aset: 'CONTOH-WL-002',
      nama_aset: 'Warning Light Kawasan Pendidikan Jl. Melanthon Siregar (Data Contoh)',
      kategori_id: catMap.get('Warning Light')!,
      subkategori: '',
      nama_jalan: 'Jl. Melanthon Siregar',
      nama_persimpangan: 'Depan Kompleks Sekolah',
      kecamatan: 'Siantar Marihat',
      kelurahan: 'Suka Raja',
      latitude: 2.9481,
      longitude: 99.0695,
      line_coordinates: null,
      jumlah_unit: 1,
      satuan: 'Unit',
      tahun_pemasangan: 2019,
      kondisi_fisik: 'Rusak Berat',
      status_operasional: 'Tidak Berfungsi',
      status_kewenangan: 'Kota Pematangsiantar',
      foto_url: '/src/assets/images/asset_warning_light_sample_1797263963860.jpg',
      tanggal_survei: '2026-11-28',
      tanggal_pemeliharaan_terakhir: '2024-06-15',
      nama_petugas: 'Tim Survei Teknis (Contoh)',
      keterangan: 'Data contoh: aki panel surya mati total dan lampu berkedip tidak menyala.',
    },
    {
      kode_aset: 'CONTOH-RMB-001',
      nama_aset: 'Rambu Peringatan Persimpangan Tiga Jl. Ahmad Yani (Data Contoh)',
      kategori_id: catMap.get('Rambu Lalu Lintas')!,
      subkategori: 'Rambu Peringatan',
      nama_jalan: 'Jl. Ahmad Yani',
      nama_persimpangan: 'Simpang Jl. Asahan',
      kecamatan: 'Siantar Timur',
      kelurahan: 'Pahlawan',
      latitude: 2.9665,
      longitude: 99.0731,
      line_coordinates: null,
      jumlah_unit: 1,
      satuan: 'Unit',
      tahun_pemasangan: 2024,
      kondisi_fisik: 'Baik',
      status_operasional: 'Berfungsi',
      status_kewenangan: 'Provinsi Sumatera Utara',
      foto_url: '/src/assets/images/asset_rambu_sample_1797263964973.jpg',
      tanggal_survei: '2026-10-20',
      tanggal_pemeliharaan_terakhir: '2026-10-20',
      nama_petugas: 'Tim Survei Teknis (Contoh)',
      keterangan: 'Data contoh: stiker reflektif jelas dan tiang kokoh.',
    },
    {
      kode_aset: 'CONTOH-RMB-002',
      nama_aset: 'Rambu Larangan Parkir Jl. Sudirman (Data Contoh)',
      kategori_id: catMap.get('Rambu Lalu Lintas')!,
      subkategori: 'Rambu Larangan',
      nama_jalan: 'Jl. Jend. Sudirman',
      nama_persimpangan: 'Kawasan Lapangan H. Adam Malik',
      kecamatan: 'Siantar Barat',
      kelurahan: 'Proklamasi',
      latitude: 2.9593,
      longitude: 99.0607,
      line_coordinates: null,
      jumlah_unit: 2,
      satuan: 'Unit',
      tahun_pemasangan: 2021,
      kondisi_fisik: 'Rusak Ringan',
      status_operasional: 'Berfungsi',
      status_kewenangan: 'Kota Pematangsiantar',
      foto_url: '/src/assets/images/asset_rambu_sample_1797263964973.jpg',
      tanggal_survei: '2026-11-18',
      tanggal_pemeliharaan_terakhir: '2025-07-08',
      nama_petugas: 'Tim Survei Teknis (Contoh)',
      keterangan: 'Data contoh: daun rambu agak pudar di bagian tepi.',
    },
    {
      kode_aset: 'CONTOH-MRK-001',
      nama_aset: 'Marka Jalan Membujur & Zebra Cross Jl. Merdeka (Data Contoh)',
      kategori_id: catMap.get('Marka Jalan')!,
      subkategori: 'Marka Membujur',
      nama_jalan: 'Jl. Merdeka',
      nama_persimpangan: 'Koridor Taman Bunga - Balai Kota',
      kecamatan: 'Siantar Barat',
      kelurahan: 'Dwikora',
      latitude: 2.9612,
      longitude: 99.0628,
      line_coordinates: JSON.stringify([
        [2.9604, 99.0609],
        [2.9614, 99.0624],
        [2.9625, 99.0642],
      ]),
      jumlah_unit: 380,
      satuan: 'Meter',
      tahun_pemasangan: 2024,
      kondisi_fisik: 'Baik',
      status_operasional: 'Berfungsi',
      status_kewenangan: 'Kota Pematangsiantar',
      foto_url: '/src/assets/images/pematangsiantar_hero_road_1797263963830.jpg',
      tanggal_survei: '2026-11-01',
      tanggal_pemeliharaan_terakhir: '2026-09-14',
      nama_petugas: 'Tim Survei Teknis (Contoh)',
      keterangan: 'Data contoh: marka thermoplastic putih dengan reflektivitas malam baik.',
    },
    {
      kode_aset: 'CONTOH-GRD-001',
      nama_aset: 'Guardrail Pengaman Tikungan Jl. Gereja - Simarimbun (Data Contoh)',
      kategori_id: catMap.get('Pagar Pengaman Jalan / Guardrail')!,
      subkategori: '',
      nama_jalan: 'Jl. Parapat',
      nama_persimpangan: 'Turunan Simarimbun',
      kecamatan: 'Siantar Marimbun',
      kelurahan: 'Simarimbun',
      latitude: 2.9315,
      longitude: 99.0512,
      line_coordinates: JSON.stringify([
        [2.9306, 99.0504],
        [2.9316, 99.0513],
        [2.9327, 99.0522],
      ]),
      jumlah_unit: 120,
      satuan: 'Meter',
      tahun_pemasangan: 2021,
      kondisi_fisik: 'Rusak Ringan',
      status_operasional: 'Berfungsi',
      status_kewenangan: 'Nasional / Kemenhub',
      foto_url: '',
      tanggal_survei: '2026-10-29',
      tanggal_pemeliharaan_terakhir: '2025-04-12',
      nama_petugas: 'Tim Survei Teknis (Contoh)',
      keterangan: 'Data contoh: 2 blok reflektor guardrail lepas akibat gesekan ringan.',
    },
    {
      kode_aset: 'CONTOH-HLT-001',
      nama_aset: 'Halte Angkutan Umum Koridor Jl. Gereja (Data Contoh)',
      kategori_id: catMap.get('Halte Angkutan Umum')!,
      subkategori: '',
      nama_jalan: 'Jl. Gereja',
      nama_persimpangan: 'Simpang Jl. DI Panjaitan',
      kecamatan: 'Siantar Selatan',
      kelurahan: 'Kristen',
      latitude: 2.9532,
      longitude: 99.0598,
      line_coordinates: null,
      jumlah_unit: 1,
      satuan: 'Unit',
      tahun_pemasangan: 2023,
      kondisi_fisik: 'Baik',
      status_operasional: 'Berfungsi',
      status_kewenangan: 'Kota Pematangsiantar',
      foto_url: '/src/assets/images/asset_halte_sample_1797263964900.jpg',
      tanggal_survei: '2026-11-10',
      tanggal_pemeliharaan_terakhir: '2026-08-05',
      nama_petugas: 'Tim Survei Teknis (Contoh)',
      keterangan: 'Data contoh: bangku tunggu dan atap halte bersih serta terawat.',
    },
    {
      kode_aset: 'CONTOH-CRM-001',
      nama_aset: 'Cermin Tikungan Jl. Sisingamangaraja Barat (Data Contoh)',
      kategori_id: catMap.get('Cermin Tikungan')!,
      subkategori: '',
      nama_jalan: 'Jl. Sisingamangaraja Barat',
      nama_persimpangan: 'Tikungan Bah Kapul',
      kecamatan: 'Siantar Sitalasari',
      kelurahan: 'Bah Kapul',
      latitude: 2.9688,
      longitude: 99.0418,
      line_coordinates: null,
      jumlah_unit: 1,
      satuan: 'Unit',
      tahun_pemasangan: 2022,
      kondisi_fisik: 'Baik',
      status_operasional: 'Berfungsi',
      status_kewenangan: 'Kota Pematangsiantar',
      foto_url: '',
      tanggal_survei: '2026-10-15',
      tanggal_pemeliharaan_terakhir: '2026-05-19',
      nama_petugas: 'Tim Survei Teknis (Contoh)',
      keterangan: 'Data contoh: sudut pandang cermin cembung optimal.',
    },
    {
      kode_aset: 'CONTOH-APJ-001',
      nama_aset: 'Alat Penerangan Jalan LED Koridor Jl. Asahan (Data Contoh)',
      kategori_id: catMap.get('Alat Penerangan Jalan')!,
      subkategori: 'LPJU Konvensional',
      nama_jalan: 'Jl. Asahan',
      nama_persimpangan: 'Area Perkantoran Timur',
      kecamatan: 'Siantar Timur',
      kelurahan: 'Siopat Suhu',
      latitude: 2.9695,
      longitude: 99.0842,
      line_coordinates: null,
      jumlah_unit: 6,
      satuan: 'Tiang',
      tahun_pemasangan: 2023,
      kondisi_fisik: 'Rusak Sedang',
      status_operasional: 'Berfungsi Sebagian',
      status_kewenangan: 'Kota Pematangsiantar',
      foto_url: '',
      tanggal_survei: '2026-11-22',
      tanggal_pemeliharaan_terakhir: '2026-02-11',
      nama_petugas: 'Tim Survei Teknis (Contoh)',
      keterangan: 'Data contoh: 2 dari 6 lampu padam pada malam hari.',
    },
    {
      kode_aset: 'CONTOH-FPK-001',
      nama_aset: 'Fasilitas Zebra Cross & Pelican Jl. Vihara (Data Contoh - Perlu GPS)',
      kategori_id: catMap.get('Fasilitas Pejalan Kaki')!,
      subkategori: 'Pelican Crossing',
      nama_jalan: 'Jl. Vihara',
      nama_persimpangan: 'Kawasan Pusat Niaga',
      kecamatan: 'Siantar Selatan',
      kelurahan: 'Simalungun',
      latitude: null,
      longitude: null,
      line_coordinates: null,
      jumlah_unit: 1,
      satuan: 'Set',
      tahun_pemasangan: 2020,
      kondisi_fisik: 'Belum Terverifikasi',
      status_operasional: 'Berfungsi',
      status_kewenangan: 'Kota Pematangsiantar',
      foto_url: '',
      tanggal_survei: '2026-12-01',
      tanggal_pemeliharaan_terakhir: '',
      nama_petugas: 'Tim Survei Teknis (Contoh)',
      keterangan: 'Data contoh: sengaja belum memiliki koordinat GPS untuk demo notifikasi aset tanpa koordinat.',
    },
  ];

  const insertInv = db.prepare(`
    INSERT INTO inventaris (
      kode_aset, nama_aset, kategori_id, subkategori, nama_jalan, nama_persimpangan,
      kecamatan, kelurahan, latitude, longitude, line_coordinates, jumlah_unit, satuan,
      tahun_pemasangan, kondisi_fisik, status_operasional, status_kewenangan, foto_url,
      tanggal_survei, tanggal_pemeliharaan_terakhir, nama_petugas, keterangan, is_sample
    ) VALUES (
      @kode_aset, @nama_aset, @kategori_id, @subkategori, @nama_jalan, @nama_persimpangan,
      @kecamatan, @kelurahan, @latitude, @longitude, @line_coordinates, @jumlah_unit, @satuan,
      @tahun_pemasangan, @kondisi_fisik, @status_operasional, @status_kewenangan, @foto_url,
      @tanggal_survei, @tanggal_pemeliharaan_terakhir, @nama_petugas, @keterangan, 1
    )
  `);

  const insertMaint = db.prepare(`
    INSERT INTO pemeliharaan (
      inventaris_id, kode_aset, nama_aset, lokasi, kecamatan, jenis_kerusakan,
      tanggal_pelaporan, tingkat_prioritas, status_penanganan, nama_petugas,
      foto_sebelum, foto_sesudah, tanggal_penyelesaian, keterangan
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const trx = db.transaction(() => {
    for (const item of sampleItems) {
      const info = insertInv.run(item);
      const invId = Number(info.lastInsertRowid);

      if (item.kode_aset === 'CONTOH-WL-002') {
        insertMaint.run(
          invId,
          item.kode_aset,
          item.nama_aset,
          `${item.nama_jalan} · ${item.nama_persimpangan}`,
          item.kecamatan,
          'Aki panel surya tidak menyimpan daya dan lampu beacon padam total.',
          '2026-11-28',
          'Darurat',
          'Belum Ditangani',
          'Regu Teknis 1 (Contoh)',
          '/src/assets/images/asset_warning_light_sample_1797263963860.jpg',
          '',
          '',
          'Memerlukan penggantian baterai VRLA 12V segera karena berada di zona sekolah.'
        );
      } else if (item.kode_aset === 'CONTOH-APILL-002') {
        insertMaint.run(
          invId,
          item.kode_aset,
          item.nama_aset,
          `${item.nama_jalan} · ${item.nama_persimpangan}`,
          item.kecamatan,
          'Modul LED aspek hijau arah utara redup dan timer sinkronisasi bergeser.',
          '2026-11-10',
          'Tinggi',
          'Dalam Proses',
          'Regu APILL Kota (Contoh)',
          '/src/assets/images/asset_traffic_light_sample_1797263963820.jpg',
          '',
          '',
          'Sedang menunggu pengadaan modul LED 30cm di gudang perlengkapan.'
        );
      } else if (item.kode_aset === 'CONTOH-APJ-001') {
        insertMaint.run(
          invId,
          item.kode_aset,
          item.nama_aset,
          `${item.nama_jalan} · ${item.nama_persimpangan}`,
          item.kecamatan,
          '2 unit lampu APJ padam akibat MCB panel terputus.',
          '2026-11-22',
          'Sedang',
          'Dijadwalkan',
          'Regu LPJU (Contoh)',
          '',
          '',
          '',
          'Jadwal pemeriksaan armada skylift minggu ini.'
        );
      } else if (item.kode_aset === 'CONTOH-APILL-001') {
        insertMaint.run(
          invId,
          item.kode_aset,
          item.nama_aset,
          `${item.nama_jalan} · ${item.nama_persimpangan}`,
          item.kecamatan,
          'Pembersihan lensa dan kalibrasi waktu siklus jam sibuk pagi.',
          '2026-08-15',
          'Rendah',
          'Selesai',
          'Regu APILL Kota (Contoh)',
          '/src/assets/images/asset_traffic_light_sample_1797263963820.jpg',
          '/src/assets/images/asset_traffic_light_sample_1797263963820.jpg',
          '2026-08-20',
          'Pemeliharaan berkala selesai tanpa kendala.'
        );
      }
    }
  });

  trx();
}
