import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Loader2,
  MapPinOff,
  Plus,
  Upload,
  Wrench,
  X,
} from 'lucide-react';
import type {
  InventarisItem,
  KondisiFisik,
  PemeliharaanItem,
  StatusPenanganan,
  TingkatPrioritas,
  UserRole,
} from '../types';
import { canEditInventory, getConditionColor, KONDISI_OPTIONS } from '../utils/silokaLogic';
import { apiFetch } from '../utils/api';

interface ConditionViewProps {
  items: InventarisItem[];
  userRole: UserRole;
  onViewDetail: (item: InventarisItem) => void;
  onOpenEdit: (item: InventarisItem) => void;
  onReload: () => void;
}

export const KondisiAsetView: React.FC<ConditionViewProps> = ({
  items,
  userRole,
  onViewDetail,
  onOpenEdit,
  onReload,
}) => {
  const [tab, setTab] = useState<'semua' | 'tanpa_gps'>('semua');
  const [selectedKondisi, setSelectedKondisi] = useState<string>('');
  const [updatingId, setUpdatingId] = useState<number | null>(null);

  const activeItems = useMemo(() => items.filter((i) => !i.is_archived), [items]);
  const missingCoords = useMemo(
    () => activeItems.filter((i) => i.latitude === null || i.longitude === null),
    [activeItems]
  );

  const displayed = useMemo(() => {
    const base = tab === 'tanpa_gps' ? missingCoords : activeItems;
    if (!selectedKondisi) return base;
    return base.filter((i) => i.kondisi_fisik === selectedKondisi);
  }, [tab, missingCoords, activeItems, selectedKondisi]);

  const handleQuickConditionChange = async (
    item: InventarisItem,
    nextKondisi: KondisiFisik
  ) => {
    setUpdatingId(item.id);
    try {
      await apiFetch(`/api/inventaris/${item.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          kondisi_fisik: nextKondisi,
          catatan_kondisi: `Pembaruan kondisi cepat menjadi ${nextKondisi}`,
        }),
      });
      onReload();
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-extrabold text-[#0B2948]">
            Pemantauan Kondisi Aset
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Pantau kelayakan fisik perlengkapan jalan dan lengkapi aset yang belum memiliki titik
            GPS.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl shrink-0">
          <button
            type="button"
            onClick={() => setTab('semua')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition ${
              tab === 'semua'
                ? 'bg-white text-[#0B2948] shadow-xs'
                : 'text-slate-600 hover:text-[#0B2948]'
            }`}
          >
            Semua Aset ({activeItems.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('tanpa_gps')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition flex items-center gap-1.5 ${
              tab === 'tanpa_gps'
                ? 'bg-white text-amber-800 shadow-xs'
                : 'text-slate-600 hover:text-[#0B2948]'
            }`}
          >
            <MapPinOff className="w-3.5 h-3.5 text-amber-600" />
            <span>Tanpa Koordinat ({missingCoords.length})</span>
          </button>
        </div>
      </div>

      {/* Condition summary filter bar */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {KONDISI_OPTIONS.map((k) => {
          const count = activeItems.filter((i) => i.kondisi_fisik === k).length;
          const cond = getConditionColor(k);
          const selected = selectedKondisi === k;
          return (
            <button
              key={k}
              type="button"
              onClick={() => setSelectedKondisi(selected ? '' : k)}
              className={`text-left p-4 rounded-2xl border transition cursor-pointer ${
                selected
                  ? 'bg-[#EFF7FF] border-[#087BC1]'
                  : 'bg-white border-slate-200 hover:border-slate-300'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className={`text-xs font-bold ${cond.textClass}`}>{k}</span>
                <span
                  className="w-2.5 h-2.5 rounded-full"
                  style={{ backgroundColor: cond.hex }}
                />
              </div>
              <div className="mt-2 text-2xl font-extrabold text-[#0B2948] tabular-nums">
                {count}
              </div>
            </button>
          );
        })}
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#FAFBFD] border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="py-3 px-4">Kode Aset</th>
                <th className="py-3 px-4">Nama Aset & Jalan</th>
                <th className="py-3 px-4">GPS</th>
                <th className="py-3 px-4">Kondisi Saat Ini</th>
                <th className="py-3 px-4 text-right">Tindakan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {displayed.map((item) => {
                const cond = getConditionColor(item.kondisi_fisik);
                return (
                  <tr key={item.id} className="hover:bg-[#F8FBFF]">
                    <td className="py-3 px-4 font-mono font-bold text-[#087BC1]">
                      {item.kode_aset}
                    </td>
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => onViewDetail(item)}
                        className="font-bold text-[#0B2948] hover:text-[#087BC1] text-left cursor-pointer"
                      >
                        {item.nama_aset}
                      </button>
                      <div className="text-[11px] text-slate-500">
                        {item.nama_jalan} · Kec. {item.kecamatan}
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] tabular-nums">
                      {item.latitude !== null && item.longitude !== null ? (
                        <span className="text-slate-600">
                          {item.latitude.toFixed(5)}, {item.longitude.toFixed(5)}
                        </span>
                      ) : (
                        <span className="text-amber-700 font-semibold">Belum terisi</span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      {canEditInventory(userRole) ? (
                        <select
                          aria-label={`Ubah kondisi ${item.kode_aset}`}
                          disabled={updatingId === item.id}
                          value={item.kondisi_fisik}
                          onChange={(e) =>
                            handleQuickConditionChange(item, e.target.value as KondisiFisik)
                          }
                          className={`h-8 px-2.5 rounded-lg border border-slate-200 bg-white font-semibold ${cond.textClass}`}
                        >
                          {KONDISI_OPTIONS.map((k) => (
                            <option key={k} value={k}>
                              {k}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className={`font-bold ${cond.textClass}`}>
                          {item.kondisi_fisik}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right space-x-2">
                      <button
                        type="button"
                        onClick={() => onViewDetail(item)}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 font-semibold text-[#173B56] hover:bg-[#EFF7FF] cursor-pointer"
                      >
                        Riwayat
                      </button>
                      {canEditInventory(userRole) && (
                        <button
                          type="button"
                          onClick={() => onOpenEdit(item)}
                          className="px-2.5 py-1.5 rounded-lg bg-[#0B2948] text-white font-semibold hover:bg-[#087BC1] cursor-pointer"
                        >
                          Lengkapi Data
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

interface MaintenanceViewProps {
  records: PemeliharaanItem[];
  items: InventarisItem[];
  userRole: UserRole;
  defaultPetugas: string;
  onReload: () => void;
}

export const PemeliharaanView: React.FC<MaintenanceViewProps> = ({
  records,
  items,
  userRole,
  defaultPetugas,
  onReload,
}) => {
  const [filterStatus, setFilterStatus] = useState<string>('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<PemeliharaanItem | null>(null);

  const [kodeAset, setKodeAset] = useState('');
  const [lokasi, setLokasi] = useState('');
  const [jenisKerusakan, setJenisKerusakan] = useState('');
  const [tanggalPelaporan, setTanggalPelaporan] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [prioritas, setPrioritas] = useState<TingkatPrioritas>('Sedang');
  const [statusPenanganan, setStatusPenanganan] =
    useState<StatusPenanganan>('Belum Ditangani');
  const [namaPetugas, setNamaPetugas] = useState(defaultPetugas);
  const [fotoSebelum, setFotoSebelum] = useState('');
  const [fotoSesudah, setFotoSesudah] = useState('');
  const [keterangan, setKeterangan] = useState('');
  const [pulihkanKondisi, setPulihkanKondisi] = useState(true);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const filtered = useMemo(() => {
    if (!filterStatus) return records;
    return records.filter((r) => r.status_penanganan === filterStatus);
  }, [records, filterStatus]);

  const openCreate = () => {
    setEditing(null);
    const firstInv = items[0];
    setKodeAset(firstInv?.kode_aset || '');
    setLokasi(
      firstInv ? `${firstInv.nama_jalan} · Kec. ${firstInv.kecamatan}` : ''
    );
    setJenisKerusakan('');
    setTanggalPelaporan(new Date().toISOString().slice(0, 10));
    setPrioritas('Tinggi');
    setStatusPenanganan('Belum Ditangani');
    setNamaPetugas(defaultPetugas);
    setFotoSebelum('');
    setFotoSesudah('');
    setKeterangan('');
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (rec: PemeliharaanItem) => {
    setEditing(rec);
    setKodeAset(rec.kode_aset);
    setLokasi(rec.lokasi);
    setJenisKerusakan(rec.jenis_kerusakan);
    setTanggalPelaporan(rec.tanggal_pelaporan);
    setPrioritas(rec.tingkat_prioritas);
    setStatusPenanganan(rec.status_penanganan);
    setNamaPetugas(rec.nama_petugas || defaultPetugas);
    setFotoSebelum(rec.foto_sebelum || '');
    setFotoSesudah(rec.foto_sesudah || '');
    setKeterangan(rec.keterangan || '');
    setPulihkanKondisi(true);
    setFormError(null);
    setModalOpen(true);
  };

  const uploadPhotoField = async (file: File, target: 'before' | 'after') => {
    const fd = new FormData();
    fd.append('photo', file);
    const res = await apiFetch<{ url: string }>('/api/upload/photo', {
      method: 'POST',
      body: fd,
    });
    if (target === 'before') setFotoSebelum(res.url);
    else setFotoSesudah(res.url);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSaving(true);
    try {
      if (editing) {
        await apiFetch(`/api/pemeliharaan/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify({
            jenis_kerusakan: jenisKerusakan,
            tingkat_prioritas: prioritas,
            status_penanganan: statusPenanganan,
            nama_petugas: namaPetugas,
            foto_sebelum: fotoSebelum,
            foto_sesudah: fotoSesudah,
            keterangan,
            pulihkan_kondisi_aset: statusPenanganan === 'Selesai' && pulihkanKondisi,
          }),
        });
      } else {
        await apiFetch('/api/pemeliharaan', {
          method: 'POST',
          body: JSON.stringify({
            kode_aset: kodeAset,
            lokasi,
            jenis_kerusakan: jenisKerusakan,
            tanggal_pelaporan: tanggalPelaporan,
            tingkat_prioritas: prioritas,
            status_penanganan: statusPenanganan,
            nama_petugas: namaPetugas,
            foto_sebelum: fotoSebelum,
            foto_sesudah: fotoSesudah,
            keterangan,
          }),
        });
      }
      setModalOpen(false);
      onReload();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal menyimpan pemeliharaan.');
    } finally {
      setSaving(false);
    }
  };

  const priorityCount = {
    belum: records.filter((r) => r.status_penanganan === 'Belum Ditangani').length,
    dijadwalkan: records.filter((r) => r.status_penanganan === 'Dijadwalkan').length,
    proses: records.filter((r) => r.status_penanganan === 'Dalam Proses').length,
    selesai: records.filter((r) => r.status_penanganan === 'Selesai').length,
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-extrabold text-[#0B2948]">
            Sistem Pemeliharaan & Perbaikan Aset
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Pencatatan laporan kerusakan, prioritas penanganan, serta foto sebelum dan sesudah
            perbaikan.
          </p>
        </div>

        {canEditInventory(userRole) && (
          <button
            type="button"
            onClick={openCreate}
            className="px-4 py-2 rounded-xl bg-[#0B2948] text-white text-xs font-semibold hover:bg-[#087BC1] flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Catat Pemeliharaan</span>
          </button>
        )}
      </div>

      {/* Status Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Belum Ditangani', val: priorityCount.belum, color: 'text-red-700' },
          { label: 'Dijadwalkan', val: priorityCount.dijadwalkan, color: 'text-amber-700' },
          { label: 'Dalam Proses', val: priorityCount.proses, color: 'text-[#087BC1]' },
          { label: 'Selesai', val: priorityCount.selesai, color: 'text-emerald-700' },
        ].map((card) => (
          <button
            key={card.label}
            type="button"
            onClick={() =>
              setFilterStatus((prev) => (prev === card.label ? '' : card.label))
            }
            className={`text-left p-4 rounded-2xl border transition cursor-pointer ${
              filterStatus === card.label
                ? 'bg-[#EFF7FF] border-[#087BC1]'
                : 'bg-white border-slate-200 hover:border-slate-300'
            }`}
          >
            <div className={`text-xs font-bold ${card.color}`}>{card.label}</div>
            <div className="mt-1.5 text-2xl font-extrabold text-[#0B2948] tabular-nums">
              {card.val}
            </div>
          </button>
        ))}
      </div>

      {/* Maintenance Table */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#FAFBFD] border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="py-3 px-4">Kode Aset & Lokasi</th>
                <th className="py-3 px-4">Jenis Kerusakan</th>
                <th className="py-3 px-4">Tanggal Lapor</th>
                <th className="py-3 px-4">Prioritas</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Petugas</th>
                <th className="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-500">
                    Belum ada data pemeliharaan untuk filter yang dipilih.
                  </td>
                </tr>
              ) : (
                filtered.map((rec) => (
                  <tr key={rec.id} className="hover:bg-[#F8FBFF]">
                    <td className="py-3 px-4">
                      <div className="font-mono font-bold text-[#087BC1]">{rec.kode_aset}</div>
                      <div className="text-[11px] text-slate-600 mt-0.5">{rec.lokasi}</div>
                    </td>
                    <td className="py-3 px-4 max-w-[260px] text-[#173B56]">
                      {rec.jenis_kerusakan}
                    </td>
                    <td className="py-3 px-4 tabular-nums whitespace-nowrap text-slate-600">
                      {rec.tanggal_pelaporan}
                    </td>
                    <td className="py-3 px-4 font-bold whitespace-nowrap">
                      <span
                        className={
                          rec.tingkat_prioritas === 'Darurat'
                            ? 'text-red-700'
                            : rec.tingkat_prioritas === 'Tinggi'
                              ? 'text-orange-700'
                              : 'text-slate-700'
                        }
                      >
                        {rec.tingkat_prioritas}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-semibold whitespace-nowrap">
                      <span
                        className={
                          rec.status_penanganan === 'Selesai'
                            ? 'text-emerald-700'
                            : rec.status_penanganan === 'Dalam Proses'
                              ? 'text-[#087BC1]'
                              : rec.status_penanganan === 'Dijadwalkan'
                                ? 'text-amber-700'
                                : 'text-red-700'
                        }
                      >
                        {rec.status_penanganan}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-slate-600">{rec.nama_petugas || '-'}</td>
                    <td className="py-3 px-4 text-right">
                      {canEditInventory(userRole) ? (
                        <button
                          type="button"
                          onClick={() => openEdit(rec)}
                          className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-[#0B2948] hover:bg-[#EFF7FF] cursor-pointer"
                        >
                          Perbarui
                        </button>
                      ) : (
                        <span className="text-slate-400">Hanya Lihat</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Add / Update Maintenance */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-[#0B2948]/55 flex items-center justify-center p-4 overflow-y-auto"
        >
          <div className="bg-white rounded-2xl max-w-2xl w-full shadow-2xl border border-slate-200 overflow-hidden">
            <div className="px-6 py-4 bg-[#0B2948] text-white flex items-center justify-between">
              <h2 className="text-base font-bold flex items-center gap-2">
                <Wrench className="w-4 h-4" />
                <span>
                  {editing
                    ? `Perbarui Pemeliharaan: ${editing.kode_aset}`
                    : 'Catat Laporan Pemeliharaan Baru'}
                </span>
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
              {formError && (
                <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-700 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              {!editing && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-[#173B56] mb-1">
                      Pilih / Ketik Kode Aset *
                    </label>
                    <input
                      list="siloka-asset-codes"
                      value={kodeAset}
                      onChange={(e) => {
                        const val = e.target.value;
                        setKodeAset(val);
                        const match = items.find(
                          (i) => i.kode_aset.toUpperCase() === val.toUpperCase()
                        );
                        if (match) {
                          setLokasi(`${match.nama_jalan} · Kec. ${match.kecamatan}`);
                        }
                      }}
                      className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs font-mono uppercase"
                      required
                    />
                    <datalist id="siloka-asset-codes">
                      {items.map((i) => (
                        <option key={i.id} value={i.kode_aset}>
                          {i.nama_aset}
                        </option>
                      ))}
                    </datalist>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#173B56] mb-1">
                      Tanggal Pelaporan
                    </label>
                    <input
                      type="date"
                      value={tanggalPelaporan}
                      onChange={(e) => setTanggalPelaporan(e.target.value)}
                      className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-[#173B56] mb-1">Lokasi *</label>
                <input
                  type="text"
                  value={lokasi}
                  onChange={(e) => setLokasi(e.target.value)}
                  readOnly={Boolean(editing)}
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs bg-slate-50/50"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#173B56] mb-1">
                  Jenis Kerusakan *
                </label>
                <textarea
                  rows={2}
                  value={jenisKerusakan}
                  onChange={(e) => setJenisKerusakan(e.target.value)}
                  className="w-full p-3 rounded-xl border border-slate-200 text-xs"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-[#173B56] mb-1">
                    Tingkat Prioritas
                  </label>
                  <select
                    value={prioritas}
                    onChange={(e) => setPrioritas(e.target.value as TingkatPrioritas)}
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs bg-white"
                  >
                    <option value="Rendah">Rendah</option>
                    <option value="Sedang">Sedang</option>
                    <option value="Tinggi">Tinggi</option>
                    <option value="Darurat">Darurat</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#173B56] mb-1">
                    Status Penanganan
                  </label>
                  <select
                    value={statusPenanganan}
                    onChange={(e) => setStatusPenanganan(e.target.value as StatusPenanganan)}
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs bg-white"
                  >
                    <option value="Belum Ditangani">Belum Ditangani</option>
                    <option value="Dijadwalkan">Dijadwalkan</option>
                    <option value="Dalam Proses">Dalam Proses</option>
                    <option value="Selesai">Selesai</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#173B56] mb-1">
                    Nama Petugas
                  </label>
                  <input
                    type="text"
                    value={namaPetugas}
                    onChange={(e) => setNamaPetugas(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
              </div>

              {statusPenanganan === 'Selesai' && editing?.inventaris_id && (
                <label className="flex items-center gap-2.5 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pulihkanKondisi}
                    onChange={(e) => setPulihkanKondisi(e.target.checked)}
                  />
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>
                    Perbarui kondisi aset terkait otomatis menjadi <strong>Baik / Berfungsi</strong>
                  </span>
                </label>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-[#173B56] mb-1">
                    Foto Sebelum Perbaikan
                  </label>
                  <label className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer hover:bg-slate-50">
                    <Upload className="w-3.5 h-3.5 text-[#087BC1]" />
                    <span>Unggah Foto Sebelum</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) uploadPhotoField(f, 'before');
                      }}
                    />
                  </label>
                  {fotoSebelum && (
                    <img
                      src={fotoSebelum}
                      alt="Foto sebelum perbaikan"
                      className="mt-2 w-28 h-20 object-cover rounded-lg border border-slate-200"
                    />
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#173B56] mb-1">
                    Foto Sesudah Perbaikan
                  </label>
                  <label className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer hover:bg-slate-50">
                    <Upload className="w-3.5 h-3.5 text-[#087BC1]" />
                    <span>Unggah Foto Sesudah</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) uploadPhotoField(f, 'after');
                      }}
                    />
                  </label>
                  {fotoSesudah && (
                    <img
                      src={fotoSesudah}
                      alt="Foto sesudah perbaikan"
                      className="mt-2 w-28 h-20 object-cover rounded-lg border border-slate-200"
                    />
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#173B56] mb-1">Keterangan</label>
                <input
                  type="text"
                  value={keterangan}
                  onChange={(e) => setKeterangan(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs"
                />
              </div>

              <div className="flex justify-end gap-2.5 pt-2 border-t border-slate-100">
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
                  <span>Simpan Pemeliharaan</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
