import express from 'express';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import multer from 'multer';
import { createServer as createViteServer } from 'vite';
import { db, initializeDatabase } from './server/db';
import {
  clearFailedLogins,
  getRateLimitKey,
  hashPassword,
  isLoginBlocked,
  recordFailedLogin,
  requireAuth,
  requireRole,
  signSessionToken,
  verifyPassword,
  writeAuditLog,
  type AuthenticatedRequest,
} from './server/auth';
import {
  computeInventoryMetrics,
  KECAMATAN_LIST,
  validateCoordinates,
} from './src/utils/silokaLogic';
import type { InventarisItem, PemeliharaanItem, UserRole } from './src/types';

initializeDatabase();

const UPLOAD_DIR = path.resolve(process.cwd(), 'data', 'uploads');
if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

const allowedImageMime = new Set(['image/jpeg', 'image/png', 'image/webp']);
const uploadPhoto = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
    filename: (_req, file, cb) => {
      const ext =
        file.mimetype === 'image/png'
          ? '.png'
          : file.mimetype === 'image/webp'
            ? '.webp'
            : '.jpg';
      cb(null, `siloka_${Date.now()}_${crypto.randomBytes(6).toString('hex')}${ext}`);
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!allowedImageMime.has(file.mimetype)) {
      cb(new Error('Format file harus JPG, PNG, atau WEBP (maksimal 5 MB).'));
      return;
    }
    cb(null, true);
  },
});

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '10mb' }));

// Security headers
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Serve uploaded photos safely with path confinement
app.get('/api/uploads/:filename', (req, res) => {
  const filename = path.basename(req.params.filename || '');
  const resolved = path.resolve(UPLOAD_DIR, filename);
  if (!resolved.startsWith(UPLOAD_DIR + path.sep) || !fs.existsSync(resolved)) {
    res.status(404).json({ error: 'Berkas foto tidak ditemukan.' });
    return;
  }
  res.sendFile(resolved);
});

// Public site settings (for login screen branding & replaceable placeholders)
app.get('/api/public/branding', (_req, res) => {
  const rows = db.prepare(`SELECT kunci, nilai FROM pengaturan`).all() as {
    kunci: string;
    nilai: string;
  }[];
  const map: Record<string, string> = {};
  for (const r of rows) map[r.kunci] = r.nilai;
  res.json(map);
});

// Auth setup status: checks if initial Super Admin needs to be claimed
app.get('/api/auth/setup-status', (_req, res) => {
  const envPass = (process.env.SILOKA_ADMIN_PASSWORD || '').trim();
  const adminCount = (
    db
      .prepare(`SELECT COUNT(*) AS cnt FROM pengguna WHERE role = 'super_admin' AND is_active = 1`)
      .get() as { cnt: number }
  ).cnt;

  res.json({
    needsInitialSetup: envPass === '' && adminCount === 0,
    envManaged: envPass !== '',
  });
});

// One-time atomic first-run Super Admin setup
app.post('/api/auth/setup-admin', (req, res) => {
  const envPass = (process.env.SILOKA_ADMIN_PASSWORD || '').trim();
  if (envPass !== '') {
    res.status(403).json({
      error: 'Administrator telah dikelola melalui konfigurasi server.',
    });
    return;
  }

  const adminCount = (
    db
      .prepare(`SELECT COUNT(*) AS cnt FROM pengguna WHERE role = 'super_admin'`)
      .get() as { cnt: number }
  ).cnt;

  if (adminCount > 0) {
    res.status(403).json({
      error: 'Setup awal sudah terkunci karena administrator telah terdaftar.',
    });
    return;
  }

  const username = String(req.body?.username || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  const nama_lengkap = String(req.body?.nama_lengkap || '').trim();
  const jabatan = String(req.body?.jabatan || 'Administrator SILOKA').trim();
  const nip = String(req.body?.nip || '').trim();

  if (!/^[a-z0-9._-]{3,40}$/.test(username)) {
    res.status(400).json({
      error: 'Username harus 3–40 karakter (huruf kecil, angka, titik, garis bawah, atau tanda hubung).',
    });
    return;
  }
  if (password.length < 8) {
    res.status(400).json({ error: 'Kata sandi minimal 8 karakter.' });
    return;
  }
  if (!nama_lengkap) {
    res.status(400).json({ error: 'Nama lengkap wajib diisi.' });
    return;
  }

  const hash = hashPassword(password);
  const info = db
    .prepare(
      `INSERT INTO pengguna (username, password_hash, nama_lengkap, nip, jabatan, role, foto_profil, is_active, last_login)
       VALUES (?, ?, ?, ?, ?, 'super_admin', '/src/assets/images/avatar_dishub_officer_1797263964934.jpg', 1, datetime('now'))`
    )
    .run(username, hash, nama_lengkap, nip, jabatan);

  const user = {
    id: Number(info.lastInsertRowid),
    username,
    nama_lengkap,
    jabatan,
    role: 'super_admin' as UserRole,
    foto_profil: '/src/assets/images/avatar_dishub_officer_1797263964934.jpg',
  };
  const token = signSessionToken(user);

  writeAuditLog({
    user,
    aksi: 'SETUP_ADMIN',
    modul: 'Autentikasi',
    entitas_kode: username,
    deskripsi: `Akun Super Admin pertama (${username}) berhasil dibuat melalui setup awal.`,
    ip_address: req.ip,
  });

  res.status(201).json({ token, user });
});

// Login route
app.post('/api/auth/login', (req, res) => {
  const username = String(req.body?.username || '').trim().toLowerCase();
  const password = String(req.body?.password || '');

  if (!username || !password) {
    res.status(400).json({ error: 'Username dan kata sandi wajib diisi.' });
    return;
  }

  const rateKey = getRateLimitKey(req, username);
  const blockCheck = isLoginBlocked(rateKey);
  if (blockCheck.blocked) {
    res.status(429).json({
      error: `Terlalu banyak percobaan masuk yang gagal. Coba lagi dalam ${blockCheck.retryMinutes} menit.`,
    });
    return;
  }

  // Support env-configured admin passcode if set
  const envPass = (process.env.SILOKA_ADMIN_PASSWORD || '').trim();
  if (envPass !== '' && username === 'superadmin') {
    const a = Buffer.from(password);
    const b = Buffer.from(envPass);
    if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
      let adminRow = db
        .prepare(`SELECT id, username, nama_lengkap, jabatan, role, foto_profil FROM pengguna WHERE username = 'superadmin'`)
        .get() as (typeof req.body & { id: number; role: UserRole }) | undefined;

      if (!adminRow) {
        const info = db
          .prepare(
            `INSERT INTO pengguna (username, password_hash, nama_lengkap, jabatan, role, foto_profil, is_active, last_login)
             VALUES ('superadmin', ?, 'Administrator Utama Dishub', 'Super Admin SILOKA', 'super_admin', '/src/assets/images/avatar_dishub_officer_1797263964934.jpg', 1, datetime('now'))`
          )
          .run(hashPassword(envPass));
        adminRow = {
          id: Number(info.lastInsertRowid),
          username: 'superadmin',
          nama_lengkap: 'Administrator Utama Dishub',
          jabatan: 'Super Admin SILOKA',
          role: 'super_admin',
          foto_profil: '/src/assets/images/avatar_dishub_officer_1797263964934.jpg',
        };
      }
      clearFailedLogins(rateKey);
      const token = signSessionToken(adminRow);
      writeAuditLog({
        user: adminRow,
        aksi: 'LOGIN',
        modul: 'Autentikasi',
        entitas_kode: adminRow.username,
        deskripsi: 'Berhasil masuk ke sistem SILOKA.',
        ip_address: req.ip,
      });
      res.json({ token, user: adminRow });
      return;
    }
  }

  const userRow = db
    .prepare(
      `SELECT id, username, password_hash, nama_lengkap, jabatan, role, foto_profil, is_active
       FROM pengguna WHERE username = ?`
    )
    .get(username) as
    | {
        id: number;
        username: string;
        password_hash: string;
        nama_lengkap: string;
        jabatan: string;
        role: UserRole;
        foto_profil: string;
        is_active: number;
      }
    | undefined;

  if (!userRow || !verifyPassword(password, userRow.password_hash)) {
    recordFailedLogin(rateKey);
    writeAuditLog({
      username,
      nama_lengkap: userRow?.nama_lengkap || username,
      role: userRow?.role || 'unknown',
      aksi: 'LOGIN_FAILED',
      modul: 'Autentikasi',
      entitas_kode: username,
      deskripsi: `Percobaan login gagal untuk username "${username}".`,
      ip_address: req.ip,
    });
    res.status(401).json({ error: 'Username atau kata sandi tidak sesuai.' });
    return;
  }

  if (!userRow.is_active) {
    res.status(403).json({
      error: 'Akun Anda dinonaktifkan. Hubungi Administrator SILOKA.',
    });
    return;
  }

  clearFailedLogins(rateKey);
  db.prepare(`UPDATE pengguna SET last_login = datetime('now') WHERE id = ?`).run(userRow.id);

  const userPayload = {
    id: userRow.id,
    username: userRow.username,
    nama_lengkap: userRow.nama_lengkap,
    jabatan: userRow.jabatan,
    role: userRow.role,
    foto_profil:
      userRow.foto_profil || '/src/assets/images/avatar_dishub_officer_1797263964934.jpg',
  };
  const token = signSessionToken(userPayload);

  writeAuditLog({
    user: userPayload,
    aksi: 'LOGIN',
    modul: 'Autentikasi',
    entitas_kode: userRow.username,
    deskripsi: `Berhasil masuk ke sistem sebagai ${userRow.role}.`,
    ip_address: req.ip,
  });

  res.json({ token, user: userPayload });
});

