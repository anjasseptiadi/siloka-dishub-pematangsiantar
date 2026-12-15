import { useCallback, useEffect, useState } from 'react';
import type {
  ActiveMenu,
  DashboardSummary,
  InventarisItem,
  KategoriInventaris,
  PemeliharaanItem,
  SiteSettings,
} from './types';
import type { AuthUserPayload } from '../server/auth';
import { apiFetch, setAuthToken } from './utils/api';
import { LoginPage } from './components/LoginPage';
import { LayoutShell } from './components/LayoutShell';
import { DashboardView } from './components/DashboardView';
import { LeafletMap } from './components/LeafletMap';
import { InventoryView } from './components/InventoryView';
import { InventoryFormModal } from './components/InventoryFormModal';
import { AssetDetailModal } from './components/AssetDetailModal';
import {
  KondisiAsetView,
  PemeliharaanView,
} from './components/ConditionAndMaintenanceViews';
import {
  ImportExportView,
  LaporanView,
} from './components/ImportExportAndReportsViews';
import {
  ManajemenPenggunaView,
  PengaturanView,
  QrScannerModal,
  RiwayatAktivitasView,
} from './components/AdminAndToolsViews';

const DEFAULT_BRANDING: SiteSettings = {
  app_name: 'SILOKA',
  app_subtitle: 'SISTEM INFORMASI LOKASI DAN KONDISI ASET',
  instansi: 'Dinas Perhubungan Kota Pematangsiantar',
  wilayah: 'Kota Pematangsiantar, Sumatera Utara',
  alamat_kantor: 'Jl. Merdeka No. 1, Kota Pematangsiantar, Sumatera Utara',
  kepala_dinas_nama: 'Kepala Dinas Perhubungan',
  kepala_dinas_nip: '-',
  logo_pemko_url: '/assets/branding/logo-pemko-placeholder.svg',
  logo_kemenhub_url: '/assets/branding/logo-kemenhub-placeholder.svg',
  login_bg_url: '/src/assets/images/pematangsiantar_hero_road_1797263963830.jpg',
  photo_credit: 'Dokumentasi Lanskap Perkotaan Pematangsiantar',
};

