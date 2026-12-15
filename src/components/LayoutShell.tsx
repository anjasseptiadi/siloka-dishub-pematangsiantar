import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Bell,
  ClipboardCheck,
  Database,
  FileBarChart2,
  FileSpreadsheet,
  History,
  LayoutDashboard,
  LogOut,
  Map as MapIcon,
  MapPinOff,
  Menu,
  QrCode,
  Settings,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import type { ActiveMenu, DashboardSummary, SiteSettings } from '../types';
import type { AuthUserPayload } from '../../server/auth';
import { formatWibDateTime, ROLE_LABELS } from '../utils/silokaLogic';

interface LayoutShellProps {
  user: AuthUserPayload;
  branding: SiteSettings;
  activeMenu: ActiveMenu;
  onSelectMenu: (menu: ActiveMenu) => void;
  onOpenQrScanner: () => void;
  onLogout: () => void;
  summary: DashboardSummary | null;
  children: React.ReactNode;
}

export const LayoutShell: React.FC<LayoutShellProps> = ({
  user,
  branding,
  activeMenu,
  onSelectMenu,
  onOpenQrScanner,
  onLogout,
  summary,
  children,
}) => {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [wibTime, setWibTime] = useState(() => formatWibDateTime());

  useEffect(() => {
    const id = window.setInterval(() => {
      setWibTime(formatWibDateTime());
    }, 30000);
    return () => window.clearInterval(id);
  }, []);

  const navItems: {
    id: ActiveMenu;
    label: string;
    icon: React.FC<{ className?: string }>;
    adminOnly?: boolean;
  }[] = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'peta', label: 'Peta Inventaris', icon: MapIcon },
    { id: 'inventaris', label: 'Data Inventaris', icon: Database },
    { id: 'kondisi', label: 'Kondisi Aset', icon: ClipboardCheck },
    { id: 'pemeliharaan', label: 'Pemeliharaan', icon: Wrench },
    { id: 'import-ekspor', label: 'Import dan Ekspor Data', icon: FileSpreadsheet },
    { id: 'laporan', label: 'Laporan', icon: FileBarChart2 },
    { id: 'riwayat', label: 'Riwayat Aktivitas', icon: History },
    { id: 'pengguna', label: 'Manajemen Pengguna', icon: Users, adminOnly: true },
    { id: 'pengaturan', label: 'Pengaturan', icon: Settings },
  ];

  const alertCount =
    (summary?.rusakBeratCount ?? 0) +
    (summary?.totalTanpaKoordinat ?? 0) +
    (summary?.activeMaintenance?.filter((m) => m.tingkat_prioritas === 'Darurat').length ?? 0);

  const visibleNav = navItems.filter((item) => !item.adminOnly || user.role === 'super_admin');

  const currentNavLabel =
    navItems.find((n) => n.id === activeMenu)?.label || 'Dashboard';

  const handleNavClick = (menu: ActiveMenu) => {
    onSelectMenu(menu);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen flex bg-[#F2F6FA] text-[#173B56]">
      {/* Mobile Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 bg-[#0B2948]/50 z-40 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Navy Blue Sidebar */}
      <aside
        aria-label="Navigasi Utama SILOKA"
        className={`no-print fixed lg:sticky top-0 left-0 z-50 h-screen bg-[#0B2948] text-white flex flex-col transition-all duration-200 shrink-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        } ${sidebarOpen ? 'w-[264px]' : 'lg:w-[76px] w-[264px]'}`}
      >
        {/* Brand Header */}
        <div className="h-16 px-4 flex items-center justify-between border-b border-white/10 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-white p-1 shrink-0 flex items-center justify-center">
              <img
                src={branding.logo_pemko_url || '/assets/branding/logo-pemko-placeholder.svg'}
                alt="Logo Pemko"
                className="w-full h-full object-contain"
              />
            </div>
            {(sidebarOpen || mobileMenuOpen) && (
              <div className="min-w-0">
                <div className="text-base font-extrabold tracking-tight text-white truncate">
                  {branding.app_name || 'SILOKA'}
                </div>
                <div className="text-[10px] font-medium text-[#7FC4ED] truncate">
                  Dishub Pematangsiantar
                </div>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Tutup menu navigasi"
            className="lg:hidden p-1.5 rounded-lg text-white/70 hover:text-white hover:bg-white/10"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 overflow-y-auto py-3 px-2.5 space-y-1">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            const active = activeMenu === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                title={!sidebarOpen ? item.label : undefined}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-[13.5px] font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#087BC1] text-white shadow-sm'
                    : 'text-[#C6D8EA] hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className="w-[18px] h-[18px] shrink-0" />
                {(sidebarOpen || mobileMenuOpen) && (
                  <span className="truncate whitespace-nowrap">{item.label}</span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Bottom QR Scanner & Logout */}
        <div className="p-2.5 border-t border-white/10 space-y-1 shrink-0">
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              onOpenQrScanner();
            }}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-[13.5px] font-medium text-[#F5B942] hover:bg-white/10 transition-colors cursor-pointer"
          >
            <QrCode className="w-[18px] h-[18px] shrink-0" />
            {(sidebarOpen || mobileMenuOpen) && (
              <span className="truncate whitespace-nowrap">Scan QR Aset</span>
            )}
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-[13.5px] font-medium text-red-200 hover:bg-red-500/20 hover:text-white transition-colors cursor-pointer"
          >
            <LogOut className="w-[18px] h-[18px] shrink-0" />
            {(sidebarOpen || mobileMenuOpen) && (
              <span className="truncate whitespace-nowrap">Keluar</span>
            )}
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* White Top Header */}
        <header className="no-print h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => {
                if (window.innerWidth < 1024) {
                  setMobileMenuOpen((v) => !v);
                } else {
                  setSidebarOpen((v) => !v);
                }
              }}
              aria-label="Buka atau tutup sidebar"
              className="w-9 h-9 rounded-lg border border-slate-200 flex items-center justify-center text-[#173B56] hover:bg-[#EFF7FF] hover:text-[#087BC1] transition cursor-pointer shrink-0"
            >
              <Menu className="w-4 h-4" />
            </button>

            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <span className="hidden sm:inline">SILOKA</span>
                <span className="hidden sm:inline" aria-hidden="true">
                  /
                </span>
                <span className="font-semibold text-[#0B2948] text-sm truncate">
                  {currentNavLabel}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3 sm:gap-5 shrink-0">
            {/* WIB Time */}
            <div className="hidden md:flex items-center gap-2 text-xs font-medium text-slate-600 tabular-nums">
              <Activity className="w-3.5 h-3.5 text-[#087BC1]" />
              <span className="whitespace-nowrap">{wibTime}</span>
            </div>

            {/* Notification Bell */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((v) => !v)}
                aria-label="Notifikasi peringatan aset"
                className="relative w-9 h-9 rounded-lg border border-slate-200 flex items-center justify-center text-[#173B56] hover:bg-[#EFF7FF] hover:text-[#087BC1] transition cursor-pointer"
              >
                <Bell className="w-4 h-4" />
                {alertCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {alertCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 bg-white rounded-2xl shadow-xl border border-slate-200 p-4 z-50">
                  <div className="flex items-center justify-between pb-2.5 border-b border-slate-100">
                    <h3 className="text-xs font-bold text-[#0B2948] uppercase tracking-wider">
                      Notifikasi Kondisi & Lokasi
                    </h3>
                    <button
                      type="button"
                      onClick={() => setNotifOpen(false)}
                      aria-label="Tutup notifikasi"
                      className="text-slate-400 hover:text-slate-600"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="mt-3 space-y-2.5 text-xs">
                    {(summary?.rusakBeratCount ?? 0) > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setNotifOpen(false);
                          onSelectMenu('pemeliharaan');
                        }}
                        className="w-full text-left p-2.5 rounded-xl bg-red-50 border border-red-100 hover:bg-red-100/70 transition flex items-start gap-2.5 cursor-pointer"
                      >
                        <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                        <div>
                          <div className="font-bold text-red-800">
                            {summary?.rusakBeratCount} Aset Rusak Berat
                          </div>
                          <div className="text-red-700 mt-0.5">
                            Memerlukan penanganan pemeliharaan segera.
                          </div>
                        </div>
                      </button>
                    )}

                    {(summary?.totalTanpaKoordinat ?? 0) > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setNotifOpen(false);
                          onSelectMenu('kondisi');
                        }}
                        className="w-full text-left p-2.5 rounded-xl bg-amber-50 border border-amber-100 hover:bg-amber-100/70 transition flex items-start gap-2.5 cursor-pointer"
                      >
                        <MapPinOff className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                        <div>
                          <div className="font-bold text-amber-900">
                            {summary?.totalTanpaKoordinat} Aset Belum Memiliki Koordinat
                          </div>
                          <div className="text-amber-800 mt-0.5">
                            Lengkapi titik GPS agar tampil di Peta Web GIS.
                          </div>
                        </div>
                      </button>
                    )}

                    {alertCount === 0 && (
                      <p className="text-slate-500 py-3 text-center">
                        Tidak ada peringatan mendesak saat ini.
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* User Profile */}
            <div className="flex items-center gap-2.5 pl-2 border-l border-slate-200">
              <img
                src={
                  user.foto_profil ||
                  '/src/assets/images/avatar_dishub_officer_1797263964934.jpg'
                }
                alt={`Foto profil ${user.nama_lengkap}`}
                referrerPolicy="no-referrer"
                className="w-9 h-9 rounded-full object-cover border border-slate-200 shrink-0"
              />
              <div className="hidden sm:block text-left leading-tight">
                <div className="text-xs font-bold text-[#0B2948] max-w-[160px] truncate">
                  {user.nama_lengkap}
                </div>
                <div className="text-[11px] text-slate-500 max-w-[160px] truncate">
                  {user.jabatan || ROLE_LABELS[user.role]} · {ROLE_LABELS[user.role]}
                </div>
              </div>
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1600px] w-full mx-auto">{children}</main>
      </div>
    </div>
  );
};