app.post('/api/auth/logout', requireAuth, (req: AuthenticatedRequest, res) => {
  writeAuditLog({
    user: req.user,
    aksi: 'LOGOUT',
    modul: 'Autentikasi',
    entitas_kode: req.user?.username,
    deskripsi: 'Keluar dari sesi SILOKA.',
    ip_address: req.ip,
  });
  res.json({ ok: true });
});

app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
  res.json({ user: req.user });
});

// Upload documentation photo
app.post(
  '/api/upload/photo',
  requireAuth,
  requireRole(['super_admin', 'admin_operator']),
  (req, res) => {
    uploadPhoto.single('photo')(req, res, (err) => {
      if (err) {
        res.status(400).json({ error: err.message || 'Gagal mengunggah foto.' });
        return;
      }
      if (!req.file) {
        res.status(400).json({ error: 'Tidak ada berkas foto yang dikirim.' });
        return;
      }
      res.json({ url: `/api/uploads/${req.file.filename}` });
    });
  }
);

// Dashboard summary endpoint
app.get('/api/dashboard/summary', requireAuth, (_req, res) => {
  const itemsRaw = db
    .prepare(
      `SELECT i.*, k.nama AS kategori_nama
       FROM inventaris i
       JOIN kategori_inventaris k ON k.id = i.kategori_id
       WHERE i.is_archived = 0
       ORDER BY i.updated_at DESC`
    )
    .all() as (Omit<InventarisItem, 'line_coordinates'> & { line_coordinates: string | null })[];

  const items: InventarisItem[] = itemsRaw.map((row) => ({
    ...row,
    line_coordinates: row.line_coordinates ? JSON.parse(row.line_coordinates) : null,
  }));

  const maintenanceList = db
    .prepare(`SELECT * FROM pemeliharaan ORDER BY tanggal_pelaporan DESC`)
    .all() as PemeliharaanItem[];

  const metrics = computeInventoryMetrics(items, maintenanceList);

  const kondisiBreakdown = {
    Baik: items.filter((i) => i.kondisi_fisik === 'Baik').length,
    'Rusak Ringan': items.filter((i) => i.kondisi_fisik === 'Rusak Ringan').length,
    'Rusak Sedang': items.filter((i) => i.kondisi_fisik === 'Rusak Sedang').length,
    'Rusak Berat': items.filter((i) => i.kondisi_fisik === 'Rusak Berat').length,
    'Belum Terverifikasi': items.filter((i) => i.kondisi_fisik === 'Belum Terverifikasi').length,
  };

  const kecamatanBreakdown = KECAMATAN_LIST.map((kec) => ({
    kecamatan: kec,
    jumlah: items.filter((i) => i.kecamatan === kec).length,
  }));

  // Maintenance progress trend (grouped by month)
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const trendMap = new Map<string, { dilaporkan: number; selesai: number }>();
  for (const m of maintenanceList) {
    const dt = new Date(m.tanggal_pelaporan || m.created_at);
    const label = Number.isNaN(dt.getTime()) ? 'Lainnya' : `${monthNames[dt.getMonth()]} ${dt.getFullYear()}`;
    const entry = trendMap.get(label) || { dilaporkan: 0, selesai: 0 };
    entry.dilaporkan += 1;
    if (m.status_penanganan === 'Selesai') entry.selesai += 1;
    trendMap.set(label, entry);
  }
  const pemeliharaanTrend = Array.from(trendMap.entries()).map(([bulan, vals]) => ({
    bulan,
    ...vals,
  }));

  const priorityAssets = items
    .filter(
      (i) =>
        i.kondisi_fisik === 'Rusak Berat' ||
        i.kondisi_fisik === 'Rusak Sedang' ||
        i.latitude === null
    )
    .slice(0, 8);

  const recentUpdates = db
    .prepare(`SELECT * FROM audit_log ORDER BY id DESC LIMIT 10`)
    .all();

  const activeMaintenance = maintenanceList.filter((m) => m.status_penanganan !== 'Selesai');

  res.json({
    ...metrics,
    rusakBeratCount: kondisiBreakdown['Rusak Berat'],
    kondisiBreakdown,
    kecamatanBreakdown,
    pemeliharaanTrend,
    priorityAssets,
    recentUpdates,
    activeMaintenance,
  });
});

