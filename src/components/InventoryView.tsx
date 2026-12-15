import React, { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  ArrowUpDown,
  Download,
  Edit3,
  Eye,
  MapPin,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import type { InventarisItem, KategoriInventaris, UserRole } from '../types';
import {
  canEditInventory,
  getConditionColor,
  isSuperAdmin,
  KECAMATAN_LIST,
  KONDISI_OPTIONS,
} from '../utils/silokaLogic';
import { exportInventoryToExcel } from '../utils/exporters';
import { apiFetch } from '../utils/api';

interface InventoryViewProps {
  items: InventarisItem[];
  categories: KategoriInventaris[];
  userRole: UserRole;
  initialFilter?: { kategori?: string; kondisi?: string };
  onOpenAdd: () => void;
  onOpenEdit: (item: InventarisItem) => void;
  onViewDetail: (item: InventarisItem) => void;
  onLocateOnMap: (item: InventarisItem) => void;
  onReload: (includeArchived?: boolean) => void;
}

type SortKey = 'kode_aset' | 'nama_aset' | 'kecamatan' | 'tahun_pemasangan' | 'updated_at';

export const InventoryView: React.FC<InventoryViewProps> = ({
  items,
  categories,
  userRole,
  initialFilter,
  onOpenAdd,
  onOpenEdit,
  onViewDetail,
  onLocateOnMap,
  onReload,
}) => {
  const [search, setSearch] = useState('');
  const [filterKategori, setFilterKategori] = useState(initialFilter?.kategori || '');
  const [filterKecamatan, setFilterKecamatan] = useState('');
  const [filterKondisi, setFilterKondisi] = useState(initialFilter?.kondisi || '');
  const [filterTahun, setFilterTahun] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [sortKey, setSortKey] = useState<SortKey>('updated_at');
  const [sortAsc, setSortAsc] = useState(false);
  const [page, setPage] = useState(1);
  const pageSize = 10;

  useEffect(() => {
    if (initialFilter) {
      setFilterKategori(initialFilter.kategori || '');
      setFilterKondisi(initialFilter.kondisi || '');
      setPage(1);
    }
  }, [initialFilter]);

  const years = useMemo(() => {
    const ys = new Set<number>();
    items.forEach((i) => {
      if (i.tahun_pemasangan) ys.add(i.tahun_pemasangan);
    });
    return Array.from(ys).sort((a, b) => b - a);
  }, [items]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items
      .filter((item) => {
        if (!showArchived && item.is_archived) return false;
        if (showArchived && !item.is_archived) return false;
        if (filterKategori && item.kategori_nama !== filterKategori) return false;
        if (filterKecamatan && item.kecamatan !== filterKecamatan) return false;
        if (filterKondisi === 'RUSAK_SEMUA') {
          if (
            item.kondisi_fisik !== 'Rusak Ringan' &&
            item.kondisi_fisik !== 'Rusak Sedang' &&
            item.kondisi_fisik !== 'Rusak Berat'
          ) {
            return false;
          }
        } else if (filterKondisi && item.kondisi_fisik !== filterKondisi) {
          return false;
        }
        if (filterTahun && String(item.tahun_pemasangan || '') !== filterTahun) return false;
        if (q) {
          const hay = `${item.kode_aset} ${item.nama_aset} ${item.nama_jalan} ${item.nama_persimpangan} ${item.kecamatan} ${item.kelurahan}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const valA = a[sortKey] ?? '';
        const valB = b[sortKey] ?? '';
        const cmp = String(valA).localeCompare(String(valB), 'id', { numeric: true });
        return sortAsc ? cmp : -cmp;
      });
  }, [
    items,
    search,
    filterKategori,
    filterKecamatan,
    filterKondisi,
    filterTahun,
    showArchived,
    sortKey,
    sortAsc,
  ]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const pageRows = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortAsc((v) => !v);
    } else {
      setSortKey(key);
      setSortAsc(true);
    }
  };

  const handleArchiveToggle = async (item: InventarisItem) => {
    await apiFetch(`/api/inventaris/${item.id}/archive`, {
      method: 'POST',
      body: JSON.stringify({ restore: Boolean(item.is_archived) }),
    });
    onReload(showArchived);
  };

  const handleDeletePermanent = async (item: InventarisItem) => {
    await apiFetch(`/api/inventaris/${item.id}`, { method: 'DELETE' });
    onReload(showArchived);
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-xl font-extrabold text-[#0B2948]">
            Data Inventaris Perlengkapan Jalan
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Menampilkan {filtered.length} aset {showArchived ? 'diarsipkan' : 'aktif'} dalam
            database SILOKA.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 no-print">
          <button
            type="button"
            onClick={() => {
              const next = !showArchived;
              setShowArchived(next);
              setPage(1);
              onReload(next);
            }}
            className={`px-3 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
              showArchived
                ? 'bg-amber-50 border-amber-200 text-amber-800'
                : 'border-slate-200 text-[#173B56] hover:bg-slate-50'
            }`}
          >
            <Archive className="w-3.5 h-3.5" />
            <span>{showArchived ? 'Tampilkan Aktif' : 'Arsip'}</span>
          </button>

          <button
            type="button"
            onClick={() => exportInventoryToExcel(filtered)}
            className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-[#173B56] hover:bg-[#EFF7FF] flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-[#087BC1]" />
            <span>Ekspor Excel</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-[#173B56] hover:bg-slate-50 flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Cetak</span>
          </button>

          {canEditInventory(userRole) && (
            <button
              type="button"
              onClick={onOpenAdd}
              className="px-4 py-2 rounded-xl bg-[#0B2948] text-white text-xs font-semibold hover:bg-[#087BC1] flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Inventaris</span>
            </button>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="no-print bg-white border border-slate-200 rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="relative lg:col-span-2">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            aria-label="Cari data inventaris"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Cari kode aset, nama aset, jalan, atau persimpangan..."
            className="w-full h-10 pl-9 pr-3 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-[#087BC1]"
          />
        </div>

        <select
          aria-label="Filter kategori"
          value={filterKategori}
          onChange={(e) => {
            setFilterKategori(e.target.value);
            setPage(1);
          }}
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
          aria-label="Filter kecamatan"
          value={filterKecamatan}
          onChange={(e) => {
            setFilterKecamatan(e.target.value);
            setPage(1);
          }}
          className="h-10 px-3 rounded-xl border border-slate-200 text-xs bg-white"
        >
          <option value="">Semua Kecamatan</option>
          {KECAMATAN_LIST.map((k) => (
            <option key={k} value={k}>
              {k}
            </option>
          ))}
        </select>

        <div className="flex gap-2">
          <select
            aria-label="Filter kondisi"
            value={filterKondisi}
            onChange={(e) => {
              setFilterKondisi(e.target.value);
              setPage(1);
            }}
            className="flex-1 h-10 px-2.5 rounded-xl border border-slate-200 text-xs bg-white"
          >
            <option value="">Semua Kondisi</option>
            <option value="RUSAK_SEMUA">Semua Rusak</option>
            {KONDISI_OPTIONS.map((k) => (
              <option key={k} value={k}>
                {k}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter tahun pemasangan"
            value={filterTahun}
            onChange={(e) => {
              setFilterTahun(e.target.value);
              setPage(1);
            }}
            className="w-24 h-10 px-2 rounded-xl border border-slate-200 text-xs bg-white tabular-nums"
          >
            <option value="">Tahun</option>
            {years.map((y) => (
              <option key={y} value={String(y)}>
                {y}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Interactive Data Table */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#FAFBFD] border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="py-3 px-4">
                  <button
                    type="button"
                    onClick={() => handleSort('kode_aset')}
                    className="flex items-center gap-1 hover:text-[#0B2948] cursor-pointer"
                  >
                    <span>Kode Aset</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-4">
                  <button
                    type="button"
                    onClick={() => handleSort('nama_aset')}
                    className="flex items-center gap-1 hover:text-[#0B2948] cursor-pointer"
                  >
                    <span>Nama & Kategori</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-4">
                  <button
                    type="button"
                    onClick={() => handleSort('kecamatan')}
                    className="flex items-center gap-1 hover:text-[#0B2948] cursor-pointer"
                  >
                    <span>Lokasi</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-4 text-right">
                  <button
                    type="button"
                    onClick={() => handleSort('tahun_pemasangan')}
                    className="inline-flex items-center gap-1 hover:text-[#0B2948] cursor-pointer"
                  >
                    <span>Tahun</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-4">Kondisi</th>
                <th className="py-3 px-4 text-right no-print">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {pageRows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-500">
                    Tidak ada data inventaris yang sesuai dengan filter saat ini.
                  </td>
                </tr>
              ) : (
                pageRows.map((item) => {
                  const cond = getConditionColor(item.kondisi_fisik);
                  return (
                    <tr key={item.id} className="hover:bg-[#F8FBFF] transition">
                      <td className="py-3 px-4 font-mono font-bold text-[#087BC1] whitespace-nowrap">
                        {item.kode_aset}
                      </td>
                      <td className="py-3 px-4 max-w-[280px]">
                        <button
                          type="button"
                          onClick={() => onViewDetail(item)}
                          className="font-bold text-[#0B2948] hover:text-[#087BC1] text-left cursor-pointer"
                        >
                          {item.nama_aset}
                        </button>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {item.kategori_nama}
                          {item.subkategori ? ` · ${item.subkategori}` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-[#173B56]">{item.nama_jalan}</div>
                        <div className="text-[11px] text-slate-500">
                          Kec. {item.kecamatan}
                          {item.latitude !== null ? '' : ' · Koordinat belum diisi'}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums text-slate-600">
                        {item.tahun_pemasangan ?? '-'}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className={`font-bold ${cond.textClass}`}>{item.kondisi_fisik}</span>
                        <div className="text-[11px] text-slate-500">{item.status_operasional}</div>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap no-print">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onViewDetail(item)}
                            title="Detail inventaris"
                            aria-label={`Detail ${item.kode_aset}`}
                            className="w-8 h-8 rounded-lg border border-slate-200 inline-flex items-center justify-center text-[#173B56] hover:bg-[#EFF7FF] hover:text-[#087BC1] cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          {item.latitude !== null && item.longitude !== null && (
                            <button
                              type="button"
                              onClick={() => onLocateOnMap(item)}
                              title="Lihat lokasi di peta"
                              aria-label={`Lihat lokasi ${item.kode_aset}`}
                              className="w-8 h-8 rounded-lg border border-slate-200 inline-flex items-center justify-center text-[#173B56] hover:bg-[#EFF7FF] hover:text-[#087BC1] cursor-pointer"
                            >
                              <MapPin className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {canEditInventory(userRole) && (
                            <>
                              <button
                                type="button"
                                onClick={() => onOpenEdit(item)}
                                title="Edit aset"
                                aria-label={`Edit ${item.kode_aset}`}
                                className="w-8 h-8 rounded-lg border border-slate-200 inline-flex items-center justify-center text-[#173B56] hover:bg-[#EFF7FF] hover:text-[#087BC1] cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleArchiveToggle(item)}
                                title={item.is_archived ? 'Pulihkan aset' : 'Arsipkan aset'}
                                aria-label={`${item.is_archived ? 'Pulihkan' : 'Arsipkan'} ${item.kode_aset}`}
                                className="w-8 h-8 rounded-lg border border-slate-200 inline-flex items-center justify-center text-amber-700 hover:bg-amber-50 cursor-pointer"
                              >
                                {item.is_archived ? (
                                  <RotateCcw className="w-3.5 h-3.5" />
                                ) : (
                                  <Archive className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </>
                          )}
                          {isSuperAdmin(userRole) && item.is_archived === 1 && (
                            <button
                              type="button"
                              onClick={() => handleDeletePermanent(item)}
                              title="Hapus permanen"
                              aria-label={`Hapus permanen ${item.kode_aset}`}
                              className="w-8 h-8 rounded-lg border border-red-200 inline-flex items-center justify-center text-red-600 hover:bg-red-50 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="no-print px-4 py-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600">
          <div className="tabular-nums">
            Halaman {currentPage} dari {totalPages} ({filtered.length} data)
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={currentPage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
            >
              Sebelumnya
            </button>
            <button
              type="button"
              disabled={currentPage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
            >
              Berikutnya
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
