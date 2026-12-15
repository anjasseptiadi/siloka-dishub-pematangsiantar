import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { InventarisItem, PemeliharaanItem, SiteSettings } from '../types';
import { formatWibDateTime } from './silokaLogic';
import { apiFetch } from './api';

export function downloadExcelTemplate(): void {
  const headers = [
    'kode_aset',
    'nama_aset',
    'kategori_nama',
    'subkategori',
    'nama_jalan',
    'nama_persimpangan',
    'kecamatan',
    'kelurahan',
    'latitude',
    'longitude',
    'jumlah_unit',
    'satuan',
    'tahun_pemasangan',
    'kondisi_fisik',
    'status_operasional',
    'status_kewenangan',
    'tanggal_survei',
    'nama_petugas',
    'keterangan',
  ];

  const exampleRow = [
    'APILL-SBR-001',
    'APILL Simpang Jl. Merdeka (Contoh Format)',
    'APILL / Traffic Light',
    '',
    'Jl. Merdeka',
    'Simpang Jl. Sutomo',
    'Siantar Barat',
    'Proklamasi',
    2.9618,
    99.0616,
    4,
    'Tiang',
    2024,
    'Baik',
    'Berfungsi',
    'Kota Pematangsiantar',
    new Date().toISOString().slice(0, 10),
    'Petugas Dishub',
    'Baris contoh format pengisian data SILOKA',
  ];

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([headers, exampleRow]);
  ws['!cols'] = headers.map((h) => ({ wch: Math.max(16, h.length + 4) }));
  XLSX.utils.book_append_sheet(wb, ws, 'Template_Inventaris');

  const panduanSheet = XLSX.utils.aoa_to_sheet([
    ['PANDUAN PENGISIAN TEMPLATE EXCEL SILOKA — DISHUB KOTA PEMATANGSIANTAR'],
    ['Kolom Wajib', 'kode_aset, nama_aset, kategori_nama, nama_jalan, kecamatan'],
    ['Kategori Resmi', 'APILL / Traffic Light, Warning Light, Rambu Lalu Lintas, Marka Jalan, Alat Penerangan Jalan, Cermin Tikungan, Pagar Pengaman Jalan / Guardrail, Delineator, Alat Pembatas Kecepatan, Halte Angkutan Umum, Fasilitas Pejalan Kaki, Perlengkapan Jalan Lainnya'],
    ['Kondisi Fisik', 'Baik | Rusak Ringan | Rusak Sedang | Rusak Berat | Belum Terverifikasi'],
    ['Kecamatan Siantar', 'Siantar Barat, Siantar Timur, Siantar Utara, Siantar Selatan, Siantar Marihat, Siantar Marimbun, Siantar Martoba, Siantar Sitalasari'],
    ['Format Koordinat', 'Desimal WGS84, contoh Latitude: 2.966000, Longitude: 99.062000'],
  ]);
  XLSX.utils.book_append_sheet(wb, panduanSheet, 'Panduan');
  XLSX.writeFile(wb, 'Template_Import_SILOKA_Dishub_Pematangsiantar.xlsx');
}

export async function exportInventoryToExcel(
  items: InventarisItem[],
  filenamePrefix = 'Rekap_Inventaris_SILOKA'
): Promise<void> {
  const rows = items.map((item, idx) => ({
    No: idx + 1,
    'Kode Aset': item.kode_aset,
    'Nama Aset': item.nama_aset,
    Kategori: item.kategori_nama,
    Subkategori: item.subkategori || '-',
    'Nama Jalan': item.nama_jalan,
    Persimpangan: item.nama_persimpangan || '-',
    Kecamatan: item.kecamatan,
    Kelurahan: item.kelurahan || '-',
    Latitude: item.latitude ?? '',
    Longitude: item.longitude ?? '',
    Jumlah: item.jumlah_unit,
    Satuan: item.satuan,
    'Tahun Pasang': item.tahun_pemasangan ?? '-',
    'Kondisi Fisik': item.kondisi_fisik,
    'Status Operasional': item.status_operasional,
    Kewenangan: item.status_kewenangan,
    'Tanggal Survei': item.tanggal_survei || '-',
    'Pemeliharaan Terakhir': item.tanggal_pemeliharaan_terakhir || '-',
    Petugas: item.nama_petugas || '-',
    Keterangan: item.keterangan || '-',
  }));

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(rows);
  XLSX.utils.book_append_sheet(wb, ws, 'Inventaris_SILOKA');
  const fileName = `${filenamePrefix}_${new Date().toISOString().slice(0, 10)}.xlsx`;
  XLSX.writeFile(wb, fileName);

  await apiFetch('/api/audit-log/export', {
    method: 'POST',
    body: JSON.stringify({ format: 'Excel (.xlsx)', scope: `${items.length} data inventaris` }),
  }).catch(() => {});
}