// Categories endpoints
app.get('/api/kategori', requireAuth, (_req, res) => {
  const rows = db
    .prepare(`SELECT * FROM kategori_inventaris ORDER BY urutan ASC, id ASC`)
    .all() as {
    id: number;
    nama: string;
    kode_singkat: string;
    ikon: string;
    supports_line: number;
    subkategori_json: string;
    urutan: number;
    is_active: number;
  }[];

  res.json(
    rows.map((r) => ({
      id: r.id,
      nama: r.nama,
      kode_singkat: r.kode_singkat,
      ikon: r.ikon,
      supports_line: r.supports_line,
      subkategori_list: JSON.parse(r.subkategori_json || '[]'),
      urutan: r.urutan,
      is_active: r.is_active,
    }))
  );
});

app.post(
  '/api/kategori',
  requireAuth,
  requireRole(['super_admin']),
  (req: AuthenticatedRequest, res) => {
    const nama = String(req.body?.nama || '').trim();
    const kode_singkat = String(req.body?.kode_singkat || '').trim().toUpperCase();
    const ikon = String(req.body?.ikon || 'MapPin').trim();
    const supports_line = req.body?.supports_line ? 1 : 0;
    const subkategori_list = Array.isArray(req.body?.subkategori_list)
      ? req.body.subkategori_list.map((s: unknown) => String(s).trim()).filter(Boolean)
      : [];

    if (!nama || !kode_singkat) {
      res.status(400).json({ error: 'Nama kategori dan kode singkat wajib diisi.' });
      return;
    }

    try {
      const maxUrutan = (
        db.prepare(`SELECT COALESCE(MAX(urutan), 0) AS m FROM kategori_inventaris`).get() as {
          m: number;
        }
      ).m;

      const info = db
        .prepare(
          `INSERT INTO kategori_inventaris (nama, kode_singkat, ikon, supports_line, subkategori_json, urutan)
           VALUES (?, ?, ?, ?, ?, ?)`
        )
        .run(nama, kode_singkat, ikon, supports_line, JSON.stringify(subkategori_list), maxUrutan + 1);

      writeAuditLog({
        user: req.user,
        aksi: 'CREATE',
        modul: 'Kategori',
        entitas_kode: kode_singkat,
        deskripsi: `Menambahkan kategori inventaris "${nama}".`,
        ip_address: req.ip,
      });

      res.status(201).json({ id: Number(info.lastInsertRowid) });
    } catch {
      res.status(409).json({ error: 'Nama kategori sudah terdaftar.' });
    }
  }
);

app.put(
  '/api/kategori/:id',
  requireAuth,
  requireRole(['super_admin']),
  (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    const nama = String(req.body?.nama || '').trim();
    const kode_singkat = String(req.body?.kode_singkat || '').trim().toUpperCase();
    const supports_line = req.body?.supports_line ? 1 : 0;
    const is_active = req.body?.is_active === 0 ? 0 : 1;
    const subkategori_list = Array.isArray(req.body?.subkategori_list)
      ? req.body.subkategori_list.map((s: unknown) => String(s).trim()).filter(Boolean)
      : [];

    if (!nama || !kode_singkat) {
      res.status(400).json({ error: 'Nama kategori dan kode singkat wajib diisi.' });
      return;
    }

    db.prepare(
      `UPDATE kategori_inventaris
       SET nama = ?, kode_singkat = ?, supports_line = ?, subkategori_json = ?, is_active = ?
       WHERE id = ?`
    ).run(nama, kode_singkat, supports_line, JSON.stringify(subkategori_list), is_active, id);

    writeAuditLog({
      user: req.user,
      aksi: 'UPDATE',
      modul: 'Kategori',
      entitas_kode: kode_singkat,
      deskripsi: `Memperbarui kategori inventaris "${nama}".`,
      ip_address: req.ip,
    });

    res.json({ ok: true });
  }
);

// Inventory endpoints
app.get('/api/inventaris', requireAuth, (req, res) => {
  const includeArchived = req.query.archived === '1';
  const rows = db
    .prepare(
      `SELECT i.*, k.nama AS kategori_nama
       FROM inventaris i
       JOIN kategori_inventaris k ON k.id = i.kategori_id
       WHERE (? = 1 OR i.is_archived = 0)
       ORDER BY i.updated_at DESC, i.id DESC`
    )
    .all(includeArchived ? 1 : 0) as (Omit<InventarisItem, 'line_coordinates'> & {
    line_coordinates: string | null;
  })[];

  res.json(
    rows.map((r) => ({
      ...r,
      line_coordinates: r.line_coordinates ? JSON.parse(r.line_coordinates) : null,
    }))
  );
});

app.get('/api/inventaris/:id', requireAuth, (req, res) => {
  const param = req.params.id;
  const byNumeric = /^\d+$/.test(param);
  const row = db
    .prepare(
      `SELECT i.*, k.nama AS kategori_nama
       FROM inventaris i
       JOIN kategori_inventaris k ON k.id = i.kategori_id
       WHERE ${byNumeric ? 'i.id = ?' : 'UPPER(i.kode_aset) = UPPER(?)'}`
    )
    .get(byNumeric ? Number(param) : param) as
    | (Omit<InventarisItem, 'line_coordinates'> & { line_coordinates: string | null })
    | undefined;

  if (!row) {
    res.status(404).json({ error: 'Data inventaris tidak ditemukan.' });
    return;
  }

  const history = db
    .prepare(`SELECT * FROM riwayat_kondisi WHERE inventaris_id = ? ORDER BY id DESC`)
    .all(row.id);

  const maintenance = db
    .prepare(`SELECT * FROM pemeliharaan WHERE inventaris_id = ? ORDER BY id DESC`)
    .all(row.id);

  res.json({
    item: {
      ...row,
      line_coordinates: row.line_coordinates ? JSON.parse(row.line_coordinates) : null,
    },
    history,
    maintenance,
  });
});

