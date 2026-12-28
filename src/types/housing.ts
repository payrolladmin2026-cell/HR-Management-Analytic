export type UserRole = 'Admin' | 'HRPA' | 'HROPS' | 'KTU' | 'Viewer';
export type HouseType = 'GH' | 'CM' | 'C' | 'D' | 'D+' | 'E';
export type RegionGroup = 'Kalteng' | 'Kalbar' | 'Lainnya';

export interface AuthUser {
  user_id: string;
  username: string;
  nama_lengkap: string;
  role: UserRole;
  wilayah_akses: string; // Admin/HRPA/HROPS: ALL; KTU: kode wilayah yang ditugaskan
  status_aktif: string;
  must_change_password?: boolean;
  isOfflineLocal?: boolean;
}

export interface WilayahRecord {
  id: string;
  kode_wilayah: string;
  region: RegionGroup;
  pic: string;
  status_aktif: 'Aktif' | 'Nonaktif';
  catatan?: string;
  is_trial: boolean;
  trial_batch_id: string;
  created_at?: string;
  updated_at?: string;
}

export interface SummaryWilayahRecord {
  id: string;
  kode_wilayah: string;
  pic: string;
  region: RegionGroup;
  inv_okt_total: number;
  inv_okt_tercapai: number;
  inv_okt_selisih: number;
  inv_okt_baik: number;
  inv_okt_service: number;
  inv_okt_rusak: number;
  inv_nov_total: number;
  inv_nov_tercapai: number;
  inv_nov_selisih: number;
  inv_nov_baik: number;
  inv_nov_service: number;
  inv_nov_rusak: number;
  kel_okt_std: number;
  kel_okt_rb: number;
  kel_okt_rr: number;
  kel_okt_baik: number;
  kel_nov_std: number;
  kel_nov_rb: number;
  kel_nov_rr: number;
  kel_nov_baik: number;
  jml_gh: number;
  jml_cm: number;
  jml_c: number;
  jml_d: number;
  jml_e: number;
  last_visit_date: string;
  keterangan: string;
  is_trial: boolean;
  trial_batch_id: string;
  updated_at?: string;
}

export interface UnitRecord {
  id: string;
  kode_wilayah: string;
  nomor_rumah: string;
  tipe_rumah: HouseType;
  kategori_mess: string;
  jumlah_kamar: number;
  jumlah_km: number;
  kapasitas: number;
  jarak_pabrik: string;
  status_unit: 'Terisi' | 'Kosong' | 'Perbaikan' | 'Khusus';
  qr_id: string;
  catatan: string;
  is_trial: boolean;
  trial_batch_id: string;
  created_at?: string;
  updated_at?: string;
}

export interface InventoryTemplateItem {
  id: string;
  tipe_rumah: HouseType;
  no_urut: number;
  nama_barang: string;
  masa_pakai: string;
  spesifikasi: string;
  qty_standar: number;
  bobot: number; // dalam persen, contoh 8.00 = 8%
  status_wajib: 'Must Have' | 'Need To Have' | 'Nice To Have';
  updated_at?: string;
}

export interface InventoryDetailItem {
  id: string;
  kode_wilayah: string;
  unit_id: string;
  nomor_rumah: string;
  tipe_rumah: HouseType;
  nama_barang: string;
  masa_pakai: string;
  spesifikasi: string;
  qty_standar: number;
  bobot: number;
  qty_baik: number;
  qty_service: number;
  qty_rusak: number;
  qty_hilang: number;
  qty_belum_ada: number;
  status_item: 'Clear' | 'Must Have' | 'Need To Have' | 'Nice To Have' | 'Rusak' | 'Tidak Ada';
  keterangan: string;
  periode: string;
  is_trial: boolean;
  trial_batch_id: string;
  updated_at?: string;
}

export interface KelayakanUnitPhoto {
  unit_index: number;
  label: string;
  drive_file_id: string;
  foto_url: string;
  captured_at: string;
  uploaded_at: string;
}

export interface KelayakanDetailItem {
  id: string;
  kode_wilayah: string;
  unit_id: string;
  nomor_rumah: string;
  tipe_rumah: HouseType;
  komponen: string;
  jumlah: number;
  satuan: string;
  rusak_berat: number;
  rusak_sedang: number;
  rusak_ringan: number;
  baik: number;
  keterangan: string;
  tanggal_cek: string;
  // JSON berisi dokumentasi foto masing-masing unit komponen di Google Drive.
  foto_unit_json?: string;
  is_trial: boolean;
  trial_batch_id: string;
  updated_at?: string;
}

export interface PenghuniRecord {
  id: string;
  nik?: string;
  kode_wilayah: string;
  unit_id: string;
  nomor_rumah: string;
  tipe_rumah: HouseType;
  nama: string;
  jabatan: string;
  golongan: 'Manager' | 'Staff' | 'Mandor' | 'Non Mandor' | 'Outsourcing' | 'BHL' | 'Lainnya';
  status_nikah: 'Menikah' | 'Lajang';
  jenis_karyawan: 'Tempatan' | 'Lokal' | 'Kontraktor';
  status_huni: 'Aktif' | 'Keluar' | 'Mutasi';
  butuh_rumah: boolean;
  tanggal_masuk: string;
  tanggal_keluar: string;
  catatan: string;
  foto_url?: string;
  foto_drive_file_id?: string;
  is_trial: boolean;
  trial_batch_id: string;
  updated_at?: string;
}


export interface KelayakanWeightItem {
  id: string;
  tipe_rumah: HouseType;
  komponen: string;
  bobot: number;
  skor_baik: number;
  skor_rusak_ringan: number;
  skor_rusak_sedang: number;
  skor_rusak_berat: number;
  updated_at?: string;
}