export default function App() {
  const [branding, setBranding] = useState<SiteSettings>(DEFAULT_BRANDING);
  const [user, setUser] = useState<AuthUserPayload | null>(null);
  const [activeMenu, setActiveMenu] = useState<ActiveMenu>('dashboard');

  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [items, setItems] = useState<InventarisItem[]>([]);
  const [categories, setCategories] = useState<KategoriInventaris[]>([]);
  const [maintenance, setMaintenance] = useState<PemeliharaanItem[]>([]);

  const [inventoryFilter, setInventoryFilter] = useState<{
    kategori?: string;
    kondisi?: string;
  }>({});
  const [focusAssetId, setFocusAssetId] = useState<number | null>(null);
  const [detailAssetId, setDetailAssetId] = useState<number | null>(null);
  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<InventarisItem | null>(null);
  const [qrScannerOpen, setQrScannerOpen] = useState(false);
  const [qrFeedback, setQrFeedback] = useState<string | null>(null);

  const loadBranding = useCallback(() => {
    apiFetch<Partial<SiteSettings>>('/api/public/branding')
      .then((data) => {
        setBranding((prev) => ({ ...prev, ...data }));
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    loadBranding();
  }, [loadBranding]);

  const loadWorkspaceData = useCallback(async (includeArchived = false) => {
    const [sumData, invData, catData, maintData] = await Promise.all([
      apiFetch<DashboardSummary>('/api/dashboard/summary'),
      apiFetch<InventarisItem[]>(
        `/api/inventaris${includeArchived ? '?archived=1' : ''}`
      ),
      apiFetch<KategoriInventaris[]>('/api/kategori'),
      apiFetch<PemeliharaanItem[]>('/api/pemeliharaan'),
    ]);
    setSummary(sumData);
    setItems(invData);
    setCategories(catData);
    setMaintenance(maintData);
  }, []);

  useEffect(() => {
    if (user) {
      document.title = `${branding.app_name || 'SILOKA'} · ${branding.instansi}`;
      loadWorkspaceData(false).catch(() => {});
    } else {
      document.title = `Masuk · ${branding.app_name || 'SILOKA'} ${branding.instansi}`;
    }
  }, [user, branding, loadWorkspaceData]);

  const handleLogout = async () => {
    await apiFetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    setAuthToken(null);
    setUser(null);
    setSummary(null);
    setItems([]);
    setActiveMenu('dashboard');
  };

  const handleQrFound = async (kodeAset: string) => {
    setQrScannerOpen(false);
    setQrFeedback(null);
    try {
      const res = await apiFetch<{ item: InventarisItem }>(
        `/api/inventaris/${encodeURIComponent(kodeAset)}`
      );
      setDetailAssetId(res.item.id);
    } catch {
      setQrFeedback(`Aset dengan kode "${kodeAset}" tidak ditemukan di database.`);
      window.setTimeout(() => setQrFeedback(null), 5000);
    }
  };

  if (!user) {
    return (
      <LoginPage
        branding={branding}
        onAuthenticated={(u) => {
          setUser(u);
          setActiveMenu('dashboard');
        }}
      />
    );
  }

  return (
    <LayoutShell
      user={user}
      branding={branding}
      activeMenu={activeMenu}
      onSelectMenu={(menu) => {
        setActiveMenu(menu);
        if (menu !== 'peta') setFocusAssetId(null);
      }}
      onOpenQrScanner={() => setQrScannerOpen(true)}
      onLogout={handleLogout}
      summary={summary}
    >
      {qrFeedback && (
        <div
          role="alert"
          className="mb-4 rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs font-semibold text-amber-800"
        >
          {qrFeedback}
        </div>
      )}

      {activeMenu === 'dashboard' && (
        <DashboardView
          summary={summary}
          items={items}
          categories={categories}
          userRole={user.role}
          onNavigateWithFilter={(filter) => {
            setInventoryFilter(filter);
            setActiveMenu('inventaris');
          }}
          onSelectMenu={setActiveMenu}
          onViewDetail={(item) => setDetailAssetId(item.id)}
        />
      )}

      {activeMenu === 'peta' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-2xl p-5">
            <h1 className="text-xl font-extrabold text-[#0B2948]">
              Peta Interaktif Web GIS Perlengkapan Jalan
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Wilayah Kota Pematangsiantar, Sumatera Utara · Klik marker untuk melihat rincian aset,
              arah Google Maps, atau memperbarui data.
            </p>
          </div>
          <LeafletMap
            items={items}
            categories={categories}
            userRole={user.role}
            focusAssetId={focusAssetId}
            onViewDetail={(item) => setDetailAssetId(item.id)}
            onEditItem={(item) => {
              setEditingItem(item);
              setFormModalOpen(true);
            }}
          />
        </div>
      )}

      {activeMenu === 'inventaris' && (
        <InventoryView
          items={items}
          categories={categories}
          userRole={user.role}
          initialFilter={inventoryFilter}
          onOpenAdd={() => {
            setEditingItem(null);
            setFormModalOpen(true);
          }}
          onOpenEdit={(item) => {
            setEditingItem(item);
            setFormModalOpen(true);
          }}
          onViewDetail={(item) => setDetailAssetId(item.id)}
          onLocateOnMap={(item) => {
            setFocusAssetId(item.id);
            setActiveMenu('peta');
          }}
          onReload={(includeArchived) => loadWorkspaceData(Boolean(includeArchived))}
        />
      )}

      {activeMenu === 'kondisi' && (
        <KondisiAsetView
          items={items}
          userRole={user.role}
          onViewDetail={(item) => setDetailAssetId(item.id)}
          onOpenEdit={(item) => {
            setEditingItem(item);
            setFormModalOpen(true);
          }}
          onReload={() => loadWorkspaceData(false)}
        />
      )}

      {activeMenu === 'pemeliharaan' && (
        <PemeliharaanView
          records={maintenance}
          items={items}
          userRole={user.role}
          defaultPetugas={user.nama_lengkap}
          onReload={() => loadWorkspaceData(false)}
        />
      )}

      {activeMenu === 'import-ekspor' && (
        <ImportExportView
          items={items}
          categories={categories}
          settings={branding}
          userRole={user.role}
          onImportCompleted={() => loadWorkspaceData(false)}
        />
      )}

      {activeMenu === 'laporan' && (
        <LaporanView items={items} maintenance={maintenance} settings={branding} />
      )}

      {activeMenu === 'riwayat' && <RiwayatAktivitasView />}

      {activeMenu === 'pengguna' && user.role === 'super_admin' && (
        <ManajemenPenggunaView />
      )}

      {activeMenu === 'pengaturan' && (
        <PengaturanView
          settings={branding}
          categories={categories}
          userRole={user.role}
          onUpdated={() => {
            loadBranding();
            loadWorkspaceData(false);
          }}
        />
      )}

      {/* Detail Modal */}
      {detailAssetId !== null && (
        <AssetDetailModal
          assetId={detailAssetId}
          userRole={user.role}
          onClose={() => setDetailAssetId(null)}
          onEdit={(item) => {
            setEditingItem(item);
            setFormModalOpen(true);
          }}
          onLocateOnMap={(item) => {
            setFocusAssetId(item.id);
            setActiveMenu('peta');
          }}
        />
      )}

      {/* Add / Edit Inventory Modal */}
      {formModalOpen && (
        <InventoryFormModal
          initialItem={editingItem}
          categories={categories}
          defaultPetugas={user.nama_lengkap}
          onClose={() => {
            setFormModalOpen(false);
            setEditingItem(null);
          }}
          onSaved={() => {
            setFormModalOpen(false);
            setEditingItem(null);
            loadWorkspaceData(false);
          }}
        />
      )}

      {/* QR Scanner Modal */}
      {qrScannerOpen && (
        <QrScannerModal
          onClose={() => setQrScannerOpen(false)}
          onAssetFound={handleQrFound}
        />
      )}
    </LayoutShell>
  );
}
