import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  Loader2,
  Upload,
} from 'lucide-react';
import type {
  InventarisItem,
  KategoriInventaris,
  PemeliharaanItem,
  SiteSettings,
  UserRole,
} from '../types';
import {
  canEditInventory,
  KECAMATAN_LIST,
  KONDISI_OPTIONS,
  validateImportRows,
  type ImportRowValidation,
} from '../utils/silokaLogic';
import {
  downloadExcelTemplate,
  exportInventoryToExcel,
  exportMaintenanceToExcel,
  exportOfficialPdfReport,
} from '../utils/exporters';
import { apiFetch } from '../utils/api';

const DB_FIELDS = [
  { key: 'kode_aset', label: 'Kode Aset *' },
  { key: 'nama_aset', label: 'Nama Aset *' },
  { key: 'kategori_nama', label: 'Kategori *' },
  { key: 'subkategori', label: 'Subkategori' },
  { key: 'nama_jalan', label: 'Nama Jalan *' },
  { key: 'nama_persimpangan', label: 'Persimpangan' },
  { key: 'kecamatan', label: 'Kecamatan *' },
  { key: 'kelurahan', label: 'Kelurahan' },
  { key: 'latitude', label: 'Latitude' },
  { key: 'longitude', label: 'Longitude' },
  { key: 'jumlah_unit', label: 'Jumlah Unit' },
  { key: 'satuan', label: 'Satuan' },
  { key: 'tahun_pemasangan', label: 'Tahun Pemasangan' },
  { key: 'kondisi_fisik', label: 'Kondisi Fisik' },
  { key: 'status_operasional', label: 'Status Operasional' },
  { key: 'status_kewenangan', label: 'Kewenangan' },
  { key: 'tanggal_survei', label: 'Tanggal Survei' },
  { key: 'nama_petugas', label: 'Nama Petugas' },
  { key: 'keterangan', label: 'Keterangan' },
];

interface ImportExportViewProps {
  items: InventarisItem[];
  categories: KategoriInventaris[];
  settings: SiteSettings;
  userRole: UserRole;
  onImportCompleted: () => void;
}