export interface VisitRecord {
  id: string;
  kode_wilayah: string;
  unit_id?: string;
  tipe_rumah?: HouseType;
  nomor_rumah?: string;
  temuan_json?: string;
  tanggal_kunjungan: string;
  pic_visitor: string;
  ringkasan_temuan: string;
  tindak_lanjut: string;
  status: 'Selesai' | 'Tindak Lanjut' | 'Terjadwal';
  is_trial: boolean;
  trial_batch_id: string;
  updated_at?: string;
}

export interface BudgetRecord {
  id: string;
  kode_wilayah: string;
  tahun: number;
  kategori: string;
  nominal: number;
  keterangan: string;
  status: 'Realisasi' | 'Rencana' | 'Pengajuan';
  is_trial: boolean;
  trial_batch_id: string;
  updated_at?: string;
}

export interface MapBlockRecord {
  id: string;
  unit_id?: string;
  kode_wilayah: string;
  objek_id: string;
  label: string;
  jenis_objek: 'rumah' | 'jalan' | 'pohon' | 'pos_satpam' | 'kantor' | 'fasum';
  tipe_rumah?: HouseType;
  pos_x: number;
  pos_z: number;
  rotasi: number; // 0, 90, 180, 270
  status_warna: 'baik' | 'ringan' | 'berat' | 'netral';
  is_trial: boolean;
  trial_batch_id: string;
  updated_at?: string;
}

export type RepairWorkflowStatus =
  | 'PENDING_KTU'
  | 'PENDING_HRPA'
  | 'PENDING_HROPS'
  | 'REVISION_KTU'
  | 'APPROVED'
  | 'REJECTED';

export interface RepairReportLineRecord {
  item_id: string;
  item_name: string;
  item_kind: 'INVENTARIS' | 'KELAYAKAN';
  system_qty: number;
  available_qty: number;
  qty_baik: number;
  qty_rusak_ringan: number;
  qty_rusak_berat: number;
  prioritas: 'Rendah' | 'Sedang' | 'Tinggi';
  keterangan: string;
  foto_url?: string;
  foto_drive_file_id?: string;
}

export interface RepairRequestRecord {
  id: string;
  kode_wilayah: string;
  unit_id: string;
  nomor_rumah: string;
  pelapor: string;
  kategori: string;
  deskripsi: string;
  prioritas: 'Rendah' | 'Sedang' | 'Tinggi';
  foto_url: string;
  status: string;
  source: 'QR_PUBLIC' | 'INTERNAL';
  created_at: string;
  updated_at?: string;
  workflow_status?: RepairWorkflowStatus | string;
  reporter_position?: string;
  selfie_url?: string;
  selfie_drive_file_id?: string;
  registered_name?: string;
  registered_nik?: string;
  registered_position?: string;
  identity_match?: 'COCOK' | 'TIDAK_COCOK' | 'TIDAK_DITEMUKAN' | string;
  inventory_items_json?: string;
  kelayakan_items_json?: string;
  workflow_history_json?: string;
  revision_note?: string;
  ktu_name?: string;
  ktu_action?: string;
  ktu_note?: string;
  ktu_at?: string;
  hrpa_name?: string;
  hrpa_action?: string;
  hrpa_note?: string;
  hrpa_at?: string;
  hrops_name?: string;
  hrops_action?: string;
  hrops_note?: string;
  hrops_at?: string;
  approved_at?: string;
  master_applied_at?: string;
}

export interface TrialRegistryRecord {
  trial_batch_id: string;
  label: string;
  created_by: string;
  created_at: string;
  status: 'Aktif' | 'Dihapus';
}

export interface AuditLogRecord {
  id: string;
  timestamp: string;
  username: string;
  role: string;
  action: string;
  module: string;
  summary: string;
  details_json?: string;
}

export interface HeadcountMatrixRow {
  golongan: string;
  lajang: number;
  menikah: number;
  kebutuhan_lajang: number;
  kebutuhan_menikah: number;
  kebutuhan_rumah: number;
  aktual_rumah: number;
  selisih: number;
}

export type CollectionKey =
  | 'wilayah'
  | 'summaries'
  | 'units'
  | 'inventoryTemplates'
  | 'inventoryItems'
  | 'kelayakanItems'
  | 'kelayakanWeights'
  | 'penghuni'
  | 'visits'
  | 'budgets'
  | 'mapBlocks'
  | 'repairRequests'
  | 'trialRegistry';

export interface AppDatabase {
  wilayah: WilayahRecord[];
  summaries: SummaryWilayahRecord[];
  units: UnitRecord[];
  inventoryTemplates: InventoryTemplateItem[];
  inventoryItems: InventoryDetailItem[];
  kelayakanItems: KelayakanDetailItem[];
  kelayakanWeights: KelayakanWeightItem[];
  penghuni: PenghuniRecord[];
  visits: VisitRecord[];
  budgets: BudgetRecord[];
  mapBlocks: MapBlockRecord[];
  repairRequests: RepairRequestRecord[];
  trialRegistry: TrialRegistryRecord[];
  users: AuthUser[];
  auditLogs: AuditLogRecord[];
}

export interface DraftChange {
  id: string;
  collection: CollectionKey;
  op: 'upsert' | 'delete';
  recordId: string;
  kode_wilayah?: string;
  label: string;
  detail: string;
  data?: Record<string, unknown>;
  createdAt: string;
}

export type PageKey =
  | 'dashboard'
  | 'perumahan'
  | 'inventaris'
  | 'kelayakan'
  | 'penghuni'
  | 'monitoring'
  | 'peta'
  | 'excel'
  | 'pengaturan';