export async function exportMaintenanceToExcel(
  records: PemeliharaanItem[]
): Promise<void> {
  const rows = records.map((m, idx) => ({
    No: idx + 1,
    'Kode Aset': m.kode_aset,
    'Nama Aset': m.nama_aset,
    Lokasi: m.lokasi,
    Kecamatan: m.kecamatan || '-',
    'Jenis Kerusakan': m.jenis_kerusakan,
    'Tanggal Pelaporan': m.tanggal_pelaporan,
    Prioritas: m.tingkat_prioritas,
    'Status Penanganan': m.status_penanganan,
    Petugas: m.nama_petugas || '-',
    'Tanggal Selesai': m.tanggal_penyelesaian || '-',
    Keterangan: m.keterangan || '-',
  }));
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(rows);
  XLSX.utils.book_append_sheet(wb, ws, 'Riwayat_Pemeliharaan');
  XLSX.writeFile(wb, `Laporan_Pemeliharaan_SILOKA_${new Date().toISOString().slice(0, 10)}.xlsx`);

  await apiFetch('/api/audit-log/export', {
    method: 'POST',
    body: JSON.stringify({ format: 'Excel (.xlsx)', scope: `${records.length} data pemeliharaan` }),
  }).catch(() => {});
}

export async function exportOfficialPdfReport(params: {
  title: string;
  subtitle: string;
  settings: SiteSettings;
  headers: string[];
  rows: (string | number)[][];
  landscape?: boolean;
}): Promise<void> {
  const doc = new jsPDF({
    orientation: params.landscape ? 'landscape' : 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 14;

  // Kop Surat Pemerintah Kota Pematangsiantar
  doc.setDrawColor(11, 41, 72);
  doc.setFillColor(239, 247, 255);
  doc.roundedRect(margin, 10, 16, 16, 2, 2, 'FD');
  doc.setFontSize(7);
  doc.setTextColor(11, 41, 72);
  doc.text('PEMKO', margin + 8, 17, { align: 'center' });
  doc.text('SIANTAR', margin + 8, 21, { align: 'center' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(11, 41, 72);
  doc.text('PEMERINTAH KOTA PEMATANGSIANTAR', pageWidth / 2, 14, { align: 'center' });

  doc.setFontSize(13);
  doc.text(params.settings.instansi.toUpperCase(), pageWidth / 2, 19.5, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    params.settings.alamat_kantor || 'Jl. Merdeka No. 1, Kota Pematangsiantar, Sumatera Utara',
    pageWidth / 2,
    24.5,
    { align: 'center' }
  );

  // Double kop line
  doc.setLineWidth(0.8);
  doc.setDrawColor(11, 41, 72);
  doc.line(margin, 28, pageWidth - margin, 28);
  doc.setLineWidth(0.3);
  doc.line(margin, 29.2, pageWidth - margin, 29.2);

  // Report title
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.setTextColor(11, 41, 72);
  doc.text(params.title.toUpperCase(), pageWidth / 2, 36, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text(params.subtitle, pageWidth / 2, 41, { align: 'center' });
  doc.text(`Dicetak pada: ${formatWibDateTime()}`, margin, 47);

  autoTable(doc, {
    startY: 50,
    head: [params.headers],
    body: params.rows,
    styles: {
      fontSize: 8,
      cellPadding: 2.2,
      textColor: [23, 59, 86],
      lineColor: [226, 232, 240],
      lineWidth: 0.15,
    },
    headStyles: {
      fillColor: [11, 41, 72],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    alternateRowStyles: {
      fillColor: [248, 251, 255],
    },
    margin: { left: margin, right: margin },
  });

  const finalY = ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 80) + 10;
  const pageHeight = doc.internal.pageSize.getHeight();
  const signY = finalY + 34 > pageHeight - 10 ? (() => { doc.addPage(); return 24; })() : finalY;

  const signX = pageWidth - margin - 68;
  doc.setFontSize(9);
  doc.setTextColor(23, 59, 86);
  doc.text(`Pematangsiantar, ${new Intl.DateTimeFormat('id-ID', { dateStyle: 'long', timeZone: 'Asia/Jakarta' }).format(new Date())}`, signX, signY);
  doc.text('Mengetahui,', signX, signY + 5);
  doc.setFont('helvetica', 'bold');
  doc.text('Kepala Dinas Perhubungan', signX, signY + 10);
  doc.text('Kota Pematangsiantar', signX, signY + 14.5);

  doc.text(params.settings.kepala_dinas_nama || '........................................', signX, signY + 33);
  doc.setFont('helvetica', 'normal');
  doc.text(`NIP. ${params.settings.kepala_dinas_nip || '........................'}`, signX, signY + 37.5);

  const safeTitle = params.title.toLowerCase().replace(/[^a-z0-9]+/g, '_');
  doc.save(`SILOKA_${safeTitle}_${new Date().toISOString().slice(0, 10)}.pdf`);

  await apiFetch('/api/audit-log/export', {
    method: 'POST',
    body: JSON.stringify({ format: 'PDF Resmi', scope: params.title }),
  }).catch(() => {});
}
