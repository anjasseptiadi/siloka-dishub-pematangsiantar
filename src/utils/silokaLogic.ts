import type {
  InventarisItem,
  KondisiFisik,
  PemeliharaanItem,
  UserRole,
} from '../types';

export const PEMATANGSIANTAR_CENTER: [number, number] = [2.966, 99.062];

export const KECAMATAN_LIST = [
  'Siantar Barat',
  'Siantar Timur',
  'Siantar Utara',
  'Siantar Selatan',
  'Siantar Marihat',
  'Siantar Marimbun',
  'Siantar Martoba',
  'Siantar Sitalasari',
] as const;

export const KONDISI_OPTIONS: KondisiFisik[] = [
  'Baik',
  'Rusak Ringan',
  'Rusak Sedang',
  'Rusak Berat',
  'Belum Terverifikasi',
];

export const ROLE_LABELS: Record<UserRole, string> = {
  super_admin: 'Super Admin',
  admin_operator: 'Admin / Operator',
  viewer: 'Viewer / Pimpinan',
};

export interface CoordinateValidationResult {
  valid: boolean;
  inSiantarBounds: boolean;
  lat: number | null;
  lng: number | null;
  error?: string;
  warning?: string;
}

/**
 * Validates WGS84 latitude & longitude and checks whether coordinates sit
 * inside Kota Pematangsiantar administrative envelope.
 */
export function validateCoordinates(
  rawLat: unknown,
  rawLng: unknown
): CoordinateValidationResult {
  const latEmpty = rawLat === null || rawLat === undefined || String(rawLat).trim() === '';
  const lngEmpty = rawLng === null || rawLng === undefined || String(rawLng).trim() === '';

  if (latEmpty && lngEmpty) {
    return {
      valid: true,
      inSiantarBounds: false,
      lat: null,
      lng: null,
      warning: 'Koordinat belum diisi (akan ditandai sebagai aset tanpa koordinat).',
    };
  }

  if (latEmpty || lngEmpty) {
    return {
      valid: false,
      inSiantarBounds: false,
      lat: null,
      lng: null,
      error: 'Latitude dan Longitude harus diisi berpasangan.',
    };
  }

  const lat = Number(String(rawLat).replace(',', '.').trim());
  const lng = Number(String(rawLng).replace(',', '.').trim());

  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return {
      valid: false,
      inSiantarBounds: false,
      lat: null,
      lng: null,
      error: 'Format koordinat tidak valid (harus berupa angka desimal).',
    };
  }

  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    return {
      valid: false,
      inSiantarBounds: false,
      lat: null,
      lng: null,
      error: 'Nilai koordinat di luar rentang geografis bumi (-90..90, -180..180).',
    };
  }

  // Kota Pematangsiantar bounding box (+ small margin)
  const inSiantarBounds = lat >= 2.86 && lat <= 3.07 && lng >= 98.96 && lng <= 99.16;

  return {
    valid: true,
    inSiantarBounds,
    lat: Number(lat.toFixed(6)),
    lng: Number(lng.toFixed(6)),
    warning: inSiantarBounds
      ? undefined
      : 'Koordinat berada di luar batas wilayah Kota Pematangsiantar.',
  };
}

/**
 * Haversine distance in kilometers between two GPS coordinates.
 */
export function calculateDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((R * c).toFixed(3));
}

export function getConditionColor(kondisi: KondisiFisik): {
  hex: string;
  bgClass: string;
  textClass: string;
  borderClass: string;
  label: string;
} {
  switch (kondisi) {
    case 'Baik':
      return {
        hex: '#16A34A',
        bgClass: 'bg-emerald-50',
        textClass: 'text-emerald-700',
        borderClass: 'border-emerald-200',
        label: 'Baik',
      };
    case 'Rusak Ringan':
      return {
        hex: '#EAB308',
        bgClass: 'bg-amber-50',
        textClass: 'text-amber-800',
        borderClass: 'border-amber-200',
        label: 'Rusak Ringan',
      };
    case 'Rusak Sedang':
      return {
        hex: '#F97316',
        bgClass: 'bg-orange-50',
        textClass: 'text-orange-800',
        borderClass: 'border-orange-200',
        label: 'Rusak Sedang',
      };
    case 'Rusak Berat':
      return {
        hex: '#DC2626',
        bgClass: 'bg-red-50',
        textClass: 'text-red-700',
        borderClass: 'border-red-200',
        label: 'Rusak Berat',
      };
    default:
      return {
        hex: '#64748B',
        bgClass: 'bg-slate-100',
        textClass: 'text-slate-700',
        borderClass: 'border-slate-200',
        label: 'Belum Terverifikasi',
      };
  }
}

