import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  Calendar,
  ExternalLink,
  History,
  MapPin,
  Printer,
  Wrench,
  X,
  Edit3,
} from 'lucide-react';
import type {
  InventarisItem,
  PemeliharaanItem,
  RiwayatKondisi,
  UserRole,
} from '../types';
import { canEditInventory, formatWibDateTime, getConditionColor } from '../utils/silokaLogic';
import { apiFetch } from '../utils/api';

interface AssetDetailModalProps {
  assetId: number;
  userRole: UserRole;
  onClose: () => void;
  onEdit: (item: InventarisItem) => void;
  onLocateOnMap: (item: InventarisItem) => void;
}

export const AssetDetailModal: React.FC<AssetDetailModalProps> = ({
  assetId,
  userRole,
  onClose,
  onEdit,
  onLocateOnMap,
}) => {
  const [item, setItem] = useState<InventarisItem | null>(null);
  const [history, setHistory] = useState<RiwayatKondisi[]>([]);
  const [maintenance, setMaintenance] = useState<PemeliharaanItem[]>([]);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    apiFetch<{
      item: InventarisItem;
      history: RiwayatKondisi[];
      maintenance: PemeliharaanItem[];
    }>(`/api/inventaris/${assetId}`)
      .then(async (res) => {
        setItem(res.item);
        setHistory(res.history);
        setMaintenance(res.maintenance);
        const qrPayload = `SILOKA-ASET:${res.item.kode_aset}`;
        const url = await QRCode.toDataURL(qrPayload, {
          width: 180,
          margin: 1,
          color: { dark: '#0B2948', light: '#FFFFFF' },
        });
        setQrDataUrl(url);
      })
      .finally(() => setLoading(false));
  }, [assetId]);

  const cond = item ? getConditionColor(item.kondisi_fisik) : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Detail Aset Inventaris"
      className="fixed inset-0 z-50 bg-[#0B2948]/55 flex items-center justify-center p-4 overflow-y-auto"
    >
      <div className="bg-white rounded-2xl max-w-4xl w-full shadow-2xl border border-slate-200 overflow-hidden my-6">
        <div className="px-6 py-4 bg-[#0B2948] text-white flex items-center justify-between">
          <div>
            <div className="text-[11px] font-semibold tracking-wider text-[#7FC4ED] uppercase">
              Detail Inventaris Perlengkapan Jalan
            </div>
            <h2 className="text-lg font-bold">
              {item ? `${item.kode_aset} — ${item.nama_aset}` : 'Memuat data aset...'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup detail aset"
            className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {loading || !item ? (
          <div className="p-10 text-center text-sm text-slate-500">
            Mengambil rincian inventaris dari database...
          </div>
        ) : (
          <div className="p-6 space-y-6 max-h-[82vh] overflow-y-auto">
            {/* Top Grid: Photo + Metadata + QR Code */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="space-y-3">
                <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-50 aspect-[4/3] flex items-center justify-center">
                  {item.foto_url ? (
                    <img
                      src={item.foto_url}
                      alt={item.nama_aset}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="text-center p-4 text-xs text-slate-400">
                      Belum ada foto dokumentasi lapangan
                    </div>
                  )}
                </div>

                {/* Unique QR Code */}
                <div className="rounded-xl border border-slate-200 p-3.5 bg-[#FAFBFD] flex items-center gap-3.5">
                  {qrDataUrl && (
                    <img
                      src={qrDataUrl}
                      alt={`QR Code ${item.kode_aset}`}
                      className="w-20 h-20 rounded-lg border border-slate-200 bg-white p-1 shrink-0"
                    />
                  )}
                  <div className="text-xs min-w-0">
                    <div className="font-bold text-[#0B2948]">QR Code Aset</div>
                    <div className="font-mono text-[11px] text-[#087BC1] mt-0.5 truncate">
                      {item.kode_aset}
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1 leading-snug">
                      Pindai melalui menu Scan QR untuk membuka data aset di lapangan.
                    </p>
                  </div>
                </div>
              </div>

              <div className="md:col-span-2 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-bold text-[#087BC1]">{item.kategori_nama}</span>
                    {item.subkategori && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-slate-600">{item.subkategori}</span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span className={`font-bold ${cond?.textClass}`}>{item.kondisi_fisik}</span>
                  </div>

                  <div className="flex items-center gap-2">
                    {item.latitude !== null && item.longitude !== null && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onLocateOnMap(item);
                          }}
                          className="px-3 py-1.5 rounded-lg bg-[#EFF7FF] text-[#087BC1] text-xs font-semibold flex items-center gap-1.5 hover:bg-[#DCEBFB] cursor-pointer"
                        >
                          <MapPin className="w-3.5 h-3.5" />
                          <span>Lihat di Peta</span>
                        </button>
                        <a
                          href={`https://www.google.com/maps?q=${item.latitude},${item.longitude}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3 py-1.5 rounded-lg border border-slate-200 text-[#173B56] text-xs font-semibold flex items-center gap-1.5 hover:bg-slate-50"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>Google Maps</span>
                        </a>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 text-[#173B56] text-xs font-semibold flex items-center gap-1.5 hover:bg-slate-50 cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>Cetak</span>
                    </button>
                    {canEditInventory(userRole) && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onEdit(item);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[#0B2948] text-white text-xs font-semibold flex items-center gap-1.5 hover:bg-[#087BC1] cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Edit</span>
                      </button>
                    )}
                  </div>
                </div>

                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 text-xs">
                  <div>
                    <dt className="text-slate-500">Nama Jalan</dt>
                    <dd className="font-semibold text-[#0B2948] mt-0.5">{item.nama_jalan}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Persimpangan / Lokasi Spesifik</dt>
                    <dd className="font-semibold text-[#0B2948] mt-0.5">
                      {item.nama_persimpangan || '-'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Kecamatan / Kelurahan</dt>
                    <dd className="font-semibold text-[#0B2948] mt-0.5">
                      {item.kecamatan} {item.kelurahan ? `· Kel. ${item.kelurahan}` : ''}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Koordinat GPS (Lat, Lng)</dt>
                    <dd className="font-mono font-semibold text-[#0B2948] mt-0.5 tabular-nums">
                      {item.latitude !== null && item.longitude !== null
                        ? `${item.latitude.toFixed(6)}, ${item.longitude.toFixed(6)}`
                        : 'Belum diisi'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Volume / Jumlah</dt>
                    <dd className="font-semibold text-[#0B2948] mt-0.5 tabular-nums">
                      {item.jumlah_unit} {item.satuan}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Tahun Pemasangan</dt>
                    <dd className="font-semibold text-[#0B2948] mt-0.5 tabular-nums">
                      {item.tahun_pemasangan ?? '-'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Status Operasional</dt>
                    <dd className="font-semibold text-[#0B2948] mt-0.5">
                      {item.status_operasional}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Status Kewenangan</dt>
                    <dd className="font-semibold text-[#0B2948] mt-0.5">
                      {item.status_kewenangan}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Tanggal Survei / Petugas</dt>
                    <dd className="font-semibold text-[#0B2948] mt-0.5">
                      {item.tanggal_survei || '-'} · {item.nama_petugas || '-'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Pemeliharaan Terakhir</dt>
                    <dd className="font-semibold text-[#0B2948] mt-0.5">
                      {item.tanggal_pemeliharaan_terakhir || 'Belum ada catatan'}
                    </dd>
                  </div>
                </dl>

                {item.keterangan && (
                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs text-slate-700">
                    <strong className="text-[#0B2948]">Keterangan Tambahan:</strong>{' '}
                    {item.keterangan}
                  </div>
                )}
              </div>
            </div>

            {/* Condition History & Maintenance History */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2 border-t border-slate-100">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#0B2948] flex items-center gap-1.5 mb-3">
                  <History className="w-4 h-4 text-[#087BC1]" />
                  Riwayat Perubahan Kondisi
                </h3>
                {history.length === 0 ? (
                  <p className="text-xs text-slate-500">Belum ada riwayat perubahan kondisi.</p>
                ) : (
                  <div className="space-y-2.5">
                    {history.map((h) => (
                      <div
                        key={h.id}
                        className="p-3 rounded-xl border border-slate-200 bg-white text-xs"
                      >
                        <div className="flex items-center justify-between text-slate-500">
                          <span className="font-semibold text-[#0B2948]">{h.petugas}</span>
                          <span className="tabular-nums">{formatWibDateTime(h.created_at)}</span>
                        </div>
                        <div className="mt-1 text-slate-700">
                          {h.kondisi_sebelum} →{' '}
                          <strong className="text-[#087BC1]">{h.kondisi_sesudah}</strong>
                        </div>
                        {h.catatan && <div className="mt-0.5 text-slate-500">{h.catatan}</div>}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#0B2948] flex items-center gap-1.5 mb-3">
                  <Wrench className="w-4 h-4 text-[#087BC1]" />
                  Riwayat Pemeliharaan Aset
                </h3>
                {maintenance.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    Belum ada catatan pemeliharaan untuk aset ini.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {maintenance.map((m) => (
                      <div
                        key={m.id}
                        className="p-3 rounded-xl border border-slate-200 bg-white text-xs"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-[#0B2948]">{m.status_penanganan}</span>
                          <span className="text-slate-500 flex items-center gap-1 tabular-nums">
                            <Calendar className="w-3 h-3" />
                            {m.tanggal_pelaporan}
                          </span>
                        </div>
                        <p className="mt-1 text-slate-700">{m.jenis_kerusakan}</p>
                        <div className="mt-1 text-slate-500">Petugas: {m.nama_petugas || '-'}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
