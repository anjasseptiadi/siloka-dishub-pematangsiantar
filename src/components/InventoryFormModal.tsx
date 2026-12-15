import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import {
  Camera,
  LocateFixed,
  Loader2,
  MapPin,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  InventarisItem,
  KategoriInventaris,
  KondisiFisik,
  StatusKewenangan,
  StatusOperasional,
} from '../types';
import {
  KECAMATAN_LIST,
  KONDISI_OPTIONS,
  PEMATANGSIANTAR_CENTER,
  validateCoordinates,
} from '../utils/silokaLogic';
import { apiFetch } from '../utils/api';

interface InventoryFormModalProps {
  initialItem: InventarisItem | null;
  categories: KategoriInventaris[];
  defaultPetugas: string;
  onClose: () => void;
  onSaved: () => void;
}

export const InventoryFormModal: React.FC<InventoryFormModalProps> = ({
  initialItem,
  categories,
  defaultPetugas,
  onClose,
  onSaved,
}) => {
  const isEdit = Boolean(initialItem);
  const defaultCat = initialItem
    ? categories.find((c) => c.id === initialItem.kategori_id) || categories[0]
    : categories[0];

  const [kodeAset, setKodeAset] = useState(initialItem?.kode_aset || '');
  const [namaAset, setNamaAset] = useState(initialItem?.nama_aset || '');
  const [kategoriId, setKategoriId] = useState<number>(defaultCat?.id || 1);
  const [subkategori, setSubkategori] = useState(initialItem?.subkategori || '');
  const [namaJalan, setNamaJalan] = useState(initialItem?.nama_jalan || '');
  const [namaPersimpangan, setNamaPersimpangan] = useState(
    initialItem?.nama_persimpangan || ''
  );
  const [kecamatan, setKecamatan] = useState(initialItem?.kecamatan || KECAMATAN_LIST[0]);
  const [kelurahan, setKelurahan] = useState(initialItem?.kelurahan || '');
  const [latitude, setLatitude] = useState(
    initialItem?.latitude !== null && initialItem?.latitude !== undefined
      ? String(initialItem.latitude)
      : ''
  );
  const [longitude, setLongitude] = useState(
    initialItem?.longitude !== null && initialItem?.longitude !== undefined
      ? String(initialItem.longitude)
      : ''
  );
  const [linePoints, setLinePoints] = useState<[number, number][]>(
    initialItem?.line_coordinates || []
  );
  const [jumlahUnit, setJumlahUnit] = useState(String(initialItem?.jumlah_unit ?? 1));
  const [satuan, setSatuan] = useState(initialItem?.satuan || 'Unit');
  const [tahunPemasangan, setTahunPemasangan] = useState(
    initialItem?.tahun_pemasangan ? String(initialItem.tahun_pemasangan) : String(new Date().getFullYear())
  );
  const [kondisiFisik, setKondisiFisik] = useState<KondisiFisik>(
    initialItem?.kondisi_fisik || 'Baik'
  );
  const [statusOperasional, setStatusOperasional] = useState<StatusOperasional>(
    initialItem?.status_operasional || 'Berfungsi'
  );
  const [statusKewenangan, setStatusKewenangan] = useState<StatusKewenangan>(
    initialItem?.status_kewenangan || 'Kota Pematangsiantar'
  );
  const [fotoUrl, setFotoUrl] = useState(initialItem?.foto_url || '');
  const [tanggalSurvei, setTanggalSurvei] = useState(
    initialItem?.tanggal_survei || new Date().toISOString().slice(0, 10)
  );
  const [tanggalPemeliharaan, setTanggalPemeliharaan] = useState(
    initialItem?.tanggal_pemeliharaan_terakhir || ''
  );
  const [namaPetugas, setNamaPetugas] = useState(
    initialItem?.nama_petugas || defaultPetugas
  );
  const [keterangan, setKeterangan] = useState(initialItem?.keterangan || '');
  const [catatanKondisi, setCatatanKondisi] = useState('');

  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);

  const pickerMapRef = useRef<HTMLDivElement | null>(null);
  const pickerInstanceRef = useRef<L.Map | null>(null);
  const pickerMarkerRef = useRef<L.Marker | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const selectedCategory = categories.find((c) => c.id === kategoriId);

  // Initialize small coordinate picker map
  useEffect(() => {
    if (!pickerMapRef.current || pickerInstanceRef.current) return;
    const initLat =
      initialItem?.latitude !== null && initialItem?.latitude !== undefined
        ? initialItem.latitude
        : PEMATANGSIANTAR_CENTER[0];
    const initLng =
      initialItem?.longitude !== null && initialItem?.longitude !== undefined
        ? initialItem.longitude
        : PEMATANGSIANTAR_CENTER[1];

    const map = L.map(pickerMapRef.current, {
      center: [initLat, initLng],
      zoom: 14,
    });
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap',
      maxZoom: 19,
    }).addTo(map);

    if (initialItem?.latitude != null && initialItem?.longitude != null) {
      pickerMarkerRef.current = L.marker([initialItem.latitude, initialItem.longitude]).addTo(map);
    }

    map.on('click', (e: L.LeafletMouseEvent) => {
      const lat = Number(e.latlng.lat.toFixed(6));
      const lng = Number(e.latlng.lng.toFixed(6));
      setLatitude(String(lat));
      setLongitude(String(lng));
      if (pickerMarkerRef.current) {
        pickerMarkerRef.current.setLatLng([lat, lng]);
      } else {
        pickerMarkerRef.current = L.marker([lat, lng]).addTo(map);
      }
    });

    pickerInstanceRef.current = map;
    window.setTimeout(() => map.invalidateSize(), 200);

    return () => {
      map.remove();
      pickerInstanceRef.current = null;
    };
  }, [initialItem]);

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  const handleUseGps = () => {
    if (!navigator.geolocation) {
      setError('Perangkat ini tidak mendukung GPS.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        setLatitude(String(lat));
        setLongitude(String(lng));
        if (pickerInstanceRef.current) {
          pickerInstanceRef.current.setView([lat, lng], 16);
          if (pickerMarkerRef.current) {
            pickerMarkerRef.current.setLatLng([lat, lng]);
          } else {
            pickerMarkerRef.current = L.marker([lat, lng]).addTo(pickerInstanceRef.current);
          }
        }
      },
      () => {
        setError('Gagal mengambil lokasi GPS. Pastikan izin lokasi diaktifkan atau klik pada peta.');
      }
    );
  };

  const handleFileUpload = async (file: File) => {
    setUploading(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append('photo', file);
      const res = await apiFetch<{ url: string }>('/api/upload/photo', {
        method: 'POST',
        body: fd,
      });
      setFotoUrl(res.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengunggah foto.');
    } finally {
      setUploading(false);
    }
  };

  const openCamera = async () => {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      setCameraOpen(true);
      window.setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      }, 100);
    } catch {
      setError('Tidak dapat mengakses kamera perangkat. Gunakan tombol unggah berkas foto.');
    }
  };

  const closeCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
  };

  const captureFromCamera = () => {
    if (!videoRef.current) return;
    const canvas = document.createElement('canvas');
    canvas.width = videoRef.current.videoWidth || 800;
    canvas.height = videoRef.current.videoHeight || 600;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      async (blob) => {
        closeCamera();
        if (blob) {
          const file = new File([blob], `kamera_${Date.now()}.jpg`, { type: 'image/jpeg' });
          await handleFileUpload(file);
        }
      },
      'image/jpeg',
      0.88
    );
  };

  const handleAddLineVertex = () => {
    const coord = validateCoordinates(latitude, longitude);
    if (coord.valid && coord.lat !== null && coord.lng !== null) {
      setLinePoints((prev) => [...prev, [coord.lat as number, coord.lng as number]]);
    } else {
      setError('Pilih titik koordinat pada peta terlebih dahulu untuk ditambahkan ke segmen garis.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const coord = validateCoordinates(latitude, longitude);
    if (!coord.valid) {
      setError(coord.error || 'Koordinat tidak valid.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        kode_aset: kodeAset.trim().toUpperCase(),
        nama_aset: namaAset.trim(),
        kategori_id: kategoriId,
        subkategori,
        nama_jalan: namaJalan.trim(),
        nama_persimpangan: namaPersimpangan.trim(),
        kecamatan,
        kelurahan: kelurahan.trim(),
        latitude: coord.lat,
        longitude: coord.lng,
        line_coordinates: selectedCategory?.supports_line ? linePoints : null,
        jumlah_unit: Number(jumlahUnit) || 1,
        satuan: satuan.trim() || 'Unit',
        tahun_pemasangan: tahunPemasangan ? Number(tahunPemasangan) : null,
        kondisi_fisik: kondisiFisik,
        status_operasional: statusOperasional,
        status_kewenangan: statusKewenangan,
        foto_url: fotoUrl,
        tanggal_survei: tanggalSurvei,
        tanggal_pemeliharaan_terakhir: tanggalPemeliharaan,
        nama_petugas: namaPetugas.trim(),
        keterangan: keterangan.trim(),
        catatan_kondisi: catatanKondisi.trim(),
      };

      if (isEdit && initialItem) {
        await apiFetch(`/api/inventaris/${initialItem.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      } else {
        await apiFetch('/api/inventaris', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan data inventaris.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isEdit ? 'Edit Data Inventaris' : 'Tambah Data Inventaris'}
      className="fixed inset-0 z-50 bg-[#0B2948]/55 flex items-center justify-center p-4 overflow-y-auto"
    >
      <div className="bg-white rounded-2xl max-w-4xl w-full shadow-2xl border border-slate-200 overflow-hidden my-6">
        <div className="px-6 py-4 bg-[#0B2948] text-white flex items-center justify-between">
          <h2 className="text-base font-bold">
            {isEdit ? `Edit Inventaris: ${initialItem?.kode_aset}` : 'Tambah Data Inventaris Baru'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup formulir inventaris"
            className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5 max-h-[82vh] overflow-y-auto">
          {error && (
            <div
              role="alert"
              className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs font-medium text-red-700"
            >
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-[#173B56] mb-1">Kode Aset *</label>
              <input
                type="text"
                value={kodeAset}
                onChange={(e) => setKodeAset(e.target.value)}
                placeholder="Contoh: APILL-SBR-005"
                className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs font-mono uppercase focus:outline-none focus:border-[#087BC1]"
                required
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-[#173B56] mb-1">Nama Aset *</label>
              <input
                type="text"
                value={namaAset}
                onChange={(e) => setNamaAset(e.target.value)}
                placeholder="Contoh: APILL Simpang Jl. Merdeka"
                className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-[#087BC1]"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-[#173B56] mb-1">Kategori *</label>
              <select
                value={kategoriId}
                onChange={(e) => {
                  setKategoriId(Number(e.target.value));
                  setSubkategori('');
                }}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs bg-white focus:outline-none focus:border-[#087BC1]"
              >
                {categories
                  .filter((c) => c.is_active)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nama}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-[#173B56] mb-1">Subkategori</label>
              {selectedCategory && selectedCategory.subkategori_list.length > 0 ? (
                <select
                  value={subkategori}
                  onChange={(e) => setSubkategori(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs bg-white focus:outline-none focus:border-[#087BC1]"
                >
                  <option value="">-- Pilih Subkategori --</option>
                  {selectedCategory.subkategori_list.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  value={subkategori}
                  onChange={(e) => setSubkategori(e.target.value)}
                  placeholder="Opsional"
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-[#087BC1]"
                />
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-[#173B56] mb-1">Nama Jalan *</label>
              <input
                type="text"
                value={namaJalan}
                onChange={(e) => setNamaJalan(e.target.value)}
                placeholder="Contoh: Jl. Merdeka"
                className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-[#087BC1]"
                required
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-[#173B56] mb-1">
                Nama Persimpangan / Titik Patokan
              </label>
              <input
                type="text"
                value={namaPersimpangan}
                onChange={(e) => setNamaPersimpangan(e.target.value)}
                placeholder="Contoh: Simpang Jl. Sutomo"
                className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-[#087BC1]"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-[#173B56] mb-1">Kecamatan *</label>
              <select
                value={kecamatan}
                onChange={(e) => setKecamatan(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs bg-white focus:outline-none focus:border-[#087BC1]"
              >
                {KECAMATAN_LIST.map((k) => (
                  <option key={k} value={k}>
                    {k}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-[#173B56] mb-1">Kelurahan</label>
              <input
                type="text"
                value={kelurahan}
                onChange={(e) => setKelurahan(e.target.value)}
                placeholder="Contoh: Proklamasi"
                className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-[#087BC1]"
              />
            </div>
          </div>

          {/* Interactive Coordinate Picker */}
          <div className="rounded-xl border border-slate-200 p-4 bg-[#FAFBFD] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-bold text-[#0B2948] flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-[#087BC1]" />
                <span>Titik Koordinat Lokasi (Klik peta atau gunakan GPS)</span>
              </div>
              <button
                type="button"
                onClick={handleUseGps}
                className="px-3 py-1.5 rounded-lg bg-[#EFF7FF] text-[#087BC1] text-xs font-semibold flex items-center gap-1.5 hover:bg-[#DCEBFB] cursor-pointer"
              >
                <LocateFixed className="w-3.5 h-3.5" />
                <span>Ambil Koordinat GPS</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Latitude
                </label>
                <input
                  type="text"
                  value={latitude}
                  onChange={(e) => setLatitude(e.target.value)}
                  placeholder="2.966000"
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Longitude
                </label>
                <input
                  type="text"
                  value={longitude}
                  onChange={(e) => setLongitude(e.target.value)}
                  placeholder="99.062000"
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-mono"
                />
              </div>
            </div>

            <div ref={pickerMapRef} className="w-full h-48 rounded-lg border border-slate-200 z-10" />

            {selectedCategory?.supports_line === 1 && (
              <div className="pt-2 border-t border-slate-200">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#0B2948]">
                    Geometri Garis ({linePoints.length} titik segmen)
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleAddLineVertex}
                      className="px-2.5 py-1 rounded-lg bg-[#087BC1] text-white text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Tambah Titik Garis</span>
                    </button>
                    {linePoints.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setLinePoints([])}
                        className="px-2.5 py-1 rounded-lg border border-red-200 text-red-600 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Reset</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-bold text-[#173B56] mb-1">Jumlah Unit</label>
              <input
                type="number"
                min={1}
                value={jumlahUnit}
                onChange={(e) => setJumlahUnit(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#173B56] mb-1">Satuan</label>
              <input
                type="text"
                value={satuan}
                onChange={(e) => setSatuan(e.target.value)}
                placeholder="Unit / Meter / Tiang"
                className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#173B56] mb-1">
                Tahun Pemasangan
              </label>
              <input
                type="number"
                min={1980}
                max={2035}
                value={tahunPemasangan}
                onChange={(e) => setTahunPemasangan(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#173B56] mb-1">Tanggal Survei</label>
              <input
                type="date"
                value={tanggalSurvei}
                onChange={(e) => setTanggalSurvei(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-[#173B56] mb-1">Kondisi Fisik</label>
              <select
                value={kondisiFisik}
                onChange={(e) => setKondisiFisik(e.target.value as KondisiFisik)}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs bg-white"
              >
                {KONDISI_OPTIONS.map((k) => (
                  <option key={k} value={k}>
                    {k}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-[#173B56] mb-1">
                Status Operasional
              </label>
              <select
                value={statusOperasional}
                onChange={(e) => setStatusOperasional(e.target.value as StatusOperasional)}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs bg-white"
              >
                <option value="Berfungsi">Berfungsi</option>
                <option value="Berfungsi Sebagian">Berfungsi Sebagian</option>
                <option value="Tidak Berfungsi">Tidak Berfungsi</option>
                <option value="Dalam Perbaikan">Dalam Perbaikan</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-[#173B56] mb-1">
                Status Kewenangan
              </label>
              <select
                value={statusKewenangan}
                onChange={(e) => setStatusKewenangan(e.target.value as StatusKewenangan)}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs bg-white"
              >
                <option value="Kota Pematangsiantar">Kota Pematangsiantar</option>
                <option value="Provinsi Sumatera Utara">Provinsi Sumatera Utara</option>
                <option value="Nasional / Kemenhub">Nasional / Kemenhub</option>
              </select>
            </div>
          </div>

          {/* Photo Documentation Upload or Camera */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
            <div>
              <label className="block text-xs font-bold text-[#173B56] mb-1">
                Foto Dokumentasi Lapangan
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <label className="px-3 py-2 rounded-xl border border-slate-200 bg-[#FAFBFD] hover:bg-[#EFF7FF] text-xs font-semibold text-[#173B56] flex items-center gap-1.5 cursor-pointer">
                  <Upload className="w-3.5 h-3.5 text-[#087BC1]" />
                  <span>{uploading ? 'Mengunggah...' : 'Unggah Foto'}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleFileUpload(f);
                    }}
                  />
                </label>

                <button
                  type="button"
                  onClick={openCamera}
                  className="px-3 py-2 rounded-xl border border-slate-200 bg-[#FAFBFD] hover:bg-[#EFF7FF] text-xs font-semibold text-[#173B56] flex items-center gap-1.5 cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5 text-[#087BC1]" />
                  <span>Ambil Foto Kamera</span>
                </button>
              </div>
              {fotoUrl && (
                <div className="mt-2 flex items-center gap-3">
                  <img
                    src={fotoUrl}
                    alt="Pratinjau foto aset"
                    className="w-20 h-14 object-cover rounded-lg border border-slate-200"
                  />
                  <button
                    type="button"
                    onClick={() => setFotoUrl('')}
                    className="text-xs text-red-600 hover:underline cursor-pointer"
                  >
                    Hapus foto
                  </button>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3">
              <div>
                <label className="block text-xs font-bold text-[#173B56] mb-1">
                  Nama Petugas Survei
                </label>
                <input
                  type="text"
                  value={namaPetugas}
                  onChange={(e) => setNamaPetugas(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#173B56] mb-1">
                  Pemeliharaan Terakhir (Opsional)
                </label>
                <input
                  type="date"
                  value={tanggalPemeliharaan}
                  onChange={(e) => setTanggalPemeliharaan(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs"
                />
              </div>
            </div>
          </div>

          {cameraOpen && (
            <div className="rounded-xl border border-slate-200 p-4 bg-slate-900 text-white space-y-3">
              <video ref={videoRef} autoPlay playsInline className="w-full max-h-64 rounded-lg" />
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={closeCamera}
                  className="px-3 py-1.5 rounded-lg bg-white/15 text-xs font-semibold cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={captureFromCamera}
                  className="px-4 py-1.5 rounded-lg bg-[#087BC1] text-xs font-semibold cursor-pointer"
                >
                  Jepret & Simpan Foto
                </button>
              </div>
            </div>
          )}

          {isEdit && (
            <div>
              <label className="block text-xs font-bold text-[#173B56] mb-1">
                Catatan Perubahan Kondisi (Jika kondisi diubah)
              </label>
              <input
                type="text"
                value={catatanKondisi}
                onChange={(e) => setCatatanKondisi(e.target.value)}
                placeholder="Alasan pembaruan kondisi aset..."
                className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-[#173B56] mb-1">
              Keterangan Tambahan
            </label>
            <textarea
              rows={2}
              value={keterangan}
              onChange={(e) => setKeterangan(e.target.value)}
              placeholder="Catatan teknis atau spesifikasi aset..."
              className="w-full p-3 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-[#087BC1]"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-xl bg-[#0B2948] text-white text-xs font-semibold hover:bg-[#087BC1] flex items-center gap-2 cursor-pointer disabled:opacity-60"
            >
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{isEdit ? 'Simpan Perubahan' : 'Simpan Inventaris'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