export interface ImportRowValidation {
  rowIndex: number;
  kode_aset: string;
  nama_aset: string;
  isDuplicate: boolean;
  valid: boolean;
  errors: string[];
  warnings: string[];
  normalized: Record<string, unknown>;
}

const VALID_KONDISI_MAP = new Map<string, KondisiFisik>([
  ['baik', 'Baik'],
  ['rusak ringan', 'Rusak Ringan'],
  ['rusak sedang', 'Rusak Sedang'],
  ['rusak berat', 'Rusak Berat'],
  ['belum terverifikasi', 'Belum Terverifikasi'],
]);

export function normalizeKondisi(input: unknown): KondisiFisik {
  const key = String(input ?? '').trim().toLowerCase();
  return VALID_KONDISI_MAP.get(key) ?? 'Belum Terverifikasi';
}

export function validateImportRows(
  rows: Record<string, unknown>[],
  mapping: Record<string, string>,
  existingCodes: Set<string>,
  duplicateMode: 'skip' | 'update' | 'error'
): {
  validRows: ImportRowValidation[];
  failedRows: ImportRowValidation[];
} {
  const validRows: ImportRowValidation[] = [];
  const failedRows: ImportRowValidation[] = [];
  const seenInFile = new Set<string>();

  rows.forEach((row, idx) => {
    const rowIndex = idx + 2; // Excel row assuming header on row 1
    const getVal = (field: string): string => {
      const col = mapping[field];
      if (!col) return '';
      const v = row[col];
      return v === undefined || v === null ? '' : String(v).trim();
    };

    const kode_aset = getVal('kode_aset');
    const nama_aset = getVal('nama_aset');
    const kategori_nama = getVal('kategori_nama');
    const nama_jalan = getVal('nama_jalan');
    const kecamatan = getVal('kecamatan');
    const rawLat = getVal('latitude');
    const rawLng = getVal('longitude');

    const errors: string[] = [];
    const warnings: string[] = [];

    if (!kode_aset) errors.push('Kode aset kosong');
    if (!nama_aset) errors.push('Nama aset kosong');
    if (!kategori_nama) errors.push('Kategori kosong');
    if (!nama_jalan) errors.push('Nama jalan kosong');
    if (!kecamatan) errors.push('Kecamatan kosong');

    const coord = validateCoordinates(rawLat, rawLng);
    if (!coord.valid && coord.error) {
      errors.push(coord.error);
    } else if (coord.warning) {
      warnings.push(coord.warning);
    }

    const codeUpper = kode_aset.toUpperCase();
    const isDuplicateInFile = codeUpper !== '' && seenInFile.has(codeUpper);
    if (codeUpper) seenInFile.add(codeUpper);

    if (isDuplicateInFile) {
      errors.push(`Kode aset "${kode_aset}" duplikat di dalam file`);
    }

    const isDuplicate = codeUpper !== '' && existingCodes.has(codeUpper);
    if (isDuplicate && duplicateMode === 'error') {
      errors.push(`Kode aset "${kode_aset}" sudah terdaftar di database`);
    } else if (isDuplicate && duplicateMode === 'skip') {
      errors.push(`Kode aset "${kode_aset}" sudah ada (dilewati)`);
    } else if (isDuplicate && duplicateMode === 'update') {
      warnings.push(`Kode aset "${kode_aset}" akan memperbarui data yang ada`);
    }

    const tahunRaw = getVal('tahun_pemasangan');
    const tahunParsed = tahunRaw ? Number(tahunRaw) : null;
    if (tahunRaw && (!Number.isInteger(tahunParsed) || (tahunParsed as number) < 1970 || (tahunParsed as number) > 2035)) {
      errors.push('Tahun pemasangan tidak valid');
    }

    const jumlahRaw = getVal('jumlah_unit');
    const jumlahParsed = jumlahRaw ? Number(jumlahRaw) : 1;
    if (jumlahRaw && (!Number.isFinite(jumlahParsed) || jumlahParsed <= 0)) {
      errors.push('Jumlah unit harus lebih dari 0');
    }

    const item: ImportRowValidation = {
      rowIndex,
      kode_aset,
      nama_aset,
      isDuplicate,
      valid: errors.length === 0,
      errors,
      warnings,
      normalized: {
        kode_aset,
        nama_aset,
        kategori_nama,
        subkategori: getVal('subkategori'),
        nama_jalan,
        nama_persimpangan: getVal('nama_persimpangan'),
        kecamatan,
        kelurahan: getVal('kelurahan'),
        latitude: coord.lat,
        longitude: coord.lng,
        jumlah_unit: jumlahParsed,
        satuan: getVal('satuan') || 'Unit',
        tahun_pemasangan: tahunParsed,
        kondisi_fisik: normalizeKondisi(getVal('kondisi_fisik')),
        status_operasional: getVal('status_operasional') || 'Berfungsi',
        status_kewenangan: getVal('status_kewenangan') || 'Kota Pematangsiantar',
        tanggal_survei: getVal('tanggal_survei') || new Date().toISOString().slice(0, 10),
        nama_petugas: getVal('nama_petugas') || 'Tim Survei Dishub',
        keterangan: getVal('keterangan'),
      },
    };

    if (item.valid) {
      validRows.push(item);
    } else {
      failedRows.push(item);
    }
  });

  return { validRows, failedRows };
}