app.post(
  '/api/inventaris',
  requireAuth,
  requireRole(['super_admin', 'admin_operator']),
  (req: AuthenticatedRequest, res) => {
    const body = req.body || {};
    const kode_aset = String(body.kode_aset || '').trim().toUpperCase();
    const nama_aset = String(body.nama_aset || '').trim();
    const kategori_id = Number(body.kategori_id);
    const nama_jalan = String(body.nama_jalan || '').trim();
    const kecamatan = String(body.kecamatan || '').trim();

    if (!kode_aset || !nama_aset || !kategori_id || !nama_jalan || !kecamatan) {
      res.status(400).json({
        error: 'Kode aset, nama aset, kategori, nama jalan, dan kecamatan wajib diisi.',
      });
      return;
    }

    const coord = validateCoordinates(body.latitude, body.longitude);
    if (!coord.valid) {
      res.status(400).json({ error: coord.error || 'Koordinat tidak valid.' });
      return;
    }

    const lineCoordsJson =
      Array.isArray(body.line_coordinates) && body.line_coordinates.length >= 2
        ? JSON.stringify(body.line_coordinates)
        : null;

    try {
      const info = db
        .prepare(
          `INSERT INTO inventaris (
            kode_aset, nama_aset, kategori_id, subkategori, nama_jalan, nama_persimpangan,
            kecamatan, kelurahan, latitude, longitude, line_coordinates, jumlah_unit, satuan,
            tahun_pemasangan, kondisi_fisik, status_operasional, status_kewenangan, foto_url,
            tanggal_survei, tanggal_pemeliharaan_terakhir, nama_petugas, keterangan, is_sample
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`
        )
        .run(
          kode_aset,
          nama_aset,
          kategori_id,
          String(body.subkategori || '').trim(),
          nama_jalan,
          String(body.nama_persimpangan || '').trim(),
          kecamatan,
          String(body.kelurahan || '').trim(),
          coord.lat,
          coord.lng,
          lineCoordsJson,
          Number(body.jumlah_unit) || 1,
          String(body.satuan || 'Unit').trim(),
          body.tahun_pemasangan ? Number(body.tahun_pemasangan) : null,
          String(body.kondisi_fisik || 'Belum Terverifikasi'),
          String(body.status_operasional || 'Berfungsi'),
          String(body.status_kewenangan || 'Kota Pematangsiantar'),
          String(body.foto_url || ''),
          String(body.tanggal_survei || new Date().toISOString().slice(0, 10)),
          String(body.tanggal_pemeliharaan_terakhir || ''),
          String(body.nama_petugas || req.user?.nama_lengkap || ''),
          String(body.keterangan || '')
        );

      const newId = Number(info.lastInsertRowid);
      db.prepare(
        `INSERT INTO riwayat_kondisi (inventaris_id, kode_aset, kondisi_sebelum, kondisi_sesudah, status_sebelum, status_sesudah, petugas, catatan)
         VALUES (?, ?, '-', ?, '-', ?, ?, 'Pendataan awal aset')`
      ).run(
        newId,
        kode_aset,
        String(body.kondisi_fisik || 'Belum Terverifikasi'),
        String(body.status_operasional || 'Berfungsi'),
        req.user?.nama_lengkap || 'Petugas'
      );

      writeAuditLog({
        user: req.user,
        aksi: 'CREATE',
        modul: 'Inventaris',
        entitas_kode: kode_aset,
        deskripsi: `Menambahkan aset inventaris "${nama_aset}" di ${nama_jalan}, Kec. ${kecamatan}.`,
        ip_address: req.ip,
      });

      res.status(201).json({ id: newId });
    } catch {
      res.status(409).json({ error: `Kode aset "${kode_aset}" sudah terdaftar di database.` });
    }
  }
);

