import React, { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import {
  Camera,
  CheckCircle2,
  Download,
  FileCode2,
  FolderCog,
  Loader2,
  Plus,
  QrCode,
  Search,
  Settings,
  Shield,
  Upload,
  UserPlus,
  X,
} from 'lucide-react';
import type {
  AuditLogItem,
  KategoriInventaris,
  SiteSettings,
  UserAccount,
  UserRole,
} from '../types';
import { formatWibDateTime, ROLE_LABELS } from '../utils/silokaLogic';
import { apiFetch } from '../utils/api';

/* =========================================================
   RIWAYAT AKTIVITAS (AUDIT LOG)
========================================================= */
export const RiwayatAktivitasView: React.FC = () => {
  const [logs, setLogs] = useState<AuditLogItem[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<AuditLogItem[]>('/api/audit-log')
      .then(setLogs)
      .finally(() => setLoading(false));
  }, []);

  const filtered = logs.filter((l) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return `${l.username} ${l.nama_lengkap} ${l.aksi} ${l.modul} ${l.entitas_kode} ${l.deskripsi}`
      .toLowerCase()
      .includes(q);
  });

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-extrabold text-[#0B2948]">
            Riwayat Aktivitas & Audit Log
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Catatan autentikasi, perubahan inventaris, pemeliharaan, import/ekspor, dan pengaturan.
          </p>
        </div>
        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari pengguna, aksi, atau kode..."
            className="w-full h-9 pl-9 pr-3 rounded-xl border border-slate-200 text-xs"
          />
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-xs text-slate-500">Memuat audit log...</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#FAFBFD] border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4">Waktu (WIB)</th>
                  <th className="py-3 px-4">Pengguna</th>
                  <th className="py-3 px-4">Aksi</th>
                  <th className="py-3 px-4">Modul</th>
                  <th className="py-3 px-4">Deskripsi Aktivitas</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((log) => (
                  <tr key={log.id} className="hover:bg-[#F8FBFF]">
                    <td className="py-3 px-4 whitespace-nowrap tabular-nums text-slate-500">
                      {formatWibDateTime(log.created_at)}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-bold text-[#0B2948]">{log.nama_lengkap}</div>
                      <div className="text-[11px] text-slate-500">
                        @{log.username} · {log.role}
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono font-bold text-[#087BC1]">
                      {log.aksi}
                    </td>
                    <td className="py-3 px-4 text-slate-600">{log.modul}</td>
                    <td className="py-3 px-4 text-[#173B56]">{log.deskripsi}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

/* =========================================================
   MANAJEMEN PENGGUNA (SUPER ADMIN ONLY)
========================================================= */
export const ManajemenPenggunaView: React.FC = () => {
  const [users, setUsers] = useState<UserAccount[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<UserAccount | null>(null);
  const [username, setUsername] = useState('');
  const [nama, setNama] = useState('');
  const [nip, setNip] = useState('');
  const [jabatan, setJabatan] = useState('');
  const [role, setRole] = useState<UserRole>('admin_operator');
  const [password, setPassword] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const loadUsers = () => {
    apiFetch<UserAccount[]>('/api/pengguna').then(setUsers);
  };

  useEffect(() => {
    loadUsers();
  }, []);

  const openAdd = () => {
    setEditing(null);
    setUsername('');
    setNama('');
    setNip('');
    setJabatan('Operator Lapangan Dishub');
    setRole('admin_operator');
    setPassword('');
    setIsActive(true);
    setError(null);
    setModalOpen(true);
  };

  const openEdit = (u: UserAccount) => {
    setEditing(u);
    setUsername(u.username);
    setNama(u.nama_lengkap);
    setNip(u.nip || '');
    setJabatan(u.jabatan || '');
    setRole(u.role);
    setPassword('');
    setIsActive(Boolean(u.is_active));
    setError(null);
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      if (editing) {
        await apiFetch(`/api/pengguna/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify({
            nama_lengkap: nama,
            nip,
            jabatan,
            role,
            is_active: isActive ? 1 : 0,
            password: password || undefined,
          }),
        });
      } else {
        await apiFetch('/api/pengguna', {
          method: 'POST',
          body: JSON.stringify({
            username,
            nama_lengkap: nama,
            nip,
            jabatan,
            role,
            password,
          }),
        });
      }
      setModalOpen(false);
      loadUsers();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan pengguna.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-extrabold text-[#0B2948]">
            Manajemen Pengguna & Hak Akses
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Kelola akun Super Admin, Admin / Operator, dan Viewer / Pimpinan. Pembuatan akun hanya
            dapat dilakukan oleh Super Admin.
          </p>
        </div>

        <button
          type="button"
          onClick={openAdd}
          className="px-4 py-2 rounded-xl bg-[#0B2948] text-white text-xs font-semibold hover:bg-[#087BC1] flex items-center gap-2 cursor-pointer shrink-0"
        >
          <UserPlus className="w-4 h-4" />
          <span>Tambah Akun Pengguna</span>
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#FAFBFD] border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="py-3 px-4">Username</th>
                <th className="py-3 px-4">Nama & NIP</th>
                <th className="py-3 px-4">Jabatan</th>
                <th className="py-3 px-4">Tingkat Akses</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Login Terakhir</th>
                <th className="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((u) => (
                <tr key={u.id} className="hover:bg-[#F8FBFF]">
                  <td className="py-3 px-4 font-mono font-bold text-[#087BC1]">{u.username}</td>
                  <td className="py-3 px-4">
                    <div className="font-bold text-[#0B2948]">{u.nama_lengkap}</div>
                    {u.nip && <div className="text-[11px] text-slate-500">NIP. {u.nip}</div>}
                  </td>
                  <td className="py-3 px-4 text-slate-600">{u.jabatan || '-'}</td>
                  <td className="py-3 px-4 font-semibold text-[#0B2948]">
                    {ROLE_LABELS[u.role]}
                  </td>
                  <td className="py-3 px-4">
                    <span
                      className={`font-bold ${
                        u.is_active ? 'text-emerald-700' : 'text-red-600'
                      }`}
                    >
                      {u.is_active ? 'Aktif' : 'Nonaktif'}
                    </span>
                  </td>
                  <td className="py-3 px-4 tabular-nums text-slate-500">
                    {u.last_login ? formatWibDateTime(u.last_login) : '-'}
                  </td>
                  <td className="py-3 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => openEdit(u)}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 font-semibold text-[#173B56] hover:bg-[#EFF7FF] cursor-pointer"
                    >
                      Edit
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-[#0B2948]/55 flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-2xl max-w-lg w-full shadow-2xl border border-slate-200 overflow-hidden">
            <div className="px-6 py-4 bg-[#0B2948] text-white flex items-center justify-between">
              <h2 className="text-base font-bold flex items-center gap-2">
                <Shield className="w-4 h-4" />
                <span>{editing ? `Edit Pengguna: ${editing.username}` : 'Buat Akun Baru'}</span>
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              {error && (
                <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
                  {error}
                </div>
              )}

              {!editing && (
                <div>
                  <label className="block text-xs font-bold text-[#173B56] mb-1">
                    Username *
                  </label>
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Contoh: operator.lapangan"
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs"
                    required
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-[#173B56] mb-1">
                  Nama Lengkap *
                </label>
                <input
                  type="text"
                  value={nama}
                  onChange={(e) => setNama(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#173B56] mb-1">NIP</label>
                  <input
                    type="text"
                    value={nip}
                    onChange={(e) => setNip(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#173B56] mb-1">Jabatan</label>
                  <input
                    type="text"
                    value={jabatan}
                    onChange={(e) => setJabatan(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#173B56] mb-1">
                    Hak Akses (Role)
                  </label>
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value as UserRole)}
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs bg-white"
                  >
                    <option value="super_admin">Super Admin</option>
                    <option value="admin_operator">Admin / Operator</option>
                    <option value="viewer">Viewer / Pimpinan</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#173B56] mb-1">
                    {editing ? 'Kata Sandi Baru (Opsional)' : 'Kata Sandi * (Min. 8)'}
                  </label>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required={!editing}
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
              </div>

              {editing && (
                <label className="flex items-center gap-2 text-xs font-semibold text-[#173B56]">
                  <input
                    type="checkbox"
                    checked={isActive}
                    onChange={(e) => setIsActive(e.target.checked)}
                  />
                  <span>Akun Aktif (Dapat masuk ke sistem)</span>
                </label>
              )}

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl bg-[#0B2948] text-white text-xs font-semibold hover:bg-[#087BC1] flex items-center gap-2 cursor-pointer"
                >
                  {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Simpan Pengguna</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

/* =========================================================
   PENGATURAN, KATEGORI, BACKUP & PANDUAN SISTEM
========================================================= */
interface PengaturanViewProps {
  settings: SiteSettings;
  categories: KategoriInventaris[];
  userRole: UserRole;
  onUpdated: () => void;
}

export const PengaturanView: React.FC<PengaturanViewProps> = ({
  settings,
  categories,
  userRole,
  onUpdated,
}) => {
  const [form, setForm] = useState<SiteSettings>(settings);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [newCatName, setNewCatName] = useState('');
  const [newCatCode, setNewCatCode] = useState('');
  const [newCatSub, setNewCatSub] = useState('');
  const [newCatLine, setNewCatLine] = useState(false);
  const [sqlPreview, setSqlPreview] = useState<string | null>(null);

  const isAdmin = userRole === 'super_admin';

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    try {
      await apiFetch('/api/pengaturan', {
        method: 'PUT',
        body: JSON.stringify(form),
      });
      setMsg('Pengaturan identitas instansi berhasil disimpan.');
      onUpdated();
    } finally {
      setSaving(false);
    }
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim() || !newCatCode.trim()) return;
    await apiFetch('/api/kategori', {
      method: 'POST',
      body: JSON.stringify({
        nama: newCatName.trim(),
        kode_singkat: newCatCode.trim().toUpperCase(),
        supports_line: newCatLine ? 1 : 0,
        subkategori_list: newCatSub
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      }),
    });
    setNewCatName('');
    setNewCatCode('');
    setNewCatSub('');
    setNewCatLine(false);
    onUpdated();
  };

  const handleDownloadBackup = async () => {
    const dump = await apiFetch<Record<string, unknown>>('/api/backup/export');
    const blob = new Blob([JSON.stringify(dump, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `SILOKA_Backup_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleRestoreBackup = async (file: File) => {
    const text = await file.text();
    const json = JSON.parse(text);
    await apiFetch('/api/backup/restore', {
      method: 'POST',
      body: JSON.stringify(json),
    });
    setMsg('Pemulihan database dari berkas backup berhasil.');
    onUpdated();
  };

  const handleDownloadSql = async () => {
    const sql = await apiFetch<string>('/api/schema/sql');
    setSqlPreview(sql);
    const blob = new Blob([sql], { type: 'text/sql' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'siloka_mysql.sql';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-2xl p-5">
        <h1 className="text-xl font-extrabold text-[#0B2948] flex items-center gap-2">
          <Settings className="w-5 h-5 text-[#087BC1]" />
          <span>Pengaturan Sistem, Kategori & Panduan Teknis</span>
        </h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Konfigurasi identitas instansi, manajemen kategori inventaris, backup/restore database,
          dan panduan instalasi.
        </p>
      </div>

      {msg && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{msg}</span>
        </div>
      )}

      {/* Identitas Website (Super Admin) */}
      <form
        onSubmit={handleSaveSettings}
        className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4"
      >
        <h2 className="text-base font-bold text-[#0B2948]">
          Identitas Instansi & Logo Aplikasi
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div>
            <label className="block font-bold text-[#173B56] mb-1">Nama Aplikasi</label>
            <input
              type="text"
              disabled={!isAdmin}
              value={form.app_name}
              onChange={(e) => setForm({ ...form, app_name: e.target.value })}
              className="w-full h-10 px-3 rounded-xl border border-slate-200"
            />
          </div>
          <div>
            <label className="block font-bold text-[#173B56] mb-1">Nama Instansi</label>
            <input
              type="text"
              disabled={!isAdmin}
              value={form.instansi}
              onChange={(e) => setForm({ ...form, instansi: e.target.value })}
              className="w-full h-10 px-3 rounded-xl border border-slate-200"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-bold text-[#173B56] mb-1">
              Alamat Kantor (Untuk Kop Surat PDF)
            </label>
            <input
              type="text"
              disabled={!isAdmin}
              value={form.alamat_kantor}
              onChange={(e) => setForm({ ...form, alamat_kantor: e.target.value })}
              className="w-full h-10 px-3 rounded-xl border border-slate-200"
            />
          </div>
          <div>
            <label className="block font-bold text-[#173B56] mb-1">
              Nama Kepala Dinas (Tanda Tangan Laporan)
            </label>
            <input
              type="text"
              disabled={!isAdmin}
              value={form.kepala_dinas_nama}
              onChange={(e) => setForm({ ...form, kepala_dinas_nama: e.target.value })}
              className="w-full h-10 px-3 rounded-xl border border-slate-200"
            />
          </div>
          <div>
            <label className="block font-bold text-[#173B56] mb-1">NIP Kepala Dinas</label>
            <input
              type="text"
              disabled={!isAdmin}
              value={form.kepala_dinas_nip}
              onChange={(e) => setForm({ ...form, kepala_dinas_nip: e.target.value })}
              className="w-full h-10 px-3 rounded-xl border border-slate-200"
            />
          </div>
          <div>
            <label className="block font-bold text-[#173B56] mb-1">
              URL Logo Pemko Pematangsiantar
            </label>
            <input
              type="text"
              disabled={!isAdmin}
              value={form.logo_pemko_url}
              onChange={(e) => setForm({ ...form, logo_pemko_url: e.target.value })}
              className="w-full h-10 px-3 rounded-xl border border-slate-200 font-mono"
            />
          </div>
          <div>
            <label className="block font-bold text-[#173B56] mb-1">
              URL Logo Kementerian Perhubungan
            </label>
            <input
              type="text"
              disabled={!isAdmin}
              value={form.logo_kemenhub_url}
              onChange={(e) => setForm({ ...form, logo_kemenhub_url: e.target.value })}
              className="w-full h-10 px-3 rounded-xl border border-slate-200 font-mono"
            />
          </div>
          <div>
            <label className="block font-bold text-[#173B56] mb-1">
              URL Foto Background Login
            </label>
            <input
              type="text"
              disabled={!isAdmin}
              value={form.login_bg_url}
              onChange={(e) => setForm({ ...form, login_bg_url: e.target.value })}
              className="w-full h-10 px-3 rounded-xl border border-slate-200 font-mono"
            />
          </div>
          <div>
            <label className="block font-bold text-[#173B56] mb-1">Kredit Foto Login</label>
            <input
              type="text"
              disabled={!isAdmin}
              value={form.photo_credit}
              onChange={(e) => setForm({ ...form, photo_credit: e.target.value })}
              className="w-full h-10 px-3 rounded-xl border border-slate-200"
            />
          </div>
        </div>

        {isAdmin && (
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-xl bg-[#0B2948] text-white text-xs font-semibold hover:bg-[#087BC1] cursor-pointer"
            >
              {saving ? 'Menyimpan...' : 'Simpan Pengaturan Identitas'}
            </button>
          </div>
        )}
      </form>

      {/* Manajemen Kategori & Subkategori */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-[#0B2948] flex items-center gap-2">
              <FolderCog className="w-4 h-4 text-[#087BC1]" />
              <span>Kategori & Subkategori Perlengkapan Jalan</span>
            </h2>
            <p className="text-xs text-slate-500">
              12 kategori utama dan subkategori Rambu Lalu Lintas dapat disesuaikan oleh Super
              Admin.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          {categories.map((c) => (
            <div
              key={c.id}
              className="p-3.5 rounded-xl border border-slate-200 bg-[#FAFBFD] flex items-start justify-between gap-3"
            >
              <div>
                <div className="font-bold text-[#0B2948]">
                  {c.nama}{' '}
                  <span className="font-mono text-[#087BC1] text-[11px]">({c.kode_singkat})</span>
                </div>
                {c.subkategori_list.length > 0 && (
                  <div className="text-[11px] text-slate-500 mt-1">
                    Subkategori: {c.subkategori_list.join(', ')}
                  </div>
                )}
              </div>
              {c.supports_line === 1 && (
                <span className="text-[10px] font-bold text-[#087BC1] shrink-0">
                  Geometri Garis
                </span>
              )}
            </div>
          ))}
        </div>

        {isAdmin && (
          <form
            onSubmit={handleAddCategory}
            className="pt-4 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs items-end"
          >
            <div>
              <label className="block font-bold text-[#173B56] mb-1">Kategori Baru</label>
              <input
                type="text"
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
                placeholder="Nama kategori..."
                className="w-full h-9 px-3 rounded-lg border border-slate-200"
              />
            </div>
            <div>
              <label className="block font-bold text-[#173B56] mb-1">Kode Singkat</label>
              <input
                type="text"
                value={newCatCode}
                onChange={(e) => setNewCatCode(e.target.value)}
                placeholder="Contoh: CCTV"
                className="w-full h-9 px-3 rounded-lg border border-slate-200 font-mono uppercase"
              />
            </div>
            <div>
              <label className="block font-bold text-[#173B56] mb-1">
                Subkategori (pisah koma)
              </label>
              <input
                type="text"
                value={newCatSub}
                onChange={(e) => setNewCatSub(e.target.value)}
                placeholder="Sub 1, Sub 2"
                className="w-full h-9 px-3 rounded-lg border border-slate-200"
              />
            </div>
            <div className="flex items-center gap-2">
              <label className="flex items-center gap-1.5 text-[11px] text-slate-600">
                <input
                  type="checkbox"
                  checked={newCatLine}
                  onChange={(e) => setNewCatLine(e.target.checked)}
                />
                <span>Garis</span>
              </label>
              <button
                type="submit"
                className="flex-1 h-9 rounded-lg bg-[#087BC1] text-white font-semibold flex items-center justify-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tambah</span>
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Backup, SQL Schema & Documentation Guide */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <h2 className="text-base font-bold text-[#0B2948]">
            Backup Database & Skema SQL
          </h2>
          <p className="text-xs text-slate-600 leading-relaxed">
            Cadangkan seluruh data inventaris, riwayat kondisi, dan pemeliharaan dalam format JSON,
            atau unduh skema relasional SQL (<code className="font-mono">siloka_mysql.sql</code>)
            untuk deployment MySQL / MariaDB.
          </p>
          <div className="flex flex-wrap gap-2.5">
            {isAdmin && (
              <>
                <button
                  type="button"
                  onClick={handleDownloadBackup}
                  className="px-4 py-2 rounded-xl bg-[#0B2948] text-white text-xs font-semibold flex items-center gap-2 hover:bg-[#087BC1] cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>Unduh Backup Database</span>
                </button>
                <label className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-[#173B56] hover:bg-slate-50 flex items-center gap-2 cursor-pointer">
                  <Upload className="w-4 h-4 text-[#087BC1]" />
                  <span>Pulihkan Backup (.json)</span>
                  <input
                    type="file"
                    accept="application/json"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleRestoreBackup(f);
                    }}
                  />
                </label>
              </>
            )}
            <button
              type="button"
              onClick={handleDownloadSql}
              className="px-4 py-2 rounded-xl border border-[#087BC1]/40 bg-[#EFF7FF] text-[#087BC1] text-xs font-semibold flex items-center gap-2 hover:bg-[#DCEBFB] cursor-pointer"
            >
              <FileCode2 className="w-4 h-4" />
              <span>Unduh Skema SQL</span>
            </button>
          </div>
          {sqlPreview && (
            <pre className="mt-3 p-3 rounded-xl bg-slate-900 text-slate-100 text-[10.5px] font-mono max-h-44 overflow-auto">
              {sqlPreview}
            </pre>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3 text-xs text-slate-600 leading-relaxed">
          <h2 className="text-base font-bold text-[#0B2948]">
            Panduan Penggantian Logo, Background & Setup Awal
          </h2>
          <ol className="list-decimal pl-4 space-y-1.5">
            <li>
              <strong>Penggantian Logo Resmi:</strong> Tempatkan berkas logo resmi Pemko
              Pematangsiantar dan Kemenhub RI di folder{' '}
              <code className="font-mono text-[#087BC1]">public/assets/branding/</code> lalu
              perbarui kolom URL Logo di atas (mis.{' '}
              <code className="font-mono">/assets/branding/logo-pemko-resmi.png</code>).
            </li>
            <li>
              <strong>Penggantian Foto Background Login:</strong> Letakkan foto landscape Tugu
              Becak / Jl. Merdeka Pematangsiantar ke{' '}
              <code className="font-mono text-[#087BC1]">public/assets/branding/</code> dan ubah
              URL Foto Background Login beserta Kredit Foto di atas.
            </li>
            <li>
              <strong>Akun Administrator Pertama:</strong> Saat database masih kosong, halaman login
              menampilkan tautan <em>Setup Administrator</em> yang otomatis terkunci setelah akun
              Super Admin pertama dibuat, atau konfigurasi variabel{' '}
              <code className="font-mono">SILOKA_ADMIN_PASSWORD</code> di lingkungan server.
            </li>
          </ol>
        </div>
      </div>
    </div>
  );
};

/* =========================================================
   QR CODE SCANNER MODAL
========================================================= */
interface QrScannerModalProps {
  onClose: () => void;
  onAssetFound: (kodeAset: string) => void;
}

export const QrScannerModal: React.FC<QrScannerModalProps> = ({
  onClose,
  onAssetFound,
}) => {
  const [manualCode, setManualCode] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);

  const stopCamera = () => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => stopCamera();
  }, []);

  const extractKode = (raw: string): string => {
    return raw.replace(/^SILOKA-ASET:/i, '').trim().toUpperCase();
  };

  const startCameraScan = async () => {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      setCameraActive(true);

      const scanFrame = () => {
        const video = videoRef.current;
        if (!video || video.readyState !== video.HAVE_ENOUGH_DATA) {
          rafRef.current = requestAnimationFrame(scanFrame);
          return;
        }
        const canvas = document.createElement('canvas');
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const code = jsQR(img.data, img.width, img.height);
          if (code?.data) {
            stopCamera();
            onAssetFound(extractKode(code.data));
            return;
          }
        }
        rafRef.current = requestAnimationFrame(scanFrame);
      };

      window.setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          rafRef.current = requestAnimationFrame(scanFrame);
        }
      }, 100);
    } catch {
      setError('Kamera tidak tersedia atau izin kamera belum diberikan.');
    }
  };

  const handleQrImageUpload = async (file: File) => {
    setError(null);
    const img = new Image();
    img.src = URL.createObjectURL(file);
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, 0, 0);
        const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const res = jsQR(data.data, data.width, data.height);
        if (res?.data) {
          onAssetFound(extractKode(res.data));
        } else {
          setError('QR Code tidak terbaca pada gambar tersebut.');
        }
      }
      URL.revokeObjectURL(img.src);
    };
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Pemindai QR Code Aset SILOKA"
      className="fixed inset-0 z-50 bg-[#0B2948]/55 flex items-center justify-center p-4"
    >
      <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-4 bg-[#0B2948] text-white flex items-center justify-between">
          <h2 className="text-sm font-bold flex items-center gap-2">
            <QrCode className="w-4 h-4 text-[#F5B942]" />
            <span>Scan QR Code Aset SILOKA</span>
          </h2>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs">
          {error && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-red-700">
              {error}
            </div>
          )}

          {cameraActive ? (
            <div className="space-y-3">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                className="w-full rounded-xl bg-slate-900 aspect-square object-cover"
              />
              <button
                type="button"
                onClick={stopCamera}
                className="w-full py-2 rounded-xl border border-slate-200 font-semibold text-slate-700 cursor-pointer"
              >
                Hentikan Kamera
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={startCameraScan}
                className="py-3 px-3 rounded-xl bg-[#087BC1] text-white font-semibold flex flex-col items-center gap-1.5 cursor-pointer hover:bg-[#0B2948]"
              >
                <Camera className="w-5 h-5" />
                <span>Buka Kamera</span>
              </button>
              <label className="py-3 px-3 rounded-xl border border-slate-200 bg-[#FAFBFD] text-[#173B56] font-semibold flex flex-col items-center gap-1.5 cursor-pointer hover:bg-[#EFF7FF]">
                <Upload className="w-5 h-5 text-[#087BC1]" />
                <span>Unggah Gambar QR</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleQrImageUpload(f);
                  }}
                />
              </label>
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (manualCode.trim()) onAssetFound(extractKode(manualCode));
            }}
            className="pt-3 border-t border-slate-100 space-y-2"
          >
            <label className="block font-bold text-[#173B56]">
              Atau Masukkan Kode Aset Secara Manual
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                placeholder="Contoh: CONTOH-APILL-001"
                className="flex-1 h-10 px-3 rounded-xl border border-slate-200 font-mono uppercase"
              />
              <button
                type="submit"
                className="px-4 h-10 rounded-xl bg-[#0B2948] text-white font-semibold cursor-pointer"
              >
                Cari
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