export function computeInventoryMetrics(
  items: InventarisItem[],
  maintenanceList: PemeliharaanItem[]
) {
  const active = items.filter((i) => !i.is_archived);
  const totalInventaris = active.length;
  const totalTrafficLight = active.filter((i) =>
    i.kategori_nama.toLowerCase().includes('traffic light')
  ).length;
  const totalWarningLight = active.filter((i) =>
    i.kategori_nama.toLowerCase().includes('warning light')
  ).length;
  const totalRambu = active.filter((i) =>
    i.kategori_nama.toLowerCase().includes('rambu')
  ).length;
  const totalMarka = active.filter((i) =>
    i.kategori_nama.toLowerCase().includes('marka')
  ).length;

  const totalBaik = active.filter((i) => i.kondisi_fisik === 'Baik').length;
  const totalRusak = active.filter(
    (i) =>
      i.kondisi_fisik === 'Rusak Ringan' ||
      i.kondisi_fisik === 'Rusak Sedang' ||
      i.kondisi_fisik === 'Rusak Berat'
  ).length;

  const openMaintenanceAssetIds = new Set(
    maintenanceList
      .filter((m) => m.status_penanganan !== 'Selesai' && m.inventaris_id !== null)
      .map((m) => m.inventaris_id)
  );

  const totalPerluPemeliharaan = active.filter(
    (i) =>
      i.kondisi_fisik === 'Rusak Sedang' ||
      i.kondisi_fisik === 'Rusak Berat' ||
      openMaintenanceAssetIds.has(i.id)
  ).length;

  const totalTanpaKoordinat = active.filter(
    (i) => i.latitude === null || i.longitude === null
  ).length;

  return {
    totalInventaris,
    totalTrafficLight,
    totalWarningLight,
    totalRambu,
    totalMarka,
    totalBaik,
    totalRusak,
    totalPerluPemeliharaan,
    totalTanpaKoordinat,
  };
}

export function formatWibDateTime(dateInput?: string | Date | null): string {
  const d = dateInput ? new Date(dateInput) : new Date();
  if (Number.isNaN(d.getTime())) return '-';
  return (
    new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(d) + ' WIB'
  );
}

export function canEditInventory(role: UserRole): boolean {
  return role === 'super_admin' || role === 'admin_operator';
}

export function isSuperAdmin(role: UserRole): boolean {
  return role === 'super_admin';
}
