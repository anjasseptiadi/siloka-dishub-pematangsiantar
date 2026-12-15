export type UserRole = 'super_admin' | 'admin_operator' | 'viewer';

export type KondisiFisik =
  | 'Baik'
  | 'Rusak Ringan'
  | 'Rusak Sedang'
  | 'Rusak Berat'
  | 'Belum Terverifikasi';

export type StatusOperasional =
  | 'Berfungsi'
  | 'Berfungsi Sebagian'
  | 'Tidak Berfungsi'
  | 'Dalam Perbaikan';

export type StatusKewenangan =
  | 'Kota Pematangsiantar'
  | 'Provinsi Sumatera Utara'
  | 'Nasional / Kemenhub';

export type TingkatPrioritas = 'Rendah' | 'Sedang' | 'Tinggi' | 'Darurat';

export type StatusPenanganan =
  | 'Belum Ditangani'
  | 'Dijadwalkan'
  | 'Dalam Proses'
  | 'Selesai';

export interface UserAccount {
  id: number;
  username: string;
  nama_lengkap: string;
  nip: string;
  jabatan: string;
  role: UserRole;
  foto_profil: string;
  is_active: number;
  created_at: string;
  last_login: string | null;
}

export interface KategoriInventaris {
  id: number;
  nama: string;
  kode_singkat: string;
  ikon: string;
  supports_line: number;
  subkategori_list: string[];
  urutan: number;
  is_active: number;
}

export interface InventarisItem {
  id: number;
  kode_aset: string;
  nama_aset: string;
  kategori_id: number;
  kategori_nama: string;
  subkategori: string;
  nama_jalan: string;
  nama_persimpangan: string;
  kecamatan: string;
  kelurahan: string;
  latitude: number | null;
  longitude: number | null;
  line_coordinates: [number, number][] | null;
  jumlah_unit: number;
  satuan: string;
  tahun_pemasangan: number | null;
  kondisi_fisik: KondisiFisik;
  status_operasional: StatusOperasional;
  status_kewenangan: StatusKewenangan;
  foto_url: string;
  tanggal_survei: string;
  tanggal_pemeliharaan_terakhir: string;
  nama_petugas: string;
  keterangan: string;
  is_archived: number;
  is_sample: number;
  created_at: string;
  updated_at: string;
}

export interface RiwayatKondisi {
  id: number;
  inventaris_id: number;
  kode_aset: string;
  kondisi_sebelum: string;
  kondisi_sesudah: string;
  status_sebelum: string;
  status_sesudah: string;
  petugas: string;
  catatan: string;
  created_at: string;
}

export interface PemeliharaanItem {
  id: number;
  inventaris_id: number | null;
  kode_aset: string;
  nama_aset: string;
  lokasi: string;
  kecamatan: string;
  jenis_kerusakan: string;
  tanggal_pelaporan: string;
  tingkat_prioritas: TingkatPrioritas;
  status_penanganan: StatusPenanganan;
  nama_petugas: string;
  foto_sebelum: string;
  foto_sesudah: string;
  tanggal_penyelesaian: string;
  keterangan: string;
  created_at: string;
  updated_at: string;
}

export interface AuditLogItem {
  id: number;
  user_id: number | null;
  username: string;
  nama_lengkap: string;
  role: string;
  aksi: string;
  modul: string;
  entitas_kode: string;
  deskripsi: string;
  ip_address: string;
  created_at: string;
}

export interface SiteSettings {
  app_name: string;
  app_subtitle: string;
  instansi: string;
  wilayah: string;
  alamat_kantor: string;
  kepala_dinas_nama: string;
  kepala_dinas_nip: string;
  logo_pemko_url: string;
  logo_kemenhub_url: string;
  login_bg_url: string;
  photo_credit: string;
}

export interface DashboardSummary {
  totalInventaris: number;
  totalTrafficLight: number;
  totalWarningLight: number;
  totalRambu: number;
  totalMarka: number;
  totalBaik: number;
  totalRusak: number;
  totalPerluPemeliharaan: number;
  totalTanpaKoordinat: number;
  rusakBeratCount: number;
  kondisiBreakdown: Record<KondisiFisik, number>;
  kecamatanBreakdown: { kecamatan: string; jumlah: number }[];
  pemeliharaanTrend: { bulan: string; selesai: number; dilaporkan: number }[];
  priorityAssets: InventarisItem[];
  recentUpdates: AuditLogItem[];
  activeMaintenance: PemeliharaanItem[];
}

export type ActiveMenu =
  | 'dashboard'
  | 'peta'
  | 'inventaris'
  | 'kondisi'
  | 'pemeliharaan'
  | 'import-ekspor'
  | 'laporan'
  | 'riwayat'
  | 'pengguna'
  | 'pengaturan';