app.put(
  '/api/inventaris/:id',
  requireAuth,
  requireRole(['super_admin', 'admin_operator']),
  (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    const existing = db.prepare(`SELECT * FROM inventaris WHERE id = ?`).get(id) as
      | InventarisItem
      | undefined;

    if (!existing) {
      res.status(404).json({ error: 'Data inventaris tidak ditemukan.' });
      return;
    }

    const body = req.body || {};
    const kode_aset = String(body.kode_aset || existing.kode_aset).trim().toUpperCase();
    const nama_aset = String(body.nama_aset || existing.nama_aset).trim();
    const kategori_id = Number(body.kategori_id || existing.kategori_id);
    const nama_jalan = String(body.nama_jalan || existing.nama_jalan).trim();
    const kecamatan = String(body.kecamatan || existing.kecamatan).trim();

    const coord = validateCoordinates(
      body.latitude !== undefined ? body.latitude : existing.latitude,
      body.longitude !== undefined ? body.longitude : existing.longitude
    );
    if (!coord.valid) {
      res.status(400).json({ error: coord.error || 'Koordinat tidak valid.' });
      return;
    }

    const nextKondisi = String(body.kondisi_fisik || existing.kondisi_fisik);
    const nextStatus = String(body.status_operasional || existing.status_operasional);

    const lineCoordsJson =
      body.line_coordinates !== undefined
        ? Array.isArray(body.line_coordinates) && body.line_coordinates.length >= 2
          ? JSON.stringify(body.line_coordinates)
          : null
        : (existing.line_coordinates as unknown as string | null);

    try {
      db.prepare(
        `UPDATE inventaris SET
          kode_aset = ?, nama_aset = ?, kategori_id = ?, subkategori = ?,
          nama_jalan = ?, nama_persimpangan = ?, kecamatan = ?, kelurahan = ?,
          latitude = ?, longitude = ?, line_coordinates = ?, jumlah_unit = ?, satuan = ?,
          tahun_pemasangan = ?, kondisi_fisik = ?, status_operasional = ?, status_kewenangan = ?,
          foto_url = ?, tanggal_survei = ?, tanggal_pemeliharaan_terakhir = ?, nama_petugas = ?,
          keterangan = ?, updated_at = datetime('now')
         WHERE id = ?`
      ).run(
        kode_aset,
        nama_aset,
        kategori_id,
        String(body.subkategori ?? existing.subkategori),
        nama_jalan,
        String(body.nama_persimpangan ?? existing.nama_persimpangan),
        kecamatan,
        String(body.kelurahan ?? existing.kelurahan),
        coord.lat,
        coord.lng,
        lineCoordsJson,
        Number(body.jumlah_unit ?? existing.jumlah_unit) || 1,
        String(body.satuan ?? existing.satuan),
        body.tahun_pemasangan !== undefined
          ? body.tahun_pemasangan
            ? Number(body.tahun_pemasangan)
            : null
          : existing.tahun_pemasangan,
        nextKondisi,
        nextStatus,
        String(body.status_kewenangan ?? existing.status_kewenangan),
        String(body.foto_url ?? existing.foto_url),
        String(body.tanggal_survei ?? existing.tanggal_survei),
        String(body.tanggal_pemeliharaan_terakhir ?? existing.tanggal_pemeliharaan_terakhir),
        String(body.nama_petugas ?? existing.nama_petugas),
        String(body.keterangan ?? existing.keterangan),
        id
      );

      if (
        existing.kondisi_fisik !== nextKondisi ||
        existing.status_operasional !== nextStatus
      ) {
        db.prepare(
          `INSERT INTO riwayat_kondisi (inventaris_id, kode_aset, kondisi_sebelum, kondisi_sesudah, status_sebelum, status_sesudah, petugas, catatan)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          id,
          kode_aset,
          existing.kondisi_fisik,
          nextKondisi,
          existing.status_operasional,
          nextStatus,
          req.user?.nama_lengkap || 'Petugas',
          String(body.catatan_kondisi || 'Pembaruan data & kondisi aset')
        );
      }

      writeAuditLog({
        user: req.user,
        aksi: 'UPDATE',
        modul: 'Inventaris',
        entitas_kode: kode_aset,
        deskripsi: `Memperbarui aset "${nama_aset}" (Kondisi: ${nextKondisi}).`,
        ip_address: req.ip,
      });

      res.json({ ok: true });
    } catch {
      res.status(409).json({ error: `Kode aset "${kode_aset}" sudah digunakan aset lain.` });
    }
  }
);

app.post(
  '/api/inventaris/:id/archive',
  requireAuth,
  requireRole(['super_admin', 'admin_operator']),
  (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    const restore = Boolean(req.body?.restore);
    const existing = db.prepare(`SELECT kode_aset, nama_aset FROM inventaris WHERE id = ?`).get(id) as
      | { kode_aset: string; nama_aset: string }
      | undefined;

    if (!existing) {
      res.status(404).json({ error: 'Aset tidak ditemukan.' });
      return;
    }

    db.prepare(`UPDATE inventaris SET is_archived = ?, updated_at = datetime('now') WHERE id = ?`).run(
      restore ? 0 : 1,
      id
    );

    writeAuditLog({
      user: req.user,
      aksi: restore ? 'RESTORE_ASSET' : 'ARCHIVE',
      modul: 'Inventaris',
      entitas_kode: existing.kode_aset,
      deskripsi: `${restore ? 'Memulihkan' : 'Mengarsipkan'} aset "${existing.nama_aset}".`,
      ip_address: req.ip,
    });

    res.json({ ok: true });
  }
);

app.delete(
  '/api/inventaris/:id',
  requireAuth,
  requireRole(['super_admin']),
  (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    const existing = db.prepare(`SELECT kode_aset, nama_aset FROM inventaris WHERE id = ?`).get(id) as
      | { kode_aset: string; nama_aset: string }
      | undefined;

    if (!existing) {
      res.status(404).json({ error: 'Aset tidak ditemukan.' });
      return;
    }

    db.prepare(`DELETE FROM inventaris WHERE id = ?`).run(id);
    writeAuditLog({
      user: req.user,
      aksi: 'DELETE',
      modul: 'Inventaris',
      entitas_kode: existing.kode_aset,
      deskripsi: `Menghapus permanen aset "${existing.nama_aset}".`,
      ip_address: req.ip,
    });
    res.json({ ok: true });
  }
);

// Bulk Excel Import commit endpoint
app.post(
  '/api/inventaris/import',
  requireAuth,
  requireRole(['super_admin', 'admin_operator']),
  (req: AuthenticatedRequest, res) => {
    const rows = Array.isArray(req.body?.rows) ? req.body.rows : [];
    const duplicateMode = req.body?.duplicateMode === 'update' ? 'update' : 'skip';

    if (rows.length === 0) {
      res.status(400).json({ error: 'Tidak ada baris valid untuk diimpor.' });
      return;
    }

    const cats = db.prepare(`SELECT id, nama FROM kategori_inventaris`).all() as {
      id: number;
      nama: string;
    }[];
    const catByName = new Map(cats.map((c) => [c.nama.toLowerCase(), c.id]));
    const fallbackCatId = cats[cats.length - 1]?.id || 1;

    const findCatId = (name: string): number => {
      const n = name.trim().toLowerCase();
      if (catByName.has(n)) return catByName.get(n)!;
      for (const [k, id] of catByName.entries()) {
        if (k.includes(n) || n.includes(k)) return id;
      }
      return fallbackCatId;
    };

    const insertStmt = db.prepare(`
      INSERT INTO inventaris (
        kode_aset, nama_aset, kategori_id, subkategori, nama_jalan, nama_persimpangan,
        kecamatan, kelurahan, latitude, longitude, jumlah_unit, satuan, tahun_pemasangan,
        kondisi_fisik, status_operasional, status_kewenangan, tanggal_survei, nama_petugas, keterangan, is_sample
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
    `);

    const updateStmt = db.prepare(`
      UPDATE inventaris SET
        nama_aset = ?, kategori_id = ?, subkategori = ?, nama_jalan = ?, nama_persimpangan = ?,
        kecamatan = ?, kelurahan = ?, latitude = ?, longitude = ?, jumlah_unit = ?, satuan = ?,
        tahun_pemasangan = ?, kondisi_fisik = ?, status_operasional = ?, status_kewenangan = ?,
        tanggal_survei = ?, nama_petugas = ?, keterangan = ?, is_archived = 0, updated_at = datetime('now')
      WHERE UPPER(kode_aset) = UPPER(?)
    `);

    let inserted = 0;
    let updated = 0;
    let skipped = 0;

    const trx = db.transaction(() => {
      for (const r of rows) {
        const kode = String(r.kode_aset || '').trim().toUpperCase();
        if (!kode) {
          skipped++;
          continue;
        }
        const catId = findCatId(String(r.kategori_nama || ''));
        const existing = db
          .prepare(`SELECT id FROM inventaris WHERE UPPER(kode_aset) = UPPER(?)`)
          .get(kode) as { id: number } | undefined;

        if (existing) {
          if (duplicateMode === 'update') {
            updateStmt.run(
              String(r.nama_aset || ''),
              catId,
              String(r.subkategori || ''),
              String(r.nama_jalan || ''),
              String(r.nama_persimpangan || ''),
              String(r.kecamatan || ''),
              String(r.kelurahan || ''),
              r.latitude ?? null,
              r.longitude ?? null,
              Number(r.jumlah_unit) || 1,
              String(r.satuan || 'Unit'),
              r.tahun_pemasangan ? Number(r.tahun_pemasangan) : null,
              String(r.kondisi_fisik || 'Belum Terverifikasi'),
              String(r.status_operasional || 'Berfungsi'),
              String(r.status_kewenangan || 'Kota Pematangsiantar'),
              String(r.tanggal_survei || new Date().toISOString().slice(0, 10)),
              String(r.nama_petugas || req.user?.nama_lengkap || ''),
              String(r.keterangan || ''),
              kode
            );
            updated++;
          } else {
            skipped++;
          }
        } else {
          insertStmt.run(
            kode,
            String(r.nama_aset || ''),
            catId,
            String(r.subkategori || ''),
            String(r.nama_jalan || ''),
            String(r.nama_persimpangan || ''),
            String(r.kecamatan || ''),
            String(r.kelurahan || ''),
            r.latitude ?? null,
            r.longitude ?? null,
            Number(r.jumlah_unit) || 1,
            String(r.satuan || 'Unit'),
            r.tahun_pemasangan ? Number(r.tahun_pemasangan) : null,
            String(r.kondisi_fisik || 'Belum Terverifikasi'),
            String(r.status_operasional || 'Berfungsi'),
            String(r.status_kewenangan || 'Kota Pematangsiantar'),
            String(r.tanggal_survei || new Date().toISOString().slice(0, 10)),
            String(r.nama_petugas || req.user?.nama_lengkap || ''),
            String(r.keterangan || '')
          );
          inserted++;
        }
      }
    });

    trx();

    writeAuditLog({
      user: req.user,
      aksi: 'IMPORT',
      modul: 'Import Excel',
      entitas_kode: `${inserted + updated} baris`,
      deskripsi: `Import Excel selesai: ${inserted} ditambah, ${updated} diperbarui, ${skipped} dilewati.`,
      ip_address: req.ip,
    });

    res.json({ inserted, updated, skipped });
  }
);

// Maintenance endpoints
app.get('/api/pemeliharaan', requireAuth, (_req, res) => {
  const rows = db
    .prepare(`SELECT * FROM pemeliharaan ORDER BY tanggal_pelaporan DESC, id DESC`)
    .all();
  res.json(rows);
});

app.post(
  '/api/pemeliharaan',
  requireAuth,
  requireRole(['super_admin', 'admin_operator']),
  (req: AuthenticatedRequest, res) => {
    const b = req.body || {};
    const kode_aset = String(b.kode_aset || '').trim().toUpperCase();
    const lokasi = String(b.lokasi || '').trim();
    const jenis_kerusakan = String(b.jenis_kerusakan || '').trim();

    if (!kode_aset || !lokasi || !jenis_kerusakan) {
      res.status(400).json({ error: 'Kode aset, lokasi, dan jenis kerusakan wajib diisi.' });
      return;
    }

    const linked = db
      .prepare(`SELECT id, nama_aset, kecamatan FROM inventaris WHERE UPPER(kode_aset) = UPPER(?)`)
      .get(kode_aset) as { id: number; nama_aset: string; kecamatan: string } | undefined;

    const info = db
      .prepare(
        `INSERT INTO pemeliharaan (
          inventaris_id, kode_aset, nama_aset, lokasi, kecamatan, jenis_kerusakan,
          tanggal_pelaporan, tingkat_prioritas, status_penanganan, nama_petugas,
          foto_sebelum, foto_sesudah, tanggal_penyelesaian, keterangan
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        linked?.id ?? (b.inventaris_id ? Number(b.inventaris_id) : null),
        kode_aset,
        String(b.nama_aset || linked?.nama_aset || kode_aset),
        lokasi,
        String(b.kecamatan || linked?.kecamatan || ''),
        jenis_kerusakan,
        String(b.tanggal_pelaporan || new Date().toISOString().slice(0, 10)),
        String(b.tingkat_prioritas || 'Sedang'),
        String(b.status_penanganan || 'Belum Ditangani'),
        String(b.nama_petugas || req.user?.nama_lengkap || ''),
        String(b.foto_sebelum || ''),
        String(b.foto_sesudah || ''),
        String(b.tanggal_penyelesaian || ''),
        String(b.keterangan || '')
      );

    writeAuditLog({
      user: req.user,
      aksi: 'MAINTENANCE',
      modul: 'Pemeliharaan',
      entitas_kode: kode_aset,
      deskripsi: `Mencatat laporan pemeliharaan untuk ${kode_aset} (${b.tingkat_prioritas || 'Sedang'}).`,
      ip_address: req.ip,
    });

    res.status(201).json({ id: Number(info.lastInsertRowid) });
  }
);

app.put(
  '/api/pemeliharaan/:id',
  requireAuth,
  requireRole(['super_admin', 'admin_operator']),
  (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    const existing = db.prepare(`SELECT * FROM pemeliharaan WHERE id = ?`).get(id) as
      | PemeliharaanItem
      | undefined;

    if (!existing) {
      res.status(404).json({ error: 'Data pemeliharaan tidak ditemukan.' });
      return;
    }

    const b = req.body || {};
    const status_penanganan = String(b.status_penanganan || existing.status_penanganan);
    const tanggal_penyelesaian =
      status_penanganan === 'Selesai'
        ? String(b.tanggal_penyelesaian || new Date().toISOString().slice(0, 10))
        : String(b.tanggal_penyelesaian ?? existing.tanggal_penyelesaian);

    db.prepare(
      `UPDATE pemeliharaan SET
        jenis_kerusakan = ?, tingkat_prioritas = ?, status_penanganan = ?,
        nama_petugas = ?, foto_sebelum = ?, foto_sesudah = ?,
        tanggal_penyelesaian = ?, keterangan = ?, updated_at = datetime('now')
       WHERE id = ?`
    ).run(
      String(b.jenis_kerusakan ?? existing.jenis_kerusakan),
      String(b.tingkat_prioritas ?? existing.tingkat_prioritas),
      status_penanganan,
      String(b.nama_petugas ?? existing.nama_petugas),
      String(b.foto_sebelum ?? existing.foto_sebelum),
      String(b.foto_sesudah ?? existing.foto_sesudah),
      tanggal_penyelesaian,
      String(b.keterangan ?? existing.keterangan),
      id
    );

    // Sync asset condition if requested when completed
    if (status_penanganan === 'Selesai' && b.pulihkan_kondisi_aset && existing.inventaris_id) {
      const inv = db
        .prepare(`SELECT kondisi_fisik, status_operasional FROM inventaris WHERE id = ?`)
        .get(existing.inventaris_id) as { kondisi_fisik: string; status_operasional: string } | undefined;

      db.prepare(
        `UPDATE inventaris
         SET kondisi_fisik = 'Baik', status_operasional = 'Berfungsi',
             tanggal_pemeliharaan_terakhir = ?, updated_at = datetime('now')
         WHERE id = ?`
      ).run(tanggal_penyelesaian, existing.inventaris_id);

      if (inv) {
        db.prepare(
          `INSERT INTO riwayat_kondisi (inventaris_id, kode_aset, kondisi_sebelum, kondisi_sesudah, status_sebelum, status_sesudah, petugas, catatan)
           VALUES (?, ?, ?, 'Baik', ?, 'Berfungsi', ?, 'Pemeliharaan selesai')`
        ).run(
          existing.inventaris_id,
          existing.kode_aset,
          inv.kondisi_fisik,
          inv.status_operasional,
          req.user?.nama_lengkap || 'Teknisi'
        );
      }
    }

    writeAuditLog({
      user: req.user,
      aksi: 'UPDATE',
      modul: 'Pemeliharaan',
      entitas_kode: existing.kode_aset,
      deskripsi: `Memperbarui status pemeliharaan ${existing.kode_aset} menjadi "${status_penanganan}".`,
      ip_address: req.ip,
    });

    res.json({ ok: true });
  }
);

// Audit log endpoints
app.get('/api/audit-log', requireAuth, (req: AuthenticatedRequest, res) => {
  const limit = req.user?.role === 'super_admin' ? 250 : 100;
  const rows = db
    .prepare(`SELECT * FROM audit_log ORDER BY id DESC LIMIT ?`)
    .all(limit);
  res.json(rows);
});

app.post('/api/audit-log/export', requireAuth, (req: AuthenticatedRequest, res) => {
  const format = String(req.body?.format || 'Excel');
  const scope = String(req.body?.scope || 'Data Inventaris');
  writeAuditLog({
    user: req.user,
    aksi: 'EXPORT',
    modul: 'Laporan & Ekspor',
    entitas_kode: format,
    deskripsi: `Mengunduh ekspor ${format} (${scope}).`,
    ip_address: req.ip,
  });
  res.json({ ok: true });
});

// User Management (Super Admin only)
app.get(
  '/api/pengguna',
  requireAuth,
  requireRole(['super_admin']),
  (_req, res) => {
    const rows = db
      .prepare(
        `SELECT id, username, nama_lengkap, nip, jabatan, role, foto_profil, is_active, created_at, last_login
         FROM pengguna ORDER BY id ASC`
      )
      .all();
    res.json(rows);
  }
);

app.post(
  '/api/pengguna',
  requireAuth,
  requireRole(['super_admin']),
  (req: AuthenticatedRequest, res) => {
    const username = String(req.body?.username || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const nama_lengkap = String(req.body?.nama_lengkap || '').trim();
    const nip = String(req.body?.nip || '').trim();
    const jabatan = String(req.body?.jabatan || '').trim();
    const role = String(req.body?.role || 'viewer') as UserRole;

    if (!/^[a-z0-9._-]{3,40}$/.test(username)) {
      res.status(400).json({ error: 'Format username tidak valid (3–40 karakter).' });
      return;
    }
    if (password.length < 8) {
      res.status(400).json({ error: 'Kata sandi minimal 8 karakter.' });
      return;
    }
    if (!nama_lengkap) {
      res.status(400).json({ error: 'Nama lengkap wajib diisi.' });
      return;
    }
    if (!['super_admin', 'admin_operator', 'viewer'].includes(role)) {
      res.status(400).json({ error: 'Peran pengguna tidak valid.' });
      return;
    }

    try {
      const info = db
        .prepare(
          `INSERT INTO pengguna (username, password_hash, nama_lengkap, nip, jabatan, role, foto_profil, is_active)
           VALUES (?, ?, ?, ?, ?, ?, '/src/assets/images/avatar_dishub_officer_1797263964934.jpg', 1)`
        )
        .run(username, hashPassword(password), nama_lengkap, nip, jabatan, role);

      writeAuditLog({
        user: req.user,
        aksi: 'CREATE',
        modul: 'Pengguna',
        entitas_kode: username,
        deskripsi: `Menambahkan akun pengguna "${nama_lengkap}" dengan peran ${role}.`,
        ip_address: req.ip,
      });

      res.status(201).json({ id: Number(info.lastInsertRowid) });
    } catch {
      res.status(409).json({ error: `Username "${username}" sudah digunakan.` });
    }
  }
);

app.put(
  '/api/pengguna/:id',
  requireAuth,
  requireRole(['super_admin']),
  (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    const existing = db.prepare(`SELECT * FROM pengguna WHERE id = ?`).get(id) as
      | { id: number; username: string; role: UserRole }
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
      return;
    }

    const nama_lengkap = String(req.body?.nama_lengkap || '').trim();
    const nip = String(req.body?.nip || '').trim();
    const jabatan = String(req.body?.jabatan || '').trim();
    const role = String(req.body?.role || existing.role) as UserRole;
    const is_active = req.body?.is_active === 0 ? 0 : 1;
    const newPassword = String(req.body?.password || '');

    if (!nama_lengkap) {
      res.status(400).json({ error: 'Nama lengkap wajib diisi.' });
      return;
    }

    if (newPassword) {
      if (newPassword.length < 8) {
        res.status(400).json({ error: 'Kata sandi baru minimal 8 karakter.' });
        return;
      }
      db.prepare(
        `UPDATE pengguna SET nama_lengkap = ?, nip = ?, jabatan = ?, role = ?, is_active = ?, password_hash = ?, updated_at = datetime('now') WHERE id = ?`
      ).run(nama_lengkap, nip, jabatan, role, is_active, hashPassword(newPassword), id);
    } else {
      db.prepare(
        `UPDATE pengguna SET nama_lengkap = ?, nip = ?, jabatan = ?, role = ?, is_active = ?, updated_at = datetime('now') WHERE id = ?`
      ).run(nama_lengkap, nip, jabatan, role, is_active, id);
    }

    writeAuditLog({
      user: req.user,
      aksi: 'UPDATE',
      modul: 'Pengguna',
      entitas_kode: existing.username,
      deskripsi: `Memperbarui akun "${existing.username}" (Peran: ${role}, Aktif: ${is_active ? 'Ya' : 'Tidak'}).`,
      ip_address: req.ip,
    });

    res.json({ ok: true });
  }
);

// Settings & Database Backup/Restore (Super Admin)
app.put(
  '/api/pengaturan',
  requireAuth,
  requireRole(['super_admin']),
  (req: AuthenticatedRequest, res) => {
    const allowedKeys = [
      'app_name',
      'app_subtitle',
      'instansi',
      'wilayah',
      'alamat_kantor',
      'kepala_dinas_nama',
      'kepala_dinas_nip',
      'logo_pemko_url',
      'logo_kemenhub_url',
      'login_bg_url',
      'photo_credit',
    ];
    const stmt = db.prepare(
      `INSERT INTO pengaturan (kunci, nilai, diperbarui_pada) VALUES (?, ?, datetime('now'))
       ON CONFLICT(kunci) DO UPDATE SET nilai = excluded.nilai, diperbarui_pada = datetime('now')`
    );
    const trx = db.transaction(() => {
      for (const key of allowedKeys) {
        if (req.body?.[key] !== undefined) {
          stmt.run(key, String(req.body[key]));
        }
      }
    });
    trx();

    writeAuditLog({
      user: req.user,
      aksi: 'SETTINGS',
      modul: 'Pengaturan',
      entitas_kode: 'identitas',
      deskripsi: 'Memperbarui konfigurasi identitas aplikasi & instansi.',
      ip_address: req.ip,
    });

    res.json({ ok: true });
  }
);

app.get(
  '/api/backup/export',
  requireAuth,
  requireRole(['super_admin']),
  (req: AuthenticatedRequest, res) => {
    const dump = {
      exported_at: new Date().toISOString(),
      version: 'SILOKA-1.0',
      pengaturan: db.prepare(`SELECT * FROM pengaturan`).all(),
      kategori_inventaris: db.prepare(`SELECT * FROM kategori_inventaris`).all(),
      inventaris: db.prepare(`SELECT * FROM inventaris`).all(),
      riwayat_kondisi: db.prepare(`SELECT * FROM riwayat_kondisi`).all(),
      pemeliharaan: db.prepare(`SELECT * FROM pemeliharaan`).all(),
    };

    writeAuditLog({
      user: req.user,
      aksi: 'BACKUP',
      modul: 'Database',
      entitas_kode: 'backup.json',
      deskripsi: 'Mengunduh salinan cadangan (backup) database SILOKA.',
      ip_address: req.ip,
    });

    res.json(dump);
  }
);

app.post(
  '/api/backup/restore',
  requireAuth,
  requireRole(['super_admin']),
  (req: AuthenticatedRequest, res) => {
    const payload = req.body;
    if (!payload || !Array.isArray(payload.inventaris) || !Array.isArray(payload.kategori_inventaris)) {
      res.status(400).json({ error: 'Berkas backup JSON tidak valid.' });
      return;
    }

    const trx = db.transaction(() => {
      db.prepare(`DELETE FROM pemeliharaan`).run();
      db.prepare(`DELETE FROM riwayat_kondisi`).run();
      db.prepare(`DELETE FROM inventaris`).run();

      const insertInv = db.prepare(`
        INSERT INTO inventaris (
          id, kode_aset, nama_aset, kategori_id, subkategori, nama_jalan, nama_persimpangan,
          kecamatan, kelurahan, latitude, longitude, line_coordinates, jumlah_unit, satuan,
          tahun_pemasangan, kondisi_fisik, status_operasional, status_kewenangan, foto_url,
          tanggal_survei, tanggal_pemeliharaan_terakhir, nama_petugas, keterangan, is_archived, is_sample
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      for (const r of payload.inventaris) {
        insertInv.run(
          r.id,
          r.kode_aset,
          r.nama_aset,
          r.kategori_id,
          r.subkategori || '',
          r.nama_jalan,
          r.nama_persimpangan || '',
          r.kecamatan,
          r.kelurahan || '',
          r.latitude ?? null,
          r.longitude ?? null,
          r.line_coordinates ?? null,
          r.jumlah_unit || 1,
          r.satuan || 'Unit',
          r.tahun_pemasangan ?? null,
          r.kondisi_fisik || 'Belum Terverifikasi',
          r.status_operasional || 'Berfungsi',
          r.status_kewenangan || 'Kota Pematangsiantar',
          r.foto_url || '',
          r.tanggal_survei || '',
          r.tanggal_pemeliharaan_terakhir || '',
          r.nama_petugas || '',
          r.keterangan || '',
          r.is_archived || 0,
          r.is_sample || 0
        );
      }

      if (Array.isArray(payload.pemeliharaan)) {
        const insertM = db.prepare(`
          INSERT INTO pemeliharaan (
            id, inventaris_id, kode_aset, nama_aset, lokasi, kecamatan, jenis_kerusakan,
            tanggal_pelaporan, tingkat_prioritas, status_penanganan, nama_petugas,
            foto_sebelum, foto_sesudah, tanggal_penyelesaian, keterangan
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);
        for (const m of payload.pemeliharaan) {
          insertM.run(
            m.id,
            m.inventaris_id ?? null,
            m.kode_aset,
            m.nama_aset,
            m.lokasi,
            m.kecamatan || '',
            m.jenis_kerusakan,
            m.tanggal_pelaporan,
            m.tingkat_prioritas || 'Sedang',
            m.status_penanganan || 'Belum Ditangani',
            m.nama_petugas || '',
            m.foto_sebelum || '',
            m.foto_sesudah || '',
            m.tanggal_penyelesaian || '',
            m.keterangan || ''
          );
        }
      }
    });

    trx();

    writeAuditLog({
      user: req.user,
      aksi: 'RESTORE',
      modul: 'Database',
      entitas_kode: `${payload.inventaris.length} aset`,
      deskripsi: 'Memulihkan database inventaris & pemeliharaan dari berkas backup.',
      ip_address: req.ip,
    });

    res.json({ ok: true, restored: payload.inventaris.length });
  }
);

app.get('/api/schema/sql', requireAuth, (_req, res) => {
  const sqlPath = path.resolve(process.cwd(), 'database', 'siloka_mysql.sql');
  if (!fs.existsSync(sqlPath)) {
    res.status(404).json({ error: 'Berkas SQL tidak ditemukan.' });
    return;
  }
  res.type('text/plain; charset=utf-8').send(fs.readFileSync(sqlPath, 'utf8'));
});

async function startServer() {
  const PORT = 3000;

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SILOKA server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
