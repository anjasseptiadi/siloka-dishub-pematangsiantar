import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validateCoordinates,
  calculateDistanceKm,
  validateImportRows,
  computeInventoryMetrics,
  canEditInventory,
  isSuperAdmin,
} from './silokaLogic';
import type { InventarisItem, PemeliharaanItem } from '../types';

test('validateCoordinates accepts valid Pematangsiantar coordinates', () => {
  const res = validateCoordinates('2.9660', '99.0620');
  assert.equal(res.valid, true);
  assert.equal(res.inSiantarBounds, true);
  assert.equal(res.lat, 2.966);
  assert.equal(res.lng, 99.062);
  assert.equal(res.error, undefined);
});

test('validateCoordinates flags out-of-bounds warning but stays valid WGS84', () => {
  const res = validateCoordinates(3.5952, 98.6722); // Medan
  assert.equal(res.valid, true);
  assert.equal(res.inSiantarBounds, false);
  assert.ok(res.warning);
});

test('validateCoordinates rejects partial or non-numeric coordinate pairs', () => {
  const partial = validateCoordinates('2.9660', '');
  assert.equal(partial.valid, false);
  const badNum = validateCoordinates('abc', '99.06');
  assert.equal(badNum.valid, false);
  const emptyBoth = validateCoordinates('', '');
  assert.equal(emptyBoth.valid, true);
  assert.equal(emptyBoth.lat, null);
});

test('calculateDistanceKm computes accurate Haversine distance', () => {
  const distSame = calculateDistanceKm(2.966, 99.062, 2.966, 99.062);
  assert.equal(distSame, 0);
  const distShort = calculateDistanceKm(2.966, 99.062, 2.975, 99.062);
  assert.ok(distShort > 0.9 && distShort < 1.1);
});

test('validateImportRows separates valid rows, duplicates, and malformed rows', () => {
  const existing = new Set(['APILL-001']);
  const mapping = {
    kode_aset: 'Kode',
    nama_aset: 'Nama',
    kategori_nama: 'Kategori',
    nama_jalan: 'Jalan',
    kecamatan: 'Kecamatan',
    latitude: 'Lat',
    longitude: 'Lng',
    kondisi_fisik: 'Kondisi',
  };

  const rows = [
    {
      Kode: 'APILL-001',
      Nama: 'Traffic Light Simpang Dua',
      Kategori: 'APILL / Traffic Light',
      Jalan: 'Jl. Sisingamangaraja',
      Kecamatan: 'Siantar Martoba',
      Lat: '2.9710',
      Lng: '99.0640',
      Kondisi: 'Baik',
    },
    {
      Kode: 'RMB-099',
      Nama: 'Rambu Tikungan Tajam',
      Kategori: 'Rambu Lalu Lintas',
      Jalan: 'Jl. Merdeka',
      Kecamatan: 'Siantar Barat',
      Lat: '2.9620',
      Lng: '99.0590',
      Kondisi: 'Rusak Ringan',
    },
    {
      Kode: '',
      Nama: 'Data Tidak Lengkap',
      Kategori: 'Warning Light',
      Jalan: 'Jl. Ahmad Yani',
      Kecamatan: 'Siantar Timur',
      Lat: 'not-a-number',
      Lng: '99.0700',
      Kondisi: 'Baik',
    },
  ];

  const skipMode = validateImportRows(rows, mapping, existing, 'skip');
  assert.equal(skipMode.validRows.length, 1);
  assert.equal(skipMode.failedRows.length, 2);

  const updateMode = validateImportRows(rows, mapping, existing, 'update');
  assert.equal(updateMode.validRows.length, 2);
  assert.equal(updateMode.failedRows.length, 1);
});

test('computeInventoryMetrics aggregates active inventory and maintenance accurately', () => {
  const base: Omit<InventarisItem, 'id' | 'kode_aset' | 'kategori_nama' | 'kondisi_fisik' | 'latitude' | 'longitude' | 'is_archived'> = {
    nama_aset: 'Test',
    kategori_id: 1,
    subkategori: '',
    nama_jalan: 'Jl. Merdeka',
    nama_persimpangan: '',
    kecamatan: 'Siantar Barat',
    kelurahan: '',
    line_coordinates: null,
    jumlah_unit: 1,
    satuan: 'Unit',
    tahun_pemasangan: 2024,
    status_operasional: 'Berfungsi',
    status_kewenangan: 'Kota Pematangsiantar',
    foto_url: '',
    tanggal_survei: '2026-01-10',
    tanggal_pemeliharaan_terakhir: '',
    nama_petugas: 'Petugas',
    keterangan: '',
    is_sample: 1,
    created_at: '',
    updated_at: '',
  };

  const items: InventarisItem[] = [
    { ...base, id: 1, kode_aset: 'A1', kategori_nama: 'APILL / Traffic Light', kondisi_fisik: 'Baik', latitude: 2.96, longitude: 99.06, is_archived: 0 },
    { ...base, id: 2, kode_aset: 'A2', kategori_nama: 'Warning Light', kondisi_fisik: 'Rusak Berat', latitude: 2.97, longitude: 99.06, is_archived: 0 },
    { ...base, id: 3, kode_aset: 'A3', kategori_nama: 'Marka Jalan', kondisi_fisik: 'Rusak Ringan', latitude: null, longitude: null, is_archived: 0 },
    { ...base, id: 4, kode_aset: 'A4', kategori_nama: 'Rambu Lalu Lintas', kondisi_fisik: 'Baik', latitude: 2.96, longitude: 99.05, is_archived: 1 },
  ];

  const maint: PemeliharaanItem[] = [
    {
      id: 1,
      inventaris_id: 2,
      kode_aset: 'A2',
      nama_aset: 'WL',
      lokasi: 'Jl. Merdeka',
      kecamatan: 'Siantar Barat',
      jenis_kerusakan: 'Lampu padam',
      tanggal_pelaporan: '2026-02-01',
      tingkat_prioritas: 'Darurat',
      status_penanganan: 'Belum Ditangani',
      nama_petugas: 'Tim Teknis',
      foto_sebelum: '',
      foto_sesudah: '',
      tanggal_penyelesaian: '',
      keterangan: '',
      created_at: '',
      updated_at: '',
    },
  ];

  const metrics = computeInventoryMetrics(items, maint);
  assert.equal(metrics.totalInventaris, 3);
  assert.equal(metrics.totalTrafficLight, 1);
  assert.equal(metrics.totalWarningLight, 1);
  assert.equal(metrics.totalMarka, 1);
  assert.equal(metrics.totalBaik, 1);
  assert.equal(metrics.totalRusak, 2);
  assert.equal(metrics.totalPerluPemeliharaan, 1);
  assert.equal(metrics.totalTanpaKoordinat, 1);
});

test('RBAC helpers enforce role boundaries', () => {
  assert.equal(canEditInventory('super_admin'), true);
  assert.equal(canEditInventory('admin_operator'), true);
  assert.equal(canEditInventory('viewer'), false);
  assert.equal(isSuperAdmin('super_admin'), true);
  assert.equal(isSuperAdmin('admin_operator'), false);
});
