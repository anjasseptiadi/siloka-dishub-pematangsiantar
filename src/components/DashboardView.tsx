import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  Database,
  Lightbulb,
  MapPinOff,
  Minus,
  Signpost,
  TrafficCone,
  Wrench,
  ArrowUpRight,
  Info,
} from 'lucide-react';
import {
  Chart as ChartJS,
  ArcElement,
  BarElement,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Tooltip,
  Legend,
} from 'chart.js';
import { Doughnut, Bar } from 'react-chartjs-2';
import type {
  ActiveMenu,
  DashboardSummary,
  InventarisItem,
  KategoriInventaris,
  UserRole,
} from '../types';
import { formatWibDateTime, getConditionColor } from '../utils/silokaLogic';
import { LeafletMap } from './LeafletMap';

ChartJS.register(
  ArcElement,
  BarElement,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Tooltip,
  Legend
);

interface DashboardViewProps {
  summary: DashboardSummary | null;
  items: InventarisItem[];
  categories: KategoriInventaris[];
  userRole: UserRole;
  onNavigateWithFilter: (filter: { kategori?: string; kondisi?: string }) => void;
  onSelectMenu: (menu: ActiveMenu) => void;
  onViewDetail: (item: InventarisItem) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  summary,
  items,
  categories,
  userRole,
  onNavigateWithFilter,
  onSelectMenu,
  onViewDetail,
}) => {
  if (!summary) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {Array.from({ length: 8 }).map((_, idx) => (
          <div
            key={idx}
            className="h-28 rounded-2xl bg-white border border-slate-200 animate-pulse p-5"
          />
        ))}
      </div>
    );
  }

  const hasSampleData = items.some((i) => i.is_sample === 1);

  const statCards = [
    {
      label: 'Total Inventaris',
      value: summary.totalInventaris,
      icon: Database,
      accent: 'text-[#087BC1] bg-[#EFF7FF]',
      onClick: () => onNavigateWithFilter({}),
    },
    {
      label: 'Total Traffic Light',
      value: summary.totalTrafficLight,
      icon: TrafficCone,
      accent: 'text-[#0B2948] bg-slate-100',
      onClick: () => onNavigateWithFilter({ kategori: 'APILL / Traffic Light' }),
    },
    {
      label: 'Total Warning Light',
      value: summary.totalWarningLight,
      icon: Lightbulb,
      accent: 'text-amber-700 bg-amber-50',
      onClick: () => onNavigateWithFilter({ kategori: 'Warning Light' }),
    },
    {
      label: 'Total Rambu Lalu Lintas',
      value: summary.totalRambu,
      icon: Signpost,
      accent: 'text-[#087BC1] bg-[#EFF7FF]',
      onClick: () => onNavigateWithFilter({ kategori: 'Rambu Lalu Lintas' }),
    },
    {
      label: 'Total Marka Jalan',
      value: summary.totalMarka,
      icon: Minus,
      accent: 'text-sky-700 bg-sky-50',
      onClick: () => onNavigateWithFilter({ kategori: 'Marka Jalan' }),
    },
    {
      label: 'Total Aset Kondisi Baik',
      value: summary.totalBaik,
      icon: CheckCircle2,
      accent: 'text-emerald-700 bg-emerald-50',
      onClick: () => onNavigateWithFilter({ kondisi: 'Baik' }),
    },
    {
      label: 'Total Aset Rusak',
      value: summary.totalRusak,
      icon: AlertTriangle,
      accent: 'text-red-700 bg-red-50',
      onClick: () => onNavigateWithFilter({ kondisi: 'RUSAK_SEMUA' }),
    },
    {
      label: 'Total Aset Memerlukan Pemeliharaan',
      value: summary.totalPerluPemeliharaan,
      icon: Wrench,
      accent: 'text-orange-700 bg-orange-50',
      onClick: () => onSelectMenu('pemeliharaan'),
    },
  ];

  const donutData = {
    labels: [
      'Baik',
      'Rusak Ringan',
      'Rusak Sedang',
      'Rusak Berat',
      'Belum Terverifikasi',
    ],
    datasets: [
      {
        data: [
          summary.kondisiBreakdown.Baik,
          summary.kondisiBreakdown['Rusak Ringan'],
          summary.kondisiBreakdown['Rusak Sedang'],
          summary.kondisiBreakdown['Rusak Berat'],
          summary.kondisiBreakdown['Belum Terverifikasi'],
        ],
        backgroundColor: ['#16A34A', '#EAB308', '#F97316', '#DC2626', '#64748B'],
        borderWidth: 2,
        borderColor: '#FFFFFF',
      },
    ],
  };

  const kecamatanChartData = {
    labels: summary.kecamatanBreakdown.map((k) => k.kecamatan.replace('Siantar ', '')),
    datasets: [
      {
        label: 'Jumlah Aset',
        data: summary.kecamatanBreakdown.map((k) => k.jumlah),
        backgroundColor: '#087BC1',
        borderRadius: 6,
      },
    ],
  };

  const maintenanceChartData = {
    labels:
      summary.pemeliharaanTrend.length > 0
        ? summary.pemeliharaanTrend.map((t) => t.bulan)
        : ['Belum Ada Data'],
    datasets: [
      {
        label: 'Dilaporkan',
        data:
          summary.pemeliharaanTrend.length > 0
            ? summary.pemeliharaanTrend.map((t) => t.dilaporkan)
            : [0],
        backgroundColor: '#F5B942',
        borderRadius: 6,
      },
      {
        label: 'Selesai Ditangani',
        data:
          summary.pemeliharaanTrend.length > 0
            ? summary.pemeliharaanTrend.map((t) => t.selesai)
            : [0],
        backgroundColor: '#16A34A',
        borderRadius: 6,
      },
    ],
  };

  return (
    <div className="space-y-6">
      {/* Greeting Banner */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#0B2948] tracking-tight">
            Selamat datang di SILOKA
          </h1>
          <p className="mt-1 text-sm text-[#577490]">
            Pantau persebaran dan kondisi perlengkapan jalan Kota Pematangsiantar dalam satu
            dashboard.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {summary.totalTanpaKoordinat > 0 && (
            <button
              type="button"
              onClick={() => onSelectMenu('kondisi')}
              className="px-3.5 py-2 rounded-xl bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-800 flex items-center gap-2 hover:bg-amber-100/70 transition cursor-pointer"
            >
              <MapPinOff className="w-3.5 h-3.5" />
              <span>{summary.totalTanpaKoordinat} Aset Tanpa GPS</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onSelectMenu('peta')}
            className="px-4 py-2 rounded-xl bg-[#0B2948] text-white text-xs font-semibold flex items-center gap-2 hover:bg-[#087BC1] transition cursor-pointer"
          >
            <span>Buka Peta Web GIS</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {hasSampleData && (
        <div className="rounded-xl bg-[#EFF7FF] border border-[#CFE4F9] px-4 py-3 flex items-start gap-3 text-xs text-[#173B56]">
          <Info className="w-4 h-4 text-[#087BC1] shrink-0 mt-0.5" />
          <div>
            <strong>Mode Data Contoh Simulasi:</strong> Sebagian data yang tampil berlabel{' '}
            <em>(Data Contoh)</em> untuk demonstrasi sistem. Anda dapat mengimpor data inventaris
            resmi Dinas Perhubungan Kota Pematangsiantar melalui menu{' '}
            <button
              type="button"
              onClick={() => onSelectMenu('import-ekspor')}
              className="font-bold text-[#087BC1] underline cursor-pointer"
            >
              Import dan Ekspor Data
            </button>
            .
          </div>
        </div>
      )}

      {/* 8 Interactive Stat Cards */}
      <section aria-label="Ringkasan Statistik Inventaris">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {statCards.map((card) => {
            const Icon = card.icon;
            return (
              <button
                key={card.label}
                type="button"
                onClick={card.onClick}
                className="group text-left bg-white border border-slate-200 rounded-2xl p-5 hover:border-[#087BC1]/50 hover:shadow-sm transition flex items-start justify-between gap-3 cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="text-xs font-medium text-[#577490] leading-snug">
                    {card.label}
                  </div>
                  <div className="mt-2 text-2xl font-extrabold text-[#0B2948] tabular-nums">
                    {card.value}
                  </div>
                  <div className="mt-1.5 text-[11px] font-semibold text-[#087BC1] opacity-80 group-hover:opacity-100 flex items-center gap-1">
                    <span>Lihat daftar aset</span>
                    <ArrowUpRight className="w-3 h-3" />
                  </div>
                </div>
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${card.accent}`}
                >
                  <Icon className="w-5 h-5" />
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Map Preview + Donut Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-2xl p-5 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-bold text-[#0B2948]">
                Peta Persebaran Inventaris Kota Pematangsiantar
              </h2>
              <p className="text-xs text-slate-500">
                Klik marker untuk melihat kondisi dan lokasi perlengkapan jalan.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onSelectMenu('peta')}
              className="text-xs font-semibold text-[#087BC1] hover:underline cursor-pointer whitespace-nowrap"
            >
              Layar Penuh →
            </button>
          </div>
          <LeafletMap
            items={items}
            categories={categories}
            userRole={userRole}
            compact
            onViewDetail={onViewDetail}
          />
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col">
          <h2 className="text-base font-bold text-[#0B2948]">Kondisi Fisik Aset</h2>
          <p className="text-xs text-slate-500 mb-4">
            Proporsi kondisi seluruh perlengkapan jalan aktif.
          </p>
          <div className="flex-1 flex items-center justify-center min-h-[240px]">
            <div className="w-full max-w-[260px]">
              <Doughnut
                data={donutData}
                options={{
                  responsive: true,
                  cutout: '64%',
                  plugins: {
                    legend: {
                      position: 'bottom',
                      labels: { boxWidth: 10, font: { size: 11 } },
                    },
                  },
                }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Kecamatan Bar Chart + Maintenance Trend */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <h2 className="text-base font-bold text-[#0B2948]">
            Jumlah Inventaris per Kecamatan
          </h2>
          <p className="text-xs text-slate-500 mb-4">
            Distribusi aset di 8 kecamatan Kota Pematangsiantar.
          </p>
          <div className="h-[250px]">
            <Bar
              data={kecamatanChartData}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { display: false } },
                scales: {
                  y: { beginAtZero: true, ticks: { precision: 0 } },
                },
              }}
            />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <h2 className="text-base font-bold text-[#0B2948]">
            Perkembangan Pemeliharaan Aset
          </h2>
          <p className="text-xs text-slate-500 mb-4">
            Perbandingan laporan kerusakan masuk dan penyelesaian perbaikan.
          </p>
          <div className="h-[250px]">
            <Bar
              data={maintenanceChartData}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                  legend: { position: 'top', labels: { boxWidth: 10, font: { size: 11 } } },
                },
                scales: {
                  y: { beginAtZero: true, ticks: { precision: 0 } },
                },
              }}
            />
          </div>
        </div>
      </div>

      {/* Priority Assets & Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-bold text-[#0B2948]">
                Aset Memerlukan Penanganan
              </h2>
              <p className="text-xs text-slate-500">
                Prioritas rusak berat, rusak sedang, atau koordinat belum terisi.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onSelectMenu('pemeliharaan')}
              className="text-xs font-semibold text-[#087BC1] hover:underline cursor-pointer"
            >
              Kelola Pemeliharaan
            </button>
          </div>

          {summary.priorityAssets.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500">
              Seluruh aset dalam kondisi terpantau baik.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {summary.priorityAssets.map((asset) => {
                const cond = getConditionColor(asset.kondisi_fisik);
                return (
                  <div
                    key={asset.id}
                    className="py-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-mono font-bold text-[#087BC1]">
                          {asset.kode_aset}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className={`font-semibold ${cond.textClass}`}>
                          {asset.kondisi_fisik}
                        </span>
                        {asset.latitude === null && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-amber-700 font-semibold">Tanpa GPS</span>
                          </>
                        )}
                      </div>
                      <div className="text-sm font-semibold text-[#0B2948] truncate mt-0.5">
                        {asset.nama_aset}
                      </div>
                      <div className="text-xs text-slate-500 truncate">
                        {asset.nama_jalan} · Kec. {asset.kecamatan}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onViewDetail(asset)}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-[#173B56] hover:bg-[#EFF7FF] hover:text-[#087BC1] transition shrink-0 cursor-pointer"
                    >
                      Detail
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-bold text-[#0B2948]">
                Riwayat Pembaruan Data Terbaru
              </h2>
              <p className="text-xs text-slate-500">
                Catatan aktivitas perubahan data langsung dari database.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onSelectMenu('riwayat')}
              className="text-xs font-semibold text-[#087BC1] hover:underline cursor-pointer"
            >
              Semua Log
            </button>
          </div>

          {summary.recentUpdates.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500">
              Belum ada aktivitas pembaruan tercatat.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {summary.recentUpdates.map((log) => (
                <div key={log.id} className="py-3 flex items-start gap-3">
                  <div className="w-8 h-8 rounded-lg bg-[#EFF7FF] text-[#087BC1] flex items-center justify-center shrink-0 mt-0.5">
                    <ClipboardList className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-[#0B2948] truncate">
                        {log.nama_lengkap}
                      </span>
                      <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                        {formatWibDateTime(log.created_at)}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 mt-0.5 leading-snug">
                      {log.deskripsi}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