export const ImportExportView: React.FC<ImportExportViewProps> = ({
  items,
  categories,
  settings,
  userRole,
  onImportCompleted,
}) => {
  const [rawRows, setRawRows] = useState<Record<string, unknown>[]>([]);
  const [columns, setColumns] = useState<string[]>([]);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [duplicateMode, setDuplicateMode] = useState<'skip' | 'update' | 'error'>('skip');
  const [fileName, setFileName] = useState<string>('');
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);

  // Export filters
  const [expKategori, setExpKategori] = useState('');
  const [expKecamatan, setExpKecamatan] = useState('');
  const [expKondisi, setExpKondisi] = useState('');

  const existingCodes = useMemo(
    () => new Set(items.map((i) => i.kode_aset.toUpperCase())),
    [items]
  );

  const handleFileChange = async (file: File) => {
    setImportError(null);
    setImportResult(null);
    setFileName(file.name);
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array' });
      const firstSheet = wb.SheetNames[0];
      const ws = wb.Sheets[firstSheet];
      const json = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: '' });
      if (json.length === 0) {
        setImportError('File Excel/CSV kosong atau tidak memiliki baris data.');
        return;
      }
      const cols = Object.keys(json[0]);
      setColumns(cols);
      setRawRows(json);

      // Auto-map matching column names
      const autoMap: Record<string, string> = {};
      for (const f of DB_FIELDS) {
        const match = cols.find(
          (c) =>
            c.toLowerCase().replace(/[^a-z0-9]/g, '') ===
            f.key.toLowerCase().replace(/[^a-z0-9]/g, '')
        );
        if (match) autoMap[f.key] = match;
      }
      setMapping(autoMap);
    } catch {
      setImportError('Gagal membaca file. Pastikan formatnya XLSX, XLS, atau CSV yang valid.');
    }
  };

  const validation = useMemo(() => {
    if (rawRows.length === 0) return { validRows: [], failedRows: [] };
    return validateImportRows(rawRows, mapping, existingCodes, duplicateMode);
  }, [rawRows, mapping, existingCodes, duplicateMode]);

  const handleConfirmImport = async () => {
    if (validation.validRows.length === 0) return;
    setImporting(true);
    setImportError(null);
    try {
      const res = await apiFetch<{ inserted: number; updated: number; skipped: number }>(
        '/api/inventaris/import',
        {
          method: 'POST',
          body: JSON.stringify({
            rows: validation.validRows.map((r: ImportRowValidation) => r.normalized),
            duplicateMode: duplicateMode === 'update' ? 'update' : 'skip',
          }),
        }
      );
      setImportResult(
        `Import berhasil disimpan ke database: ${res.inserted} data ditambah, ${res.updated} diperbarui, ${res.skipped} dilewati.`
      );
      setRawRows([]);
      setColumns([]);
      onImportCompleted();
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Gagal menyimpan data import.');
    } finally {
      setImporting(false);
    }
  };

  const filteredExport = useMemo(() => {
    return items.filter((i) => {
      if (i.is_archived) return false;
      if (expKategori && i.kategori_nama !== expKategori) return false;
      if (expKecamatan && i.kecamatan !== expKecamatan) return false;
      if (expKondisi && i.kondisi_fisik !== expKondisi) return false;
      return true;
    });
  }, [items, expKategori, expKecamatan, expKondisi]);

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-extrabold text-[#0B2948]">
            Import dan Ekspor Data Excel / CSV / PDF
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Unggah data awal Excel Dinas Perhubungan dengan validasi koordinat, pemetaan kolom,
            dan deteksi duplikat otomatis.
          </p>
        </div>

        <button
          type="button"
          onClick={downloadExcelTemplate}
          className="px-4 py-2 rounded-xl border border-[#087BC1]/40 bg-[#EFF7FF] text-[#087BC1] text-xs font-bold flex items-center gap-2 hover:bg-[#DCEBFB] cursor-pointer shrink-0"
        >
          <Download className="w-4 h-4" />
          <span>Download Template Excel (.xlsx)</span>
        </button>
      </div>

      {/* Upload & Import Section */}
      {canEditInventory(userRole) ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-bold text-[#0B2948]">
                1. Unggah File Excel / CSV Inventaris
              </h2>
              <p className="text-xs text-slate-500">
                Mendukung format .xlsx, .xls, dan .csv. Data akan dipratinjau sebelum disimpan.
              </p>
            </div>
            <label className="px-4 py-2.5 rounded-xl bg-[#0B2948] text-white text-xs font-semibold hover:bg-[#087BC1] flex items-center gap-2 cursor-pointer shrink-0">
              <Upload className="w-4 h-4" />
              <span>{fileName ? `Ganti File (${fileName})` : 'Pilih File Excel / CSV'}</span>
              <input
                type="file"
                accept=".xlsx,.xls,.csv"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleFileChange(f);
                }}
              />
            </label>
          </div>

          {importError && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs text-red-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{importError}</span>
            </div>
          )}

          {importResult && (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs text-emerald-800 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{importResult}</span>
            </div>
          )}

          {rawRows.length > 0 && (
            <div className="space-y-5 pt-4 border-t border-slate-100">
              {/* Column Mapping */}
              <div>
                <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                  <h3 className="text-sm font-bold text-[#0B2948]">
                    2. Pemetaan Kolom Excel ke Database SILOKA
                  </h3>
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-semibold text-slate-600">Jika Kode Aset Duplikat:</span>
                    <select
                      value={duplicateMode}
                      onChange={(e) =>
                        setDuplicateMode(e.target.value as 'skip' | 'update' | 'error')
                      }
                      className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white text-xs"
                    >
                      <option value="skip">Lewati Data Duplikat</option>
                      <option value="update">Perbarui Data yang Ada</option>
                      <option value="error">Tandai sebagai Gagal</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {DB_FIELDS.map((f) => (
                    <div key={f.key} className="text-xs">
                      <label className="block font-semibold text-[#173B56] mb-1">
                        {f.label}
                      </label>
                      <select
                        value={mapping[f.key] || ''}
                        onChange={(e) =>
                          setMapping((prev) => ({ ...prev, [f.key]: e.target.value }))
                        }
                        className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-xs"
                      >
                        <option value="">-- Tidak Dipetakan --</option>
                        {columns.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              </div>

              {/* Validation Summary & Preview */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="p-4 rounded-xl bg-[#FAFBFD] border border-slate-200">
                  <div className="text-xs text-slate-500">Total Baris File</div>
                  <div className="text-xl font-extrabold text-[#0B2948] tabular-nums mt-1">
                    {rawRows.length}
                  </div>
                </div>
                <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200">
                  <div className="text-xs text-emerald-700 font-semibold">Siap Diimpor</div>
                  <div className="text-xl font-extrabold text-emerald-800 tabular-nums mt-1">
                    {validation.validRows.length}
                  </div>
                </div>
                <div className="p-4 rounded-xl bg-red-50 border border-red-200">
                  <div className="text-xs text-red-700 font-semibold">Baris Gagal / Dilewati</div>
                  <div className="text-xl font-extrabold text-red-800 tabular-nums mt-1">
                    {validation.failedRows.length}
                  </div>
                </div>
              </div>

              {validation.failedRows.length > 0 && (
                <div className="rounded-xl border border-red-200 bg-red-50/50 p-4">
                  <h4 className="text-xs font-bold text-red-800 mb-2">
                    Daftar Baris Gagal / Dilewati:
                  </h4>
                  <ul className="space-y-1 text-xs text-red-700 max-h-36 overflow-y-auto">
                    {validation.failedRows.map((fr) => (
                      <li key={fr.rowIndex}>
                        Baris {fr.rowIndex} ({fr.kode_aset || 'tanpa kode'}):{' '}
                        {fr.errors.join('; ')}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {validation.validRows.length > 0 && (
                <div className="overflow-x-auto border border-slate-200 rounded-xl">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#FAFBFD] border-b border-slate-200 text-slate-600">
                      <tr>
                        <th className="py-2.5 px-3">Baris</th>
                        <th className="py-2.5 px-3">Kode Aset</th>
                        <th className="py-2.5 px-3">Nama Aset</th>
                        <th className="py-2.5 px-3">Kategori</th>
                        <th className="py-2.5 px-3">Kecamatan</th>
                        <th className="py-2.5 px-3">Koordinat</th>
                        <th className="py-2.5 px-3">Catatan</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {validation.validRows.slice(0, 10).map((vr) => (
                        <tr key={vr.rowIndex}>
                          <td className="py-2 px-3 tabular-nums">{vr.rowIndex}</td>
                          <td className="py-2 px-3 font-mono font-bold text-[#087BC1]">
                            {vr.kode_aset}
                          </td>
                          <td className="py-2 px-3">{vr.nama_aset}</td>
                          <td className="py-2 px-3">{String(vr.normalized.kategori_nama)}</td>
                          <td className="py-2 px-3">{String(vr.normalized.kecamatan)}</td>
                          <td className="py-2 px-3 font-mono tabular-nums">
                            {vr.normalized.latitude !== null
                              ? `${vr.normalized.latitude}, ${vr.normalized.longitude}`
                              : 'Kosong'}
                          </td>
                          <td className="py-2 px-3 text-amber-700">
                            {vr.warnings.join('; ') || 'Valid'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={importing || validation.validRows.length === 0}
                  onClick={handleConfirmImport}
                  className="px-5 py-2.5 rounded-xl bg-[#087BC1] text-white text-xs font-bold hover:bg-[#0B2948] flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {importing && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>
                    Konfirmasi & Simpan {validation.validRows.length} Data ke Database
                  </span>
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 text-xs text-slate-600">
          Fitur import Excel hanya tersedia untuk peran <strong>Super Admin</strong> atau{' '}
          <strong>Admin / Operator</strong>. Anda tetap dapat mengekspor data di bawah ini.
        </div>
      )}

      {/* Filtered Export Section */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
        <div>
          <h2 className="text-base font-bold text-[#0B2948]">
            Ekspor Data Terfilter ke Excel & PDF
          </h2>
          <p className="text-xs text-slate-500">
            Pilih filter untuk mengekspor daftar inventaris sesuai kebutuhan laporan.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <select
            value={expKategori}
            onChange={(e) => setExpKategori(e.target.value)}
            className="h-10 px-3 rounded-xl border border-slate-200 text-xs bg-white"
          >
            <option value="">Semua Kategori</option>
            {categories.map((c) => (
              <option key={c.id} value={c.nama}>
                {c.nama}
              </option>
            ))}
          </select>

          <select
            value={expKecamatan}
            onChange={(e) => setExpKecamatan(e.target.value)}
            className="h-10 px-3 rounded-xl border border-slate-200 text-xs bg-white"
          >
            <option value="">Semua Kecamatan</option>
            {KECAMATAN_LIST.map((k) => (
              <option key={k} value={k}>
                {k}
              </option>
            ))}
          </select>

          <select
            value={expKondisi}
            onChange={(e) => setExpKondisi(e.target.value)}
            className="h-10 px-3 rounded-xl border border-slate-200 text-xs bg-white"
          >
            <option value="">Semua Kondisi</option>
            {KONDISI_OPTIONS.map((k) => (
              <option key={k} value={k}>
                {k}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <div className="text-xs text-slate-600 tabular-nums">
            Jumlah data sesuai filter: <strong>{filteredExport.length}</strong> aset
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => exportInventoryToExcel(filteredExport, 'Ekspor_Inventaris_SILOKA')}
              className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-[#173B56] hover:bg-[#EFF7FF] flex items-center gap-2 cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
              <span>Unduh Excel (.xlsx)</span>
            </button>
            <button
              type="button"
              onClick={() =>
                exportOfficialPdfReport({
                  title: 'Daftar Inventaris Perlengkapan Jalan',
                  subtitle: `Kategori: ${expKategori || 'Semua'} · Kecamatan: ${expKecamatan || 'Semua'} · Kondisi: ${expKondisi || 'Semua'}`,
                  settings,
                  landscape: true,
                  headers: [
                    'No',
                    'Kode Aset',
                    'Nama Aset',
                    'Kategori',
                    'Nama Jalan',
                    'Kecamatan',
                    'Tahun',
                    'Kondisi',
                  ],
                  rows: filteredExport.map((item, idx) => [
                    idx + 1,
                    item.kode_aset,
                    item.nama_aset,
                    item.kategori_nama,
                    item.nama_jalan,
                    item.kecamatan,
                    item.tahun_pemasangan ?? '-',
                    item.kondisi_fisik,
                  ]),
                })
              }
              className="px-4 py-2 rounded-xl bg-[#0B2948] text-white text-xs font-bold hover:bg-[#087BC1] flex items-center gap-2 cursor-pointer"
            >
              <FileText className="w-4 h-4" />
              <span>Unduh PDF Resmi</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

interface LaporanViewProps {
  items: InventarisItem[];
  maintenance: PemeliharaanItem[];
  settings: SiteSettings;
}

type ReportKind =
  | 'jenis'
  | 'kecamatan'
  | 'kelurahan'
  | 'jalan'
  | 'kondisi'
  | 'tahun'
  | 'survei'
  | 'pemeliharaan';

export const LaporanView: React.FC<LaporanViewProps> = ({
  items,
  maintenance,
  settings,
}) => {
  const [reportKind, setReportKind] = useState<ReportKind>('jenis');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const activeItems = useMemo(() => {
    return items.filter((i) => {
      if (i.is_archived) return false;
      if (startDate && i.tanggal_survei && i.tanggal_survei < startDate) return false;
      if (endDate && i.tanggal_survei && i.tanggal_survei > endDate) return false;
      return true;
    });
  }, [items, startDate, endDate]);

  const reportData = useMemo(() => {
    const groupBy = (keyFn: (i: InventarisItem) => string, firstColLabel: string) => {
      const map = new Map<
        string,
        { total: number; baik: number; ringan: number; sedang: number; berat: number; belum: number }
      >();
      for (const item of activeItems) {
        const k = keyFn(item) || 'Tidak Diisi';
        const cur = map.get(k) || {
          total: 0,
          baik: 0,
          ringan: 0,
          sedang: 0,
          berat: 0,
          belum: 0,
        };
        cur.total += 1;
        if (item.kondisi_fisik === 'Baik') cur.baik += 1;
        else if (item.kondisi_fisik === 'Rusak Ringan') cur.ringan += 1;
        else if (item.kondisi_fisik === 'Rusak Sedang') cur.sedang += 1;
        else if (item.kondisi_fisik === 'Rusak Berat') cur.berat += 1;
        else cur.belum += 1;
        map.set(k, cur);
      }
      const headers = [
        'No',
        firstColLabel,
        'Total Aset',
        'Baik',
        'Rusak Ringan',
        'Rusak Sedang',
        'Rusak Berat',
        'Belum Verifikasi',
      ];
      const rows = Array.from(map.entries()).map(([label, v], idx) => [
        idx + 1,
        label,
        v.total,
        v.baik,
        v.ringan,
        v.sedang,
        v.berat,
        v.belum,
      ]);
      return { headers, rows };
    };

    switch (reportKind) {
      case 'jenis':
        return {
          title: 'Rekapitulasi Inventaris Berdasarkan Jenis Perlengkapan Jalan',
          ...groupBy((i) => i.kategori_nama, 'Jenis Inventaris'),
        };
      case 'kecamatan':
        return {
          title: 'Rekapitulasi Inventaris per Kecamatan',
          ...groupBy((i) => i.kecamatan, 'Kecamatan'),
        };
      case 'kelurahan':
        return {
          title: 'Rekapitulasi Inventaris per Kelurahan',
          ...groupBy((i) => `${i.kelurahan || '-'} (${i.kecamatan})`, 'Kelurahan'),
        };
      case 'jalan':
        return {
          title: 'Rekapitulasi Inventaris per Ruas Jalan',
          ...groupBy((i) => i.nama_jalan, 'Nama Jalan'),
        };
      case 'kondisi':
        return {
          title: 'Rekapitulasi Kondisi Fisik Perlengkapan Jalan',
          ...groupBy((i) => i.kondisi_fisik, 'Kondisi Aset'),
        };
      case 'tahun':
        return {
          title: 'Rekapitulasi Berdasarkan Tahun Pemasangan',
          ...groupBy(
            (i) => (i.tahun_pemasangan ? String(i.tahun_pemasangan) : 'Tidak Diketahui'),
            'Tahun Pemasangan'
          ),
        };
      case 'survei':
        return {
          title: 'Laporan Inventaris Berdasarkan Periode Survei',
          headers: [
            'No',
            'Tgl Survei',
            'Kode Aset',
            'Nama Aset',
            'Jalan',
            'Kecamatan',
            'Kondisi',
            'Petugas',
          ],
          rows: activeItems.map((i, idx) => [
            idx + 1,
            i.tanggal_survei || '-',
            i.kode_aset,
            i.nama_aset,
            i.nama_jalan,
            i.kecamatan,
            i.kondisi_fisik,
            i.nama_petugas || '-',
          ]),
        };
      case 'pemeliharaan':
        return {
          title: 'Laporan Riwayat Pemeliharaan Perlengkapan Jalan',
          headers: [
            'No',
            'Kode Aset',
            'Lokasi',
            'Jenis Kerusakan',
            'Tgl Lapor',
            'Prioritas',
            'Status',
            'Tgl Selesai',
          ],
          rows: maintenance.map((m, idx) => [
            idx + 1,
            m.kode_aset,
            m.lokasi,
            m.jenis_kerusakan,
            m.tanggal_pelaporan,
            m.tingkat_prioritas,
            m.status_penanganan,
            m.tanggal_penyelesaian || '-',
          ]),
        };
    }
  }, [reportKind, activeItems, maintenance]);

  const handleExportExcel = async () => {
    if (reportKind === 'pemeliharaan') {
      await exportMaintenanceToExcel(maintenance);
    } else {
      await exportInventoryToExcel(activeItems, `Laporan_${reportKind}_SILOKA`);
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-xl font-extrabold text-[#0B2948]">
            Laporan & Rekapitulasi Resmi
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Cetak laporan PDF dengan kop surat Dinas Perhubungan Kota Pematangsiantar dan ruang
            tanda tangan pejabat berwenang.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleExportExcel}
            className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-[#173B56] hover:bg-[#EFF7FF] flex items-center gap-2 cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
            <span>Unduh Excel</span>
          </button>

          <button
            type="button"
            onClick={() =>
              exportOfficialPdfReport({
                title: reportData.title,
                subtitle: `${settings.instansi} · ${settings.wilayah}`,
                settings,
                landscape: reportKind === 'survei' || reportKind === 'pemeliharaan',
                headers: reportData.headers,
                rows: reportData.rows,
              })
            }
            className="px-4 py-2 rounded-xl bg-[#0B2948] text-white text-xs font-bold hover:bg-[#087BC1] flex items-center gap-2 cursor-pointer"
          >
            <FileText className="w-4 h-4" />
            <span>Unduh Laporan PDF Resmi</span>
          </button>
        </div>
      </div>

      {/* Report Selector Tabs & Period Filter */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'jenis', label: 'Jenis Inventaris' },
            { id: 'kecamatan', label: 'Kecamatan' },
            { id: 'kelurahan', label: 'Kelurahan' },
            { id: 'jalan', label: 'Nama Jalan' },
            { id: 'kondisi', label: 'Kondisi Aset' },
            { id: 'tahun', label: 'Tahun Pemasangan' },
            { id: 'survei', label: 'Periode Survei' },
            { id: 'pemeliharaan', label: 'Riwayat Pemeliharaan' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setReportKind(tab.id as ReportKind)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition ${
                reportKind === tab.id
                  ? 'bg-[#087BC1] text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 text-xs">
          <span className="text-slate-500">Periode Survei:</span>
          <input
            type="date"
            aria-label="Tanggal mulai survei"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="h-8 px-2 rounded-lg border border-slate-200"
          />
          <span>–</span>
          <input
            type="date"
            aria-label="Tanggal akhir survei"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="h-8 px-2 rounded-lg border border-slate-200"
          />
        </div>
      </div>

      {/* Official Report Preview */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
        <div className="border-b-2 border-[#0B2948] pb-3 text-center">
          <div className="text-xs font-bold tracking-wider text-slate-500 uppercase">
            Pemerintah Kota Pematangsiantar
          </div>
          <div className="text-base font-extrabold text-[#0B2948] uppercase">
            {settings.instansi}
          </div>
          <div className="text-xs text-slate-500">{settings.alamat_kantor}</div>
        </div>

        <h2 className="text-center text-sm font-extrabold text-[#0B2948] uppercase">
          {reportData.title}
        </h2>

        <div className="overflow-x-auto border border-slate-200 rounded-xl">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#0B2948] text-white">
                {reportData.headers.map((h) => (
                  <th key={h} className="py-2.5 px-3 font-semibold whitespace-nowrap">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {reportData.rows.map((row, idx) => (
                <tr key={idx} className="hover:bg-[#F8FBFF]">
                  {row.map((cell, cIdx) => (
                    <td
                      key={cIdx}
                      className={`py-2.5 px-3 ${
                        typeof cell === 'number' ? 'tabular-nums font-semibold' : ''
                      }`}
                    >
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
