import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { MarkerClusterGroup } from 'leaflet.markercluster';
import {
  Crosshair,
  LocateFixed,
  Maximize2,
  Minimize2,
  Navigation,
  RotateCcw,
  Search,
  Layers,
} from 'lucide-react';
import type { InventarisItem, KategoriInventaris, KondisiFisik, UserRole } from '../types';
import {
  calculateDistanceKm,
  canEditInventory,
  getConditionColor,
  KECAMATAN_LIST,
  KONDISI_OPTIONS,
  PEMATANGSIANTAR_CENTER,
} from '../utils/silokaLogic';

interface LeafletMapProps {
  items: InventarisItem[];
  categories: KategoriInventaris[];
  userRole: UserRole;
  compact?: boolean;
  focusAssetId?: number | null;
  pickMode?: boolean;
  pickedCoords?: { lat: number; lng: number } | null;
  onPickCoords?: (lat: number, lng: number) => void;
  onViewDetail?: (item: InventarisItem) => void;
  onEditItem?: (item: InventarisItem) => void;
}

function getCategoryGlyphSvg(kategori: string): string {
  const k = kategori.toLowerCase();
  if (k.includes('traffic light') || k.includes('apill')) {
    return `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="white" stroke-width="2.2"><rect x="7" y="2" width="10" height="20" rx="3"/><circle cx="12" cy="7" r="1.5" fill="white"/><circle cx="12" cy="12" r="1.5" fill="white"/><circle cx="12" cy="17" r="1.5" fill="white"/></svg>`;
  }
  if (k.includes('warning light')) {
    return `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="white" stroke-width="2.2"><path d="M12 3L3 20h18L12 3z"/><path d="M12 10v4"/><circle cx="12" cy="17" r="0.8" fill="white"/></svg>`;
  }
  if (k.includes('rambu')) {
    return `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="white" stroke-width="2.2"><path d="M12 3v18"/><path d="M5 6h11l3 3-3 3H5z"/></svg>`;
  }
  if (k.includes('halte')) {
    return `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="white" stroke-width="2.2"><rect x="4" y="5" width="16" height="11" rx="2"/><path d="M4 11h16"/><circle cx="8" cy="19" r="1.5" fill="white"/><circle cx="16" cy="19" r="1.5" fill="white"/></svg>`;
  }
  if (k.includes('penerangan') || k.includes('apj')) {
    return `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="white" stroke-width="2.2"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.7.6 1 1.3 1 2.5h6c0-1.2.3-1.9 1-2.5A6 6 0 0 0 12 3z"/></svg>`;
  }
  if (k.includes('marka') || k.includes('guardrail')) {
    return `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="white" stroke-width="2.4"><path d="M4 17L10 7l4 6 6-8"/></svg>`;
  }
  return `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="white" stroke-width="2.2"><path d="M12 21s-6-5.3-6-10a6 6 0 1 1 12 0c0 4.7-6 10-6 10z"/><circle cx="12" cy="11" r="2" fill="white"/></svg>`;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export const LeafletMap: React.FC<LeafletMapProps> = ({
  items,
  categories,
  userRole,
  compact = false,
  focusAssetId = null,
  pickMode = false,
  pickedCoords = null,
  onPickCoords,
  onViewDetail,
  onEditItem,
}) => {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const userMarkerRef = useRef<L.Marker | null>(null);
  const pickMarkerRef = useRef<L.Marker | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [filterKategori, setFilterKategori] = useState('');
  const [filterKondisi, setFilterKondisi] = useState('');
  const [filterKecamatan, setFilterKecamatan] = useState('');
  const [clusterEnabled, setClusterEnabled] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [pickingActive, setPickingActive] = useState(pickMode);
  const [gpsLocation, setGpsLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [gpsStatus, setGpsStatus] = useState<string | null>(null);

  const onViewDetailRef = useRef(onViewDetail);
  const onEditItemRef = useRef(onEditItem);
  const onPickCoordsRef = useRef(onPickCoords);
  onViewDetailRef.current = onViewDetail;
  onEditItemRef.current = onEditItem;
  onPickCoordsRef.current = onPickCoords;

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (item.is_archived) return false;
      if (filterKategori && item.kategori_nama !== filterKategori) return false;
      if (filterKondisi && item.kondisi_fisik !== filterKondisi) return false;
      if (filterKecamatan && item.kecamatan !== filterKecamatan) return false;
      if (q) {
        const hay =
          `${item.kode_aset} ${item.nama_aset} ${item.nama_jalan} ${item.kecamatan}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, searchQuery, filterKategori, filterKondisi, filterKecamatan]);

  const nearestAssets = useMemo(() => {
    if (!gpsLocation) return [];
    return filteredItems
      .filter((i) => i.latitude !== null && i.longitude !== null)
      .map((i) => ({
        item: i,
        distanceKm: calculateDistanceKm(
          gpsLocation.lat,
          gpsLocation.lng,
          i.latitude as number,
          i.longitude as number
        ),
      }))
      .sort((a, b) => a.distanceKm - b.distanceKm)
      .slice(0, 5);
  }, [filteredItems, gpsLocation]);

  // Initialize Leaflet map once
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: PEMATANGSIANTAR_CENTER,
      zoom: compact ? 13 : 14,
      zoomControl: false,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    L.control.zoom({ position: 'bottomright' }).addTo(map);

    mapInstanceRef.current = map;

    const resizeTimer = window.setTimeout(() => map.invalidateSize(), 200);

    return () => {
      window.clearTimeout(resizeTimer);
      map.remove();
      mapInstanceRef.current = null;
    };
  }, [compact]);

  // Handle map click in coordinate pick mode
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    const handler = (e: L.LeafletMouseEvent) => {
      if (!pickingActive) return;
      const lat = Number(e.latlng.lat.toFixed(6));
      const lng = Number(e.latlng.lng.toFixed(6));

      if (pickMarkerRef.current) {
        pickMarkerRef.current.setLatLng([lat, lng]);
      } else {
        pickMarkerRef.current = L.marker([lat, lng], {
          icon: L.divIcon({
            className: '',
            html: `<div style="width:24px;height:24px;border-radius:999px;background:#087BC1;border:3px solid #FFFFFF;box-shadow:0 3px 10px rgba(0,0,0,0.35)"></div>`,
            iconSize: [24, 24],
            iconAnchor: [12, 12],
          }),
        }).addTo(map);
      }
      onPickCoordsRef.current?.(lat, lng);
    };

    map.on('click', handler);
    map.getContainer().style.cursor = pickingActive ? 'crosshair' : '';
    return () => {
      map.off('click', handler);
      map.getContainer().style.cursor = '';
    };
  }, [pickingActive]);

  // Render picked coordinates marker when provided externally
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !pickedCoords) return;
    if (pickMarkerRef.current) {
      pickMarkerRef.current.setLatLng([pickedCoords.lat, pickedCoords.lng]);
    } else {
      pickMarkerRef.current = L.marker([pickedCoords.lat, pickedCoords.lng], {
        icon: L.divIcon({
          className: '',
          html: `<div style="width:24px;height:24px;border-radius:999px;background:#087BC1;border:3px solid #FFFFFF;box-shadow:0 3px 10px rgba(0,0,0,0.35)"></div>`,
          iconSize: [24, 24],
          iconAnchor: [12, 12],
        }),
      }).addTo(map);
    }
    map.setView([pickedCoords.lat, pickedCoords.lng], Math.max(map.getZoom(), 15));
  }, [pickedCoords]);

  // Render markers and polylines whenever filtered items or clustering change
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (layerGroupRef.current) {
      map.removeLayer(layerGroupRef.current);
      layerGroupRef.current = null;
    }

    const canEdit = canEditInventory(userRole);
    const group: L.LayerGroup = clusterEnabled
      ? (new MarkerClusterGroup({
          maxClusterRadius: 45,
          iconCreateFunction: (cluster: { getChildCount: () => number }) =>
            L.divIcon({
              html: `<div>${cluster.getChildCount()}</div>`,
              className: 'siloka-cluster-icon',
              iconSize: L.point(38, 38),
            }),
        }) as unknown as L.LayerGroup)
      : L.layerGroup();

    const lineOverlayGroup = L.layerGroup();

    const markerMap = new Map<number, L.Marker>();

    for (const item of filteredItems) {
      const cond = getConditionColor(item.kondisi_fisik);

      // Line geometry for Marka Jalan / Guardrail
      if (item.line_coordinates && item.line_coordinates.length >= 2) {
        const poly = L.polyline(item.line_coordinates, {
          color: cond.hex,
          weight: 5,
          opacity: 0.88,
          dashArray: item.kategori_nama.toLowerCase().includes('marka') ? '8 6' : undefined,
        });
        poly.bindTooltip(`${item.kode_aset} · ${item.nama_aset}`);
        poly.addTo(lineOverlayGroup);
      }

      if (item.latitude === null || item.longitude === null) continue;

      const markerIcon = L.divIcon({
        className: '',
        html: `<div style="width:32px;height:32px;border-radius:999px;background:${cond.hex};border:2.5px solid #FFFFFF;box-shadow:0 3px 10px rgba(11,41,72,0.35);display:flex;align-items:center;justify-content:center;">${getCategoryGlyphSvg(
          item.kategori_nama
        )}</div>`,
        iconSize: [32, 32],
        iconAnchor: [16, 16],
        popupAnchor: [0, -14],
      });

      const marker = L.marker([item.latitude, item.longitude], { icon: markerIcon });

      const photoHtml = item.foto_url
        ? `<img src="${escapeHtml(item.foto_url)}" alt="${escapeHtml(item.nama_aset)}" style="width:100%;height:112px;object-fit:cover;display:block;border-bottom:1px solid #E2E8F0;" />`
        : `<div style="width:100%;height:68px;background:linear-gradient(135deg,#EFF7FF,#DCEBFB);display:flex;align-items:center;justify-content:center;color:#087BC1;font-size:11px;font-weight:700;border-bottom:1px solid #E2E8F0;">${escapeHtml(
            item.kategori_nama
          )}</div>`;

      const popupEl = document.createElement('div');
      popupEl.innerHTML = `
        <div>
          ${photoHtml}
          <div style="padding:12px;">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
              <span style="font-family:monospace;font-size:11px;font-weight:700;color:#087BC1;">${escapeHtml(
                item.kode_aset
              )}</span>
              <span style="font-size:11px;font-weight:700;color:${cond.hex};">${escapeHtml(
                item.kondisi_fisik
              )}</span>
            </div>
            <div style="margin-top:4px;font-size:13px;font-weight:700;color:#0B2948;line-height:1.3;">${escapeHtml(
              item.nama_aset
            )}</div>
            <div style="margin-top:6px;font-size:11.5px;color:#475569;line-height:1.4;">
              <div><strong>Jalan:</strong> ${escapeHtml(item.nama_jalan)}</div>
              <div><strong>Kecamatan:</strong> ${escapeHtml(item.kecamatan)}</div>
              <div style="font-family:monospace;font-size:10.5px;color:#64748B;margin-top:2px;">${item.latitude.toFixed(
                6
              )}, ${item.longitude.toFixed(6)}</div>
            </div>
            <div style="margin-top:10px;display:flex;flex-wrap:wrap;gap:6px;">
              <button type="button" data-action="detail" style="flex:1;padding:6px 8px;border-radius:8px;background:#0B2948;color:#FFFFFF;font-size:11px;font-weight:600;border:none;cursor:pointer;">Lihat Detail</button>
              <a href="https://www.google.com/maps?q=${item.latitude},${item.longitude}" target="_blank" rel="noopener noreferrer" style="padding:6px 8px;border-radius:8px;background:#EFF7FF;color:#087BC1;font-size:11px;font-weight:600;text-decoration:none;">Google Maps</a>
              ${
                canEdit
                  ? `<button type="button" data-action="edit" style="padding:6px 8px;border-radius:8px;background:#F1F5F9;color:#173B56;font-size:11px;font-weight:600;border:none;cursor:pointer;">Edit</button>`
                  : ''
              }
            </div>
          </div>
        </div>
      `;

      popupEl.querySelector('[data-action="detail"]')?.addEventListener('click', () => {
        onViewDetailRef.current?.(item);
      });
      popupEl.querySelector('[data-action="edit"]')?.addEventListener('click', () => {
        onEditItemRef.current?.(item);
      });

      marker.bindPopup(popupEl);
      marker.addTo(group);
      markerMap.set(item.id, marker);
    }

    const combined = L.layerGroup([group, lineOverlayGroup]).addTo(map);
    layerGroupRef.current = combined;

    if (focusAssetId && markerMap.has(focusAssetId)) {
      const m = markerMap.get(focusAssetId)!;
      map.setView(m.getLatLng(), 16);
      window.setTimeout(() => m.openPopup(), 250);
    }
  }, [filteredItems, clusterEnabled, userRole, focusAssetId]);

  const handleLocateGps = () => {
    if (!navigator.geolocation) {
      setGpsStatus('Browser tidak mendukung geolokasi GPS.');
      return;
    }
    setGpsStatus('Mengambil lokasi GPS...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        setGpsLocation({ lat, lng });
        setGpsStatus(`Lokasi terdeteksi: ${lat}, ${lng}`);
        const map = mapInstanceRef.current;
        if (map) {
          map.setView([lat, lng], 15);
          if (userMarkerRef.current) {
            userMarkerRef.current.setLatLng([lat, lng]);
          } else {
            userMarkerRef.current = L.marker([lat, lng], {
              icon: L.divIcon({
                className: '',
                html: `<div style="width:18px;height:18px;border-radius:999px;background:#16A4D8;border:3px solid #FFFFFF;box-shadow:0 0 0 6px rgba(22,164,216,0.28)"></div>`,
                iconSize: [18, 18],
                iconAnchor: [9, 9],
              }),
            })
              .bindPopup('<div style="padding:8px 12px;font-size:12px;font-weight:700;">Lokasi Anda Saat Ini</div>')
              .addTo(map);
          }
        }
      },
      () => {
        // Fallback center if permission denied in headless/restricted environment
        setGpsLocation({
          lat: PEMATANGSIANTAR_CENTER[0],
          lng: PEMATANGSIANTAR_CENTER[1],
        });
        setGpsStatus('Izin GPS tidak aktif — menggunakan titik pusat Kota Pematangsiantar.');
      },
      { enableHighAccuracy: true, timeout: 6000 }
    );
  };

  const handleResetCenter = () => {
    mapInstanceRef.current?.setView(PEMATANGSIANTAR_CENTER, 14);
  };

  const toggleFullscreen = () => {
    setIsFullscreen((prev) => {
      const next = !prev;
      window.setTimeout(() => mapInstanceRef.current?.invalidateSize(), 150);
      return next;
    });
  };

  return (
    <div
      ref={wrapperRef}
      className={`bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col ${
        isFullscreen ? 'fixed inset-3 z-50 shadow-2xl' : ''
      }`}
    >
      {/* Map Controls Toolbar */}
      {!compact && (
        <div className="p-3.5 border-b border-slate-200 bg-white flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[260px]">
            <div className="relative flex-1 min-w-[180px] max-w-xs">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                aria-label="Cari lokasi atau kode aset di peta"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari kode aset, jalan..."
                className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-200 text-xs text-[#0B2948] focus:outline-none focus:border-[#087BC1]"
              />
            </div>

            <select
              aria-label="Filter kategori peta"
              value={filterKategori}
              onChange={(e) => setFilterKategori(e.target.value)}
              className="h-9 px-2.5 rounded-lg border border-slate-200 text-xs text-[#173B56] bg-white max-w-[165px]"
            >
              <option value="">Semua Kategori</option>
              {categories.map((c) => (
                <option key={c.id} value={c.nama}>
                  {c.nama}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter kondisi peta"
              value={filterKondisi}
              onChange={(e) => setFilterKondisi(e.target.value)}
              className="h-9 px-2.5 rounded-lg border border-slate-200 text-xs text-[#173B56] bg-white max-w-[150px]"
            >
              <option value="">Semua Kondisi</option>
              {KONDISI_OPTIONS.map((k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter kecamatan peta"
              value={filterKecamatan}
              onChange={(e) => setFilterKecamatan(e.target.value)}
              className="h-9 px-2.5 rounded-lg border border-slate-200 text-xs text-[#173B56] bg-white max-w-[160px]"
            >
              <option value="">Semua Kecamatan</option>
              {KECAMATAN_LIST.map((kec) => (
                <option key={kec} value={kec}>
                  {kec}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setClusterEnabled((v) => !v)}
              className={`h-9 px-3 rounded-lg border text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap ${
                clusterEnabled
                  ? 'bg-[#EFF7FF] border-[#087BC1]/40 text-[#087BC1]'
                  : 'bg-white border-slate-200 text-slate-600'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Cluster</span>
            </button>

            <button
              type="button"
              onClick={handleLocateGps}
              className="h-9 px-3 rounded-lg border border-slate-200 text-xs font-semibold text-[#173B56] hover:bg-[#EFF7FF] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <LocateFixed className="w-3.5 h-3.5 text-[#087BC1]" />
              <span>Lokasi Saya</span>
            </button>

            {onPickCoords && (
              <button
                type="button"
                onClick={() => setPickingActive((v) => !v)}
                className={`h-9 px-3 rounded-lg border text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                  pickingActive
                    ? 'bg-[#087BC1] border-[#087BC1] text-white'
                    : 'bg-white border-slate-200 text-[#173B56] hover:bg-[#EFF7FF]'
                }`}
              >
                <Crosshair className="w-3.5 h-3.5" />
                <span>{pickingActive ? 'Klik Peta Aktif' : 'Pilih Titik'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleResetCenter}
              title="Kembali ke pusat Kota Pematangsiantar"
              className="h-9 px-3 rounded-lg border border-slate-200 text-xs font-semibold text-[#173B56] hover:bg-slate-50 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Pusat Siantar</span>
            </button>

            <button
              type="button"
              onClick={toggleFullscreen}
              aria-label={isFullscreen ? 'Keluar layar penuh peta' : 'Peta layar penuh'}
              className="h-9 w-9 rounded-lg border border-slate-200 flex items-center justify-center text-[#173B56] hover:bg-slate-50 cursor-pointer"
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
          </div>
        </div>
      )}

      {/* Map Canvas + Floating Legend */}
      <div className={`relative w-full ${isFullscreen ? 'flex-1' : compact ? 'h-[320px]' : 'h-[540px]'}`}>
        <div
          ref={mapContainerRef}
          data-testid="siloka-leaflet-map"
          className="w-full h-full z-10"
        />

        {/* Legend Overlay */}
        <div className="absolute bottom-3 left-3 z-[400] bg-white/95 backdrop-blur-sm border border-slate-200 rounded-xl px-3.5 py-2.5 shadow-md text-[11px] min-w-[280px]">
          <div className="font-bold text-[#0B2948] mb-1.5">Legenda Kondisi Aset</div>
          <div className="grid grid-cols-2 gap-x-4 gap-y-1">
            {(
              [
                'Baik',
                'Rusak Ringan',
                'Rusak Sedang',
                'Rusak Berat',
                'Belum Terverifikasi',
              ] as KondisiFisik[]
            ).map((k) => {
              const c = getConditionColor(k);
              return (
                <div key={k} className="flex items-center gap-1.5 whitespace-nowrap">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0 border border-white shadow-xs"
                    style={{ backgroundColor: c.hex }}
                  />
                  <span className="text-slate-700">{c.label}</span>
                </div>
              );
            })}
          </div>
          <div className="mt-1.5 pt-1.5 border-t border-slate-100 text-[10px] text-slate-500 flex items-center justify-between gap-3">
            <span>Menampilkan {filteredItems.filter((i) => i.latitude !== null).length} titik</span>
            <span>Garis: Marka / Guardrail</span>
          </div>
        </div>

        {/* Nearest Assets Drawer when GPS active */}
        {!compact && gpsLocation && (
          <div className="absolute top-3 right-3 z-[400] w-68 bg-white/95 backdrop-blur-sm border border-slate-200 rounded-xl p-3 shadow-lg text-xs">
            <div className="flex items-center justify-between mb-1.5">
              <span className="font-bold text-[#0B2948] flex items-center gap-1.5">
                <Navigation className="w-3.5 h-3.5 text-[#087BC1]" />
                Aset Terdekat
              </span>
              <button
                type="button"
                onClick={() => setGpsLocation(null)}
                className="text-[11px] text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                Tutup
              </button>
            </div>
            {gpsStatus && <p className="text-[10.5px] text-slate-500 mb-2">{gpsStatus}</p>}
            <div className="space-y-1.5 max-h-48 overflow-y-auto">
              {nearestAssets.map(({ item, distanceKm }) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (item.latitude && item.longitude) {
                      mapInstanceRef.current?.setView([item.latitude, item.longitude], 17);
                    }
                    onViewDetail?.(item);
                  }}
                  className="w-full text-left p-2 rounded-lg bg-[#F8FBFF] hover:bg-[#EFF7FF] border border-slate-100 transition cursor-pointer"
                >
                  <div className="flex items-center justify-between font-semibold text-[#0B2948]">
                    <span className="font-mono text-[10.5px] text-[#087BC1]">
                      {item.kode_aset}
                    </span>
                    <span className="tabular-nums text-[10.5px] text-slate-600">
                      {distanceKm.toFixed(2)} km
                    </span>
                  </div>
                  <div className="truncate text-[11px] text-slate-700 mt-0.5">
                    {item.nama_aset}
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
