import { InventoryDetailItem, KelayakanDetailItem, SummaryWilayahRecord } from '../types/housing';

export function fmtPct(value: number, digits = 1): string {
  const n = Number.isFinite(value) ? value : 0;
  return `${n.toFixed(digits)}%`;
}

export function fmtRp(value: number): string {
  const n = Number.isFinite(value) ? value : 0;
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(n);
}

export function fmtShortRp(value: number): string {
  if (value >= 1_000_000_000) return `Rp ${(value / 1_000_000_000).toFixed(2)} M`;
  if (value >= 1_000_000) return `Rp ${(value / 1_000_000).toFixed(1)} Jt`;
  return fmtRp(value);
}

export function fmtDateId(dateStr?: string): string {
  if (!dateStr) return 'Belum ada';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function totalHousesOfSummary(s: SummaryWilayahRecord): number {
  return (Number(s.jml_gh) || 0) + (Number(s.jml_cm) || 0) + (Number(s.jml_c) || 0) + (Number(s.jml_d) || 0) + (Number(s.jml_e) || 0);
}

export function getHealthLevel(pct: number): 'baik' | 'sedang' | 'kritis' {
  if (pct >= 90) return 'baik';
  if (pct >= 75) return 'sedang';
  return 'kritis';
}

export function getHealthColorClass(pct: number): string {
  if (pct >= 90) return 'text-emerald-600 dark:text-emerald-400';
  if (pct >= 75) return 'text-amber-600 dark:text-amber-400';
  return 'text-rose-600 dark:text-rose-400';
}

/**
 * Menghitung pencapaian 1 item inventaris.
 * Bobot pencapaian maksimal dibatasi sebesar bobot standar.
 */
export function calcInventoryItemAchievement(item: InventoryDetailItem): {
  actual: number;
  selisih: number;
  pctTercapai: number;
  pctBaik: number;
  pctService: number;
  pctRusak: number;
} {
  const std = Math.max(0, Number(item.qty_standar) || 0);
  const bobot = Math.max(0, Number(item.bobot) || 0);
  const baik = Math.max(0, Number(item.qty_baik) || 0);
  const svc = Math.max(0, Number(item.qty_service) || 0);
  const rusak = Math.max(0, Number(item.qty_rusak) || 0);

  const actual = baik + svc + rusak;
  const selisih = actual - std;

  if (std === 0 || bobot === 0) {
    return {
      actual,
      selisih,
      pctTercapai: 0,
      pctBaik: 0,
      pctService: 0,
      pctRusak: 0,
    };
  }

  const actualDinilai = Math.min(actual, std);
  const faktorPembatas = actual > 0 ? actualDinilai / actual : 0;

  const pctTercapai = (actualDinilai / std) * bobot;
  const pctBaik = (baik * faktorPembatas / std) * bobot;
  const pctService = (svc * faktorPembatas / std) * bobot;
  const pctRusak = (rusak * faktorPembatas / std) * bobot;

  return {
    actual,
    selisih,
    pctTercapai,
    pctBaik,
    pctService,
    pctRusak,
  };
}

export function summarizeInventoryUnit(items: InventoryDetailItem[], masterTotalBobot?: number) {
  const recordedBobot = items.reduce((a, b) => a + (Number(b.bobot) || 0), 0);
  const totalBobot = Number.isFinite(masterTotalBobot) && Number(masterTotalBobot) > 0 ? Number(masterTotalBobot) : recordedBobot;
  let ach = 0;
  let baik = 0;
  let service = 0;
  let rusak = 0;
  let hilang = 0;
  let belumAda = 0;

  items.forEach((it) => {
    const r = calcInventoryItemAchievement(it);
    ach += r.pctTercapai;
    baik += r.pctBaik;
    service += r.pctService;
    rusak += r.pctRusak;
    hilang += Number(it.qty_hilang) || 0;
    belumAda += Number(it.qty_belum_ada) || 0;
  });

  const scale = totalBobot > 0 ? 100 / totalBobot : 1;
  return {
    totalItems: items.length,
    totalBobot,
    pctTercapai: Math.min(100, ach * scale),
    pctSelisih: Math.max(0, 100 - Math.min(100, ach * scale)),
    pctBaik: Math.min(100, baik * scale),
    pctService: Math.min(100, service * scale),
    pctRusak: Math.min(100, rusak * scale),
    qtyHilang: hilang,
    qtyBelumAda: belumAda,
  };
}

/**
 * Validasi kondisi fisik rumah menggunakan tiga kategori:
 * Rusak Berat, Rusak Ringan, dan Baik.
 *
 * Data lama pada field rusak_sedang tidak dihapus otomatis.
 * Record yang masih memiliki nilai tersebut harus diperiksa ulang.
 */
export function validateKelayakanRow(item: KelayakanDetailItem): {
  sum: number;
  isValid: boolean;
  diff: number;
} {
  const jumlah = Math.max(0, Number(item.jumlah) || 0);
  const rb = Math.max(0, Number(item.rusak_berat) || 0);
  const rr = Math.max(0, Number(item.rusak_ringan) || 0);
  const baik = Math.max(0, Number(item.baik) || 0);
  const legacy = Math.max(0, Number(item.rusak_sedang) || 0);

  const sum = rb + rr + baik;

  const integerValues = [jumlah, rb, rr, baik, legacy]
    .every(Number.isSafeInteger);

  return {
    sum,
    isValid: integerValues && sum === jumlah && legacy === 0,
    diff: sum - jumlah,
  };
}

export function summarizeKelayakanUnit(items: KelayakanDetailItem[]) {
  let totalJumlah = 0;
  let totalRb = 0;
  let totalRr = 0;
  let totalRs = 0;
  let totalBaik = 0;
  let invalidRows = 0;

  items.forEach((item) => {
    if (!validateKelayakanRow(item).isValid) {
      invalidRows++;
    }

    totalJumlah += Math.max(0, Number(item.jumlah) || 0);
    totalRb += Math.max(0, Number(item.rusak_berat) || 0);
    totalRr += Math.max(0, Number(item.rusak_ringan) || 0);
    totalRs += Math.max(0, Number(item.rusak_sedang) || 0);
    totalBaik += Math.max(0, Number(item.baik) || 0);
  });

  const percentage = (value: number) =>
    totalJumlah > 0 ? (value / totalJumlah) * 100 : 0;

  return {
    totalJumlah,
    totalRb,
    totalRr,
    totalRs,
    totalBaik,

    pctRb: percentage(totalRb),
    pctRr: percentage(totalRr),
    pctRs: percentage(totalRs),
    pctBaik: percentage(totalBaik),

    invalidRows,
  };
}
/** Kode wilayah baru harus mengikuti master K00; nama badan usaha tidak diterjemahkan otomatis. */
export function deriveWilayahCodeFromRaw(raw: string): string {
  const clean = String(raw || '').trim().toUpperCase();
  return /^K\d{2}$/.test(clean) ? clean : 'UNK';
}

export function buildUid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
}
