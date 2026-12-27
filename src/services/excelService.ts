import * as XLSX from 'xlsx';
import {
  AppDatabase,
  RegionGroup,
  SummaryWilayahRecord,
} from '../types/housing';
import { deriveWilayahCodeFromRaw, validateKelayakanRow } from './analytics';

function num(v: unknown): number {
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  const s = String(v ?? '').replace(/%/g, '').replace(/,/g, '.').trim();
  const n = parseFloat(s);
  return Number.isFinite(n) ? n : 0;
}

function pctNum(v: unknown): number {
  if (typeof v === 'number') {
    // Jika Excel menyimpan 0.8007 (format persen), kalikan 100
    return Math.abs(v) <= 1.2 && v !== 0 ? Number((v * 100).toFixed(2)) : Number(v.toFixed(2));
  }
  return Number(num(v).toFixed(2));
}

export function exportDatabaseToExcel(db: AppDatabase, includeTrial: boolean) {
  const wb = XLSX.utils.book_new();
  const keep = <T extends { is_trial?: boolean }>(arr: T[]) =>
    includeTrial ? arr : arr.filter((r) => !r.is_trial);

  // Sheet 1: Ringkasan Wilayah (tanpa nama PT!)
  const summaryRows = keep(db.summaries).map((s, idx) => ({
    No: idx + 1,
    Kode_Wilayah: s.kode_wilayah,
    Region: s.region,
    PIC: s.pic,
    Inv_Okt_Tercapai_Pct: s.inv_okt_tercapai,
    Inv_Okt_Baik_Pct: s.inv_okt_baik,
    Inv_Okt_Service_Pct: s.inv_okt_service,
    Inv_Okt_Rusak_Pct: s.inv_okt_rusak,
    Inv_Nov_Tercapai_Pct: s.inv_nov_tercapai,
    Inv_Nov_Baik_Pct: s.inv_nov_baik,
    Inv_Nov_Service_Pct: s.inv_nov_service,
    Inv_Nov_Rusak_Pct: s.inv_nov_rusak,
    Kel_Nov_Std_Pct: s.kel_nov_std,
    Kel_Nov_RusakBerat_Pct: s.kel_nov_rb,
    Kel_Nov_RusakRingan_Pct: s.kel_nov_rr,
    Kel_Nov_Baik_Pct: s.kel_nov_baik,
    Jml_GH: s.jml_gh,
    Jml_CM: s.jml_cm,
    Jml_C: s.jml_c,
    Jml_D: s.jml_d,
    Jml_E: s.jml_e,
    Total_Unit: s.jml_gh + s.jml_cm + s.jml_c + s.jml_d + s.jml_e,
    Visit_Terakhir: s.last_visit_date || '-',
    Keterangan: s.keterangan,
    TRIAL: s.is_trial ? 'TRIAL' : 'PROD',
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summaryRows), 'Ringkasan_Wilayah');

  // Sheet 2: Master Unit
  const unitRows = keep(db.units).map((u) => ({
    ID: u.id,
    Kode_Wilayah: u.kode_wilayah,
    Nomor_Rumah: u.nomor_rumah,
    Tipe_Rumah: u.tipe_rumah,
    Kategori_Mess: u.kategori_mess,
    Jumlah_Kamar: u.jumlah_kamar,
    Jumlah_Kamar_Mandi: u.jumlah_km,
    Kapasitas: u.kapasitas,
    Jarak_Pabrik: u.jarak_pabrik,
    Status_Unit: u.status_unit,
    QR_ID: u.qr_id,
    Catatan: u.catatan,
    TRIAL: u.is_trial ? 'TRIAL' : 'PROD',
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(unitRows), 'Master_Unit');

  // Sheet 3: Inventaris Detail
  const invRows = keep(db.inventoryItems).map((it) => ({
    Unit_ID: it.unit_id,
    Kode_Wilayah: it.kode_wilayah,
    Nomor_Rumah: it.nomor_rumah,
    Tipe: it.tipe_rumah,
    Nama_Barang: it.nama_barang,
    Masa_Pakai: it.masa_pakai,
    Spesifikasi: it.spesifikasi,
    Standar: it.qty_standar,
    Bobot_Pct: it.bobot,
    Qty_Baik: it.qty_baik,
    Qty_Service: it.qty_service,
    Qty_Rusak: it.qty_rusak,
    Qty_Hilang: it.qty_hilang,
    Qty_Belum_Ada: it.qty_belum_ada,
    Status: it.status_item,
    Keterangan: it.keterangan,
    Periode: it.periode,
    TRIAL: it.is_trial ? 'TRIAL' : 'PROD',
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(invRows), 'Inventaris_Detail');

  // Sheet 4: Kelayakan Detail
  const kelRows = keep(db.kelayakanItems).map((k) => {
    const v = validateKelayakanRow(k);
    return {
      Unit_ID: k.unit_id,
      Kode_Wilayah: k.kode_wilayah,
      Nomor_Rumah: k.nomor_rumah,
      Tipe: k.tipe_rumah,
      Komponen: k.komponen,
      Jumlah: k.jumlah,
      Satuan: k.satuan,
      Rusak_Berat: k.rusak_berat,
      Rusak_Ringan: k.rusak_ringan,
      Baik: k.baik,
      Cek_Validasi: v.isValid ? 'VALID' : 'CEK ULANG',
      Keterangan: k.keterangan,
      Tanggal_Cek: k.tanggal_cek,
      TRIAL: k.is_trial ? 'TRIAL' : 'PROD',
    };
  });
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(kelRows), 'Kelayakan_Detail');

  // Sheet 5: Penghuni
  const pghRows = keep(db.penghuni).map((p) => ({
    Unit_ID: p.unit_id,
    Kode_Wilayah: p.kode_wilayah,
    Nomor_Rumah: p.nomor_rumah,
    Tipe: p.tipe_rumah,
    NIK_ID_Karyawan: p.nik || '',
    Nama: p.nama,
    Jabatan: p.jabatan,
    Golongan: p.golongan,
    Status_Nikah: p.status_nikah,
    Jenis_Karyawan: p.jenis_karyawan,
    Status_Huni: p.status_huni,
    Tanggal_Masuk: p.tanggal_masuk,
    TRIAL: p.is_trial ? 'TRIAL' : 'PROD',
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(pghRows), 'Data_Penghuni');

  // Sheet 6: Monitoring & Anggaran
  const budgetRows = keep(db.budgets).map((b) => ({
    Kode_Wilayah: b.kode_wilayah,
    Tahun: b.tahun,
    Kategori: b.kategori,
    Nominal_Rp: b.nominal,
    Status: b.status,
    Keterangan: b.keterangan,
    TRIAL: b.is_trial ? 'TRIAL' : 'PROD',
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(budgetRows), 'Budget_Perbaikan');

  const stamp = new Date().toISOString().slice(0, 10);
  const tag = includeTrial ? 'ALL' : 'PROD';
  XLSX.writeFile(wb, `HR_HOUSING_${tag}_${stamp}.xlsx`);
}

export function downloadTemplateExcel() {
  const wb = XLSX.utils.book_new();
  const addTemplate = (name: string, headers: string[]) => {
    const ws = XLSX.utils.aoa_to_sheet([headers]);
    ws['!cols'] = headers.map((h) => ({ wch: Math.min(30, Math.max(16, h.length + 3)) }));
    XLSX.utils.book_append_sheet(wb, ws, name);
  };
  addTemplate('Unit_Rumah', [
  'Wilayah',
  'Tipe Rumah',
  'Nomor Rumah',
  'Jumlah Kamar',
  'Jumlah Kamar Mandi',
  'Keterangan'
  ]);
  addTemplate('Inventaris', ['Wilayah', 'Tipe Rumah', 'Nomor Rumah', 'Nama Inventaris', 'Spesifikasi', 'Qty Baik', 'Qty Service', 'Qty Rusak', 'Qty Hilang', 'Keterangan']);
  addTemplate('Penghuni', ['Wilayah', 'Tipe Rumah', 'Nomor Rumah', 'NIK / ID Karyawan', 'Nama Penghuni', 'Jabatan', 'Golongan', 'Status Nikah', 'Jenis Karyawan']);
  addTemplate('Kelayakan', ['Wilayah', 'Tipe Rumah', 'Nomor Rumah', 'Komponen', 'Rusak Berat', 'Rusak Ringan', 'Baik', 'Keterangan']);
  const notes = [
    ['PETUNJUK TEMPLATE HR · MANAGEMENT HOUSING ANALYTIC'],
    ['1. File referensi ini memuat header sederhana untuk Unit Rumah, Inventaris, Penghuni, dan Kelayakan.'],
    ['2. Untuk import operasional, unduh template langsung dari modul terkait di menu Unit Wilayah Housing.'],
    ['3. Satu file per modul dapat diisi untuk satu wilayah atau beberapa wilayah yang dapat diakses akun.'],
    ['4. Inventaris, Kelayakan, dan Penghuni hanya dapat diimpor untuk unit yang sudah terdaftar.'],
    ['5. Nama inventaris dan komponen harus cocok dengan master aplikasi. Qty dan bobot tetap mengikuti master Inventaris; kondisi Kelayakan dihitung dari jumlah tiga kondisi fisik.'],
    ['6. Jangan mengubah header pada baris pertama. NIK / ID Karyawan sebaiknya diformat sebagai teks.'],
    ['7. Import modul menampilkan pratinjau serta daftar kesalahan sebelum data dimasukkan ke antrean draf.'],
    ['8. Template referensi ini tidak menghapus atau mengubah data Google Sheets.'],
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(notes), 'Petunjuk');
  XLSX.writeFile(wb, 'Template_Referensi_HR_Housing_Analytic.xlsx');
}

export interface ParsedImportResult {
  formatDetected: 'summary_rekap' | 'raw_keluar' | 'unknown';
  summaries: SummaryWilayahRecord[];
  kelayakanWarnings: string[];
  rawRowsCount: number;
  anonymizedCount: number;
}

export async function parseImportedExcel(file: File, markAsTrial: boolean, trialBatchId: string): Promise<ParsedImportResult> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array' });
  const sheetName = wb.SheetNames.find((n) => /ringkasan|template|sheet1/i.test(n)) || wb.SheetNames[0];
  const ws = wb.Sheets[sheetName];
  const jsonRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: '' });

  const summaries: SummaryWilayahRecord[] = [];
  const warnings: string[] = [];
  let anonymizedCount = 0;

  // Format 1: Template / export Ringkasan_Wilayah
  if (jsonRows.length > 0 && ('Kode_Wilayah' in jsonRows[0] || 'kode_wilayah' in jsonRows[0])) {
    jsonRows.forEach((r, idx) => {
      const rawCode = String(r.Kode_Wilayah ?? r.kode_wilayah ?? '').trim();
      if (!rawCode) return;
      const code = deriveWilayahCodeFromRaw(rawCode);
      if (code === 'UNK') { warnings.push(`Kode wilayah tidak valid: ${rawCode || '(kosong)'}`); return; }
      if (code !== rawCode) anonymizedCount++;
      const regRaw = String(r.Region ?? r.region ?? 'Kalbar');
      const region: RegionGroup = regRaw.toLowerCase().includes('kalteng') ? 'Kalteng' : regRaw.toLowerCase().includes('kalbar') ? 'Kalbar' : 'Lainnya';
      const invNovAch = pctNum(r.Inv_Nov_Tercapai_Pct);
      const invOktAch = pctNum(r.Inv_Okt_Tercapai_Pct);
      summaries.push({
        id: `SUM-${code}${markAsTrial ? '-' + trialBatchId : ''}`,
        kode_wilayah: code,
        pic: String(r.PIC ?? r.pic ?? ''),
        region,
        inv_okt_total: 100,
        inv_okt_tercapai: invOktAch,
        inv_okt_selisih: Number(Math.max(0, 100 - invOktAch).toFixed(2)),
        inv_okt_baik: pctNum(r.Inv_Okt_Baik_Pct),
        inv_okt_service: pctNum(r.Inv_Okt_Service_Pct),
        inv_okt_rusak: pctNum(r.Inv_Okt_Rusak_Pct),
        inv_nov_total: 100,
        inv_nov_tercapai: invNovAch,
        inv_nov_selisih: Number(Math.max(0, 100 - invNovAch).toFixed(2)),
        inv_nov_baik: pctNum(r.Inv_Nov_Baik_Pct),
        inv_nov_service: pctNum(r.Inv_Nov_Service_Pct),
        inv_nov_rusak: pctNum(r.Inv_Nov_Rusak_Pct),
        kel_okt_std: 100,
        kel_okt_rb: pctNum(r.Kel_Nov_RusakBerat_Pct),
        kel_okt_rr: pctNum(r.Kel_Nov_RusakRingan_Pct),
        kel_okt_baik: pctNum(r.Kel_Nov_Baik_Pct),
        kel_nov_std: pctNum(r.Kel_Nov_Std_Pct) || 100,
        kel_nov_rb: pctNum(r.Kel_Nov_RusakBerat_Pct),
        kel_nov_rr: pctNum(r.Kel_Nov_RusakRingan_Pct),
        kel_nov_baik: pctNum(r.Kel_Nov_Baik_Pct),
        jml_gh: Math.round(num(r.Jml_GH)),
        jml_cm: Math.round(num(r.Jml_CM)),
        jml_c: Math.round(num(r.Jml_C)),
        jml_d: Math.round(num(r.Jml_D)),
        jml_e: Math.round(num(r.Jml_E)),
        last_visit_date: String(r.Visit_Terakhir ?? '').replace('-', '').trim(),
        keterangan: String(r.Keterangan ?? ''),
        is_trial: markAsTrial,
        trial_batch_id: markAsTrial ? trialBatchId : '',
      });
      if (invNovAch > 100) warnings.push(`Baris ${idx + 2} (${code}): % Tercapai > 100%`);
    });
    return { formatDetected: 'summary_rekap', summaries, kelayakanWarnings: warnings, rawRowsCount: jsonRows.length, anonymizedCount };
  }

  // Format 2: Rekap mentah multi-header ala `keluar 1.xlsx`
  const aoa = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '' });
  for (let i = 3; i < aoa.length; i++) {
    const row = aoa[i];
    if (!row) continue;
    const noVal = Number(row[1]);
    const rawMill = String(row[4] ?? '').trim();
    if (!Number.isFinite(noVal) || noVal <= 0 || !rawMill) continue;
    const code = deriveWilayahCodeFromRaw(rawMill);
    if (code === 'UNK') { warnings.push(`Kode wilayah tidak valid: ${rawMill || '(kosong)'}`); continue; }
    if (code !== rawMill) anonymizedCount++;
    const regionRaw = String(row[3] ?? '').toLowerCase();
    const region: RegionGroup = regionRaw.includes('kalteng') ? 'Kalteng' : regionRaw.includes('kalbar') ? 'Kalbar' : 'Lainnya';
    summaries.push({
      id: `SUM-${code}${markAsTrial ? '-' + trialBatchId : ''}`,
      kode_wilayah: code,
      pic: String(row[2] ?? '').trim(),
      region,
      inv_okt_total: pctNum(row[5]) || 100,
      inv_okt_tercapai: pctNum(row[6]),
      inv_okt_selisih: pctNum(row[7]),
      inv_okt_baik: pctNum(row[8]),
      inv_okt_service: pctNum(row[9]),
      inv_okt_rusak: pctNum(row[10]),
      inv_nov_total: pctNum(row[11]) || 100,
      inv_nov_tercapai: pctNum(row[12]),
      inv_nov_selisih: pctNum(row[13]),
      inv_nov_baik: pctNum(row[14]),
      inv_nov_service: pctNum(row[15]),
      inv_nov_rusak: pctNum(row[16]),
      kel_okt_std: pctNum(row[18]) || 100,
      kel_okt_rb: pctNum(row[19]),
      kel_okt_rr: pctNum(row[20]),
      kel_okt_baik: pctNum(row[21]),
      kel_nov_std: pctNum(row[22]) || 100,
      kel_nov_rb: pctNum(row[23]),
      kel_nov_rr: pctNum(row[24]),
      kel_nov_baik: pctNum(row[25]),
      jml_gh: Math.round(num(row[27])),
      jml_cm: Math.round(num(row[28])),
      jml_c: Math.round(num(row[29])),
      jml_d: Math.round(num(row[30])),
      jml_e: Math.round(num(row[31])),
      last_visit_date: '',
      keterangan: String(row[32] ?? '').trim(),
      is_trial: markAsTrial,
      trial_batch_id: markAsTrial ? trialBatchId : '',
    });
  }

  return {
    formatDetected: summaries.length > 0 ? 'raw_keluar' : 'unknown',
    summaries,
    kelayakanWarnings: warnings,
    rawRowsCount: aoa.length,
    anonymizedCount,
  };
}
