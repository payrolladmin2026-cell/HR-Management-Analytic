import { AppDatabase, WilayahRecord } from '../types/housing';
import { STANDARD_INVENTORY_TEMPLATES } from './templates';

/**
 * Master wilayah awal. Daftar ini hanya data referensi; unit rumah, penghuni,
 * inventaris aktual, kelayakan, anggaran, kunjungan, dan layout selalu kosong.
 * Penambahan wilayah selanjutnya dilakukan melalui Pengaturan > Master Wilayah.
 */
export const INITIAL_TERRITORY_CODES = [
  'K05', 'K06', 'K07', 'K09', 'K10', 'K11', 'K12', 'K13', 'K14', 'K15', 'K18',
  'K19', 'K21', 'K23', 'K24', 'K25', 'K26', 'K27', 'K28', 'K29', 'K33', 'K34',
] as const;

export function buildInitialWilayah(): WilayahRecord[] {
  return INITIAL_TERRITORY_CODES.map((kode_wilayah) => ({
    id: `WIL-${kode_wilayah}`,
    kode_wilayah,
    region: 'Lainnya',
    pic: '',
    status_aktif: 'Aktif',
    catatan: '',
    is_trial: false,
    trial_batch_id: '',
  }));
}

export function createInitialDatabase(): AppDatabase {
  return {
    wilayah: buildInitialWilayah(),
    summaries: [],
    units: [],
    // Master standar inventaris dipertahankan; tidak membuat inventaris aktual.
    inventoryTemplates: STANDARD_INVENTORY_TEMPLATES,
    inventoryItems: [],
    kelayakanItems: [],
    kelayakanWeights: [],
    penghuni: [],
    visits: [],
    budgets: [],
    mapBlocks: [],
    repairRequests: [],
    trialRegistry: [],
    users: [],
    auditLogs: [],
  };
}

/** Generator data simulasi sengaja dinonaktifkan agar data contoh tidak masuk operasional. */
export function generateTrialBundle(_createdBy: string): {
  batchId: string;
  units: [];
  penghuni: [];
  repairRequests: [];
} {
  return { batchId: '', units: [], penghuni: [], repairRequests: [] };
}
