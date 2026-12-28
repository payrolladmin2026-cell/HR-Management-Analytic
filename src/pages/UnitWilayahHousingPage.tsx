import React, { useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  ArrowLeft, Building2, House, PackageCheck, ShieldCheck, Users, Search,
  Plus, Download, Upload, ChevronRight, QrCode, Edit3, Trash2,
  Layers, Save, FileSpreadsheet, Camera, Image as ImageIcon, Loader2
} from 'lucide-react';
import { useData } from '../context/DataDraftContext';
import { useAuth } from '../context/AuthContext';
import { GlassCard, StatusBadge, EmptyState, MiniProgressBar } from '../components/GlassCard';
import { Modal } from '../components/Modal';
import { QrModal } from '../components/QrModal';
import { APP_CONFIG } from '../config/appConfig';
import { uploadPhotoGas } from '../services/gasApi';
import { KELAYAKAN_COMPONENTS } from '../data/templates';
import {
  buildUid, calcInventoryItemAchievement, fmtPct, summarizeInventoryUnit,
  summarizeKelayakanUnit, validateKelayakanRow
} from '../services/analytics';
import {
  HouseType, UnitRecord, InventoryDetailItem, InventoryTemplateItem,
  KelayakanDetailItem, KelayakanUnitPhoto, PenghuniRecord, CollectionKey
} from '../types/housing';

type ModuleKey = 'perumahan' | 'inventaris' | 'kelayakan' | 'penghuni';

type ImportRow = {
  collection: CollectionKey;
  record: {
    id: string;
    kode_wilayah?: string;
  };
  label: string;
  detail: string;
};

const MODULES: Array<{
  key: ModuleKey;
  title: string;
  description: string;
  icon: React.ReactNode;
  tint: string;
}> = [
  {
    key: 'perumahan',
    title: 'Data Perumahan',
    description: 'Daftar dan kelola unit rumah berdasarkan wilayah.',
    icon: <House className="h-6 w-6" />,
    tint: 'emerald'
  },
  {
    key: 'inventaris',
    title: 'Inventaris',
    description: 'Checklist kelengkapan barang setiap unit rumah.',
    icon: <PackageCheck className="h-6 w-6" />,
    tint: 'blue'
  },
  {
    key: 'kelayakan',
    title: 'Kelayakan',
    description: 'Periksa kondisi komponen bangunan per unit.',
    icon: <ShieldCheck className="h-6 w-6" />,
    tint: 'amber'
  },
  {
    key: 'penghuni',
    title: 'Data Penghuni',
    description: 'Kelola penghuni yang menempati unit rumah.',
    icon: <Users className="h-6 w-6" />,
    tint: 'violet'
  },
];

const HOUSE_TYPES: HouseType[] = ['GH', 'CM', 'C', 'D', 'D+', 'E'];

const clean = (v: unknown) => String(v ?? '').trim();

const norm = (v: unknown) =>
  clean(v).toLowerCase().replace(/[\s_/-]+/g, '');

const n = (v: unknown) => {
  const out = Number(v);
  return Number.isFinite(out) ? Math.max(0, out) : 0;
};

const formatPctId = (value: number) =>
  `${(Number.isFinite(value) ? value : 0).toLocaleString('id-ID', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })}%`;

const parseKelayakanPhotos = (raw?: string): KelayakanUnitPhoto[] => {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is KelayakanUnitPhoto =>
      Boolean(
        item &&
        Number.isFinite(Number(item.unit_index)) &&
        typeof item.drive_file_id === 'string' &&
        typeof item.foto_url === 'string'
      )
    );
  } catch {
    return [];
  }
};

const compressCameraPhoto = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      try {
        const maxSide = 1600;
        const scale = Math.min(1, maxSide / Math.max(image.naturalWidth, image.naturalHeight));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
        const context = canvas.getContext('2d');
        if (!context) throw new Error('Browser tidak dapat memproses foto kamera.');
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      } catch (error) {
        reject(error);
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    };
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('File foto tidak dapat dibaca.'));
    };
    image.src = objectUrl;
  });

const driveImagePreview = (photo: KelayakanUnitPhoto) =>
  photo.drive_file_id
    ? `https://drive.google.com/uc?export=view&id=${encodeURIComponent(photo.drive_file_id)}`
    : photo.foto_url;

// Validasi angka bilangan bulat non-negatif dari Excel.
const parseOptionalCount = (value: unknown): number | null => {
  const raw = clean(value);

  // Kolom kosong dianggap 0 agar template lama tetap kompatibel.
  if (!raw) return 0;

  const parsed = Number(raw.replace(',', '.'));

  if (!Number.isSafeInteger(parsed) || parsed < 0) {
    return null;
  }

  return parsed;
};

export const UnitWilayahHousingPage: React.FC<{
  initialWilayah?: string | null;
  onOpenQrPublic: (qrId: string) => void;
}> = ({ initialWilayah = null, onOpenQrPublic }) => {

  const { db, showTrial, queueUpsert, queueDelete } = useData();

  const { user, session, canEdit, isAdmin, canAccessWilayah } = useAuth();

  // HROPS hanya membaca master standar.
  // Admin, HRPA, dan KTU tetap mengikuti izin operasional masing-masing.
  const canEditOperational = canEdit && user?.role !== 'HROPS';

  const fileRef = useRef<HTMLInputElement>(null);
  const standardFileRef = useRef<HTMLInputElement>(null);
  const kelayakanPhotoInputRefs = useRef<Record<number, HTMLInputElement | null>>({});

  const [module, setModule] = useState<ModuleKey | null>(null);

  const [inventorySection, setInventorySection] = useState<'units' | 'standards'>('units');

  const [standardType, setStandardType] = useState<HouseType | null>(null);

  const [wilayah, setWilayah] = useState<string | null>(initialWilayah);

  const [type, setType] = useState<HouseType | null>(null);

  const [unitId, setUnitId] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [detailSearch, setDetailSearch] = useState('');
  const [kelayakanPhotos, setKelayakanPhotos] = useState<KelayakanUnitPhoto[]>([]);
  const [photoUploadingUnit, setPhotoUploadingUnit] = useState<number | null>(null);

  const [unitModal, setUnitModal] = useState(false);
  const [editingUnit, setEditingUnit] = useState<UnitRecord | null>(null);

  const [inventoryModal, setInventoryModal] = useState<InventoryDetailItem | null>(null);

  const [kelayakanModal, setKelayakanModal] = useState<KelayakanDetailItem | null>(null);



  const [penghuniModal, setPenghuniModal] = useState(false);
  const [penghuniPhotoBase64, setPenghuniPhotoBase64] = useState('');
  const [penghuniPhotoMime, setPenghuniPhotoMime] = useState('image/jpeg');
  const [uploadingPenghuniPhoto, setUploadingPenghuniPhoto] = useState(false);

  const [templateModal, setTemplateModal] = useState<InventoryTemplateItem | null>(null);

  const [qrUnit, setQrUnit] = useState<UnitRecord | null>(null);

  const [importPreview, setImportPreview] = useState<{
    module: ModuleKey;
    rows: ImportRow[];
    errors: string[];
    fileName: string;
  } | null>(null);

  // Pratinjau khusus Import Standar Inventaris.
  const [standardImportPreview, setStandardImportPreview] = useState<{
    rows: InventoryTemplateItem[];
    errors: string[];
    fileName: string;
  } | null>(null);

  const [unitForm, setUnitForm] = useState({
    nomor_rumah: '',
    tipe_rumah: 'D' as HouseType,
    kategori_mess: 'Mess Staff / Couple',
    jumlah_kamar: '2',
    jumlah_km: '1',
    kapasitas: '2',
    jarak_pabrik: '',
    status_unit: 'Kosong' as UnitRecord['status_unit'],
    catatan: ''
  });

  const [invForm, setInvForm] = useState({
    qty_baik: '0',
    qty_service: '0',
    qty_rusak: '0',
    qty_hilang: '0',
    keterangan: ''
  });

  const [kelForm, setKelForm] = useState({
    rusak_berat: '0',
    rusak_ringan: '0',
    baik: '0',
    keterangan: ''
  });



  const [pghForm, setPghForm] = useState({
    nik: '',
    nama: '',
    jabatan: '',
    golongan: 'Staff' as PenghuniRecord['golongan'],
    status_nikah: 'Lajang' as PenghuniRecord['status_nikah'],
    jenis_karyawan: 'Tempatan' as PenghuniRecord['jenis_karyawan']
  });

  const [templateForm, setTemplateForm] = useState({
    spesifikasi: '',
    masa_pakai: '',
    qty_standar: '1',
    bobot: '0',
    status_wajib: 'Need To Have' as InventoryTemplateItem['status_wajib']
  });


  // ============================================================
  // DATA DAN FILTER
  // ============================================================

  const allowedWilayah = useMemo(
    () =>
      db.wilayah
        .filter(
          (w) =>
            w.status_aktif === 'Aktif' &&
            canAccessWilayah(w.kode_wilayah)
        )
        .filter((w) => showTrial || !w.is_trial)
        .sort((a, b) => a.kode_wilayah.localeCompare(b.kode_wilayah)),
    [db.wilayah, canAccessWilayah, showTrial]
  );

  const selectedUnit = useMemo(
    () => db.units.find((u) => u.id === unitId) || null,
    [db.units, unitId]
  );

  const moduleUnits = useMemo(
    () =>
      db.units.filter(
        (u) =>
          u.kode_wilayah === wilayah &&
          (!type || u.tipe_rumah === type) &&
          (showTrial || !u.is_trial)
      ),
    [db.units, wilayah, type, showTrial]
  );

  // Pada modul Kelayakan, jika hanya ada satu unit pada wilayah + tipe yang
  // sedang dibuka, gunakan unit tersebut sebagai konteks rekap tanpa
  // menghilangkan kartu pilih unit. Jika unit lebih dari satu, pengguna
  // tetap harus memilih kartu agar rekap tidak mencampur beberapa rumah.
  const kelayakanDisplayUnit = useMemo(() => {
    if (selectedUnit) return selectedUnit;
    if (module !== 'kelayakan' || !wilayah || !type) return null;
    return moduleUnits.length === 1 ? moduleUnits[0] : null;
  }, [selectedUnit, module, wilayah, type, moduleUnits]);

  const unitsInRegion = useMemo(
    () =>
      db.units.filter(
        (u) =>
          u.kode_wilayah === wilayah &&
          (showTrial || !u.is_trial)
      ),
    [db.units, wilayah, showTrial]
  );

  const inventoryForUnit = useMemo(
    () =>
      selectedUnit
        ? db.inventoryItems.filter(
            (i) =>
              i.unit_id === selectedUnit.id &&
              (showTrial || !i.is_trial)
          )
        : [],
    [db.inventoryItems, selectedUnit, showTrial]
  );

  const templatesForUnit = useMemo(
    () =>
      selectedUnit
        ? db.inventoryTemplates
            .filter((t) => t.tipe_rumah === selectedUnit.tipe_rumah)
            .sort((a, b) => a.no_urut - b.no_urut)
        : [],
    [db.inventoryTemplates, selectedUnit]
  );

  const kelayakanForUnit = useMemo(
    () =>
      kelayakanDisplayUnit
        ? db.kelayakanItems.filter(
            (k) =>
              k.unit_id === kelayakanDisplayUnit.id &&
              (showTrial || !k.is_trial)
          )
        : [],
    [db.kelayakanItems, kelayakanDisplayUnit, showTrial]
  );

  const penghuniForUnit = useMemo(
    () =>
      selectedUnit
        ? db.penghuni.filter(
            (p) =>
              p.unit_id === selectedUnit.id &&
              (showTrial || !p.is_trial)
          )
        : [],
    [db.penghuni, selectedUnit, showTrial]
  );

  const normalizedDetailSearch = detailSearch.trim().toLocaleLowerCase('id-ID');

  const filteredInventoryForUnit = useMemo(
    () => inventoryForUnit.filter((item) =>
      !normalizedDetailSearch ||
      `${item.nama_barang} ${item.spesifikasi} ${item.keterangan} ${item.status_item}`
        .toLocaleLowerCase('id-ID')
        .includes(normalizedDetailSearch)
    ),
    [inventoryForUnit, normalizedDetailSearch]
  );

  const filteredKelayakanForUnit = useMemo(
    () => kelayakanForUnit.filter((item) =>
      !normalizedDetailSearch ||
      `${item.komponen} ${item.satuan} ${item.keterangan}`
        .toLocaleLowerCase('id-ID')
        .includes(normalizedDetailSearch)
    ),
    [kelayakanForUnit, normalizedDetailSearch]
  );

  const filteredPenghuniForUnit = useMemo(
    () => penghuniForUnit.filter((person) =>
      !normalizedDetailSearch ||
      `${person.nama} ${person.nik || ''} ${person.jabatan} ${person.golongan} ${person.status_nikah} ${person.jenis_karyawan} ${person.status_huni}`
        .toLocaleLowerCase('id-ID')
        .includes(normalizedDetailSearch)
    ),
    [penghuniForUnit, normalizedDetailSearch]
  );

  const activeResidentCount = penghuniForUnit.filter((person) => person.status_huni === 'Aktif').length;
  const vacantResidentSlots = selectedUnit && Number(selectedUnit.kapasitas) > 0
    ? Math.max(0, Number(selectedUnit.kapasitas) - activeResidentCount)
    : 0;

  const canSeeTemplates =
    user?.role === 'Admin' || user?.role === 'HROPS';

  const canEditTemplates = isAdmin;

  const moduleName =
    MODULES.find((m) => m.key === module)?.title ||
    'Unit Wilayah Housing';


  // ============================================================
  // NAVIGASI
  // ============================================================

  const goHome = () => {
    setModule(null);
    setWilayah(null);
    setType(null);
    setUnitId(null);
    setSearch('');
    setDetailSearch('');
    setImportPreview(null);
    setStandardImportPreview(null);
    setInventorySection('units');
    setStandardType(null);
  };

  const goToModule = (m: ModuleKey) => {
    setModule(m);

    setWilayah(
      initialWilayah &&
      allowedWilayah.some((w) => w.kode_wilayah === initialWilayah)
        ? initialWilayah
        : null
    );

    setType(null);
    setUnitId(null);
    setSearch('');
    setDetailSearch('');
    setImportPreview(null);
    setStandardImportPreview(null);
    setInventorySection('units');
    setStandardType(null);
  };

  const switchModuleFromUnit = (m: ModuleKey) => {
    setModule(m);
    setSearch('');
    setDetailSearch('');
    setImportPreview(null);
    setStandardImportPreview(null);
    setInventorySection('units');
    setStandardType(null);
  };

  const goRegion = (kode: string) => {
    setWilayah(kode);
    setType(null);
    setUnitId(null);
    setSearch('');
    setDetailSearch('');
  };

  const goType = (houseType: HouseType) => {
    setType(houseType);
    setUnitId(null);
    setSearch('');
    setDetailSearch('');
  };

  const back = () => {
    if (unitId) {
      setUnitId(null);
      setDetailSearch('');
    } else if (type) {
      setType(null);
    } else if (wilayah) {
      setWilayah(null);
    } else if (standardType) {
      setStandardType(null);
    } else if (module) {
      goHome();
    }
  };


  // ============================================================
  // DATA PERUMAHAN
  // ============================================================

  const openAddUnit = () => {
    setEditingUnit(null);

    setUnitForm({
      nomor_rumah: '',
      tipe_rumah: type || 'D',
      kategori_mess: 'Mess Staff / Couple',
      jumlah_kamar: '2',
      jumlah_km: '1',
      kapasitas: '2',
      jarak_pabrik: '',
      status_unit: 'Kosong',
      catatan: ''
    });

    setUnitModal(true);
  };

  const openEditUnit = (u: UnitRecord) => {
    setEditingUnit(u);

    setUnitForm({
      nomor_rumah: u.nomor_rumah,
      tipe_rumah: u.tipe_rumah,
      kategori_mess: u.kategori_mess,
      jumlah_kamar: String(u.jumlah_kamar ?? 0),
      jumlah_km: String(u.jumlah_km ?? 0),
      kapasitas: String(u.kapasitas ?? 0),
      jarak_pabrik: u.jarak_pabrik,
      status_unit: u.status_unit,
      catatan: u.catatan
    });

    setUnitModal(true);
  };

  const saveUnit = (e: React.FormEvent) => {
    e.preventDefault();

    if (!wilayah || !unitForm.nomor_rumah.trim()) return;

    const number = unitForm.nomor_rumah.trim().toUpperCase();

    const duplicate = db.units.find(
      (u) =>
        u.kode_wilayah === wilayah &&
        u.tipe_rumah === unitForm.tipe_rumah &&
        u.nomor_rumah.toUpperCase() === number &&
        u.id !== editingUnit?.id
    );

    if (duplicate) {
      window.alert(
        'Nomor rumah tersebut sudah terdaftar pada wilayah dan tipe yang sama.'
      );
      return;
    }

    const rec: UnitRecord = {
      id: editingUnit?.id || buildUid(`UNIT-${wilayah}`),
      kode_wilayah: wilayah,
      nomor_rumah: number,
      tipe_rumah: unitForm.tipe_rumah,
      kategori_mess: unitForm.kategori_mess,
      jumlah_kamar: n(unitForm.jumlah_kamar),
      jumlah_km: n(unitForm.jumlah_km),
      kapasitas: n(unitForm.kapasitas),
      jarak_pabrik: unitForm.jarak_pabrik.trim(),
      status_unit: unitForm.status_unit,
      qr_id:
        editingUnit?.qr_id ||
        `QR-${wilayah}-${unitForm.tipe_rumah}-${number}`,
      catatan: unitForm.catatan.trim(),
      is_trial: editingUnit?.is_trial || false,
      trial_batch_id: editingUnit?.trial_batch_id || '',
    };

    queueUpsert(
      'units',
      rec,
      `Unit ${wilayah} ${number}`,
      `Tipe ${rec.tipe_rumah} · ${rec.status_unit}`
    );

    setUnitModal(false);
    setUnitId(rec.id);
    setType(rec.tipe_rumah);
  };


  // ============================================================
  // INVENTARIS CHECKLIST
  // ============================================================

  const createInventoryChecklist = () => {
    if (!selectedUnit) return;

    if (!templatesForUnit.length) {
      window.alert(
        `Standar inventaris tipe ${selectedUnit.tipe_rumah} belum tersedia. Lengkapi master terlebih dahulu.`
      );
      return;
    }

    const inventoryKey = (name: string, specification: string) =>
      `${norm(name)}|${norm(specification)}`;

    const existing = new Set(
      inventoryForUnit.map((x) =>
        inventoryKey(x.nama_barang, x.spesifikasi || '')
      )
    );

    const missing = templatesForUnit.filter(
      (t) =>
        !existing.has(
          inventoryKey(t.nama_barang, t.spesifikasi || '')
        )
    );

    missing.forEach((tpl) => {
      const rec: InventoryDetailItem = {
        id: buildUid(`INV-${selectedUnit.kode_wilayah}`),
        kode_wilayah: selectedUnit.kode_wilayah,
        unit_id: selectedUnit.id,
        nomor_rumah: selectedUnit.nomor_rumah,
        tipe_rumah: selectedUnit.tipe_rumah,
        nama_barang: tpl.nama_barang,
        masa_pakai: tpl.masa_pakai,
        spesifikasi: tpl.spesifikasi,
        qty_standar: tpl.qty_standar,
        bobot: tpl.bobot,
        qty_baik: 0,
        qty_service: 0,
        qty_rusak: 0,
        qty_hilang: 0,
        qty_belum_ada: tpl.qty_standar,
        status_item: tpl.status_wajib,
        keterangan: '',
        periode: '',
        is_trial: false,
        trial_batch_id: '',
      };

      queueUpsert(
        'inventoryItems',
        rec,
        `Checklist ${selectedUnit.nomor_rumah} · ${rec.nama_barang}`,
        `Standar ${rec.qty_standar}`
      );
    });
  };

  const openInventoryEdit = (item: InventoryDetailItem) => {
    setInventoryModal(item);

    setInvForm({
      qty_baik: String(item.qty_baik ?? 0),
      qty_service: String(item.qty_service ?? 0),
      qty_rusak: String(item.qty_rusak ?? 0),
      qty_hilang: String(item.qty_hilang ?? 0),
      keterangan: item.keterangan
    });
  };

  const saveInventory = (e: React.FormEvent) => {
    e.preventDefault();

    if (!inventoryModal) return;

    const aktual =
      n(invForm.qty_baik) +
      n(invForm.qty_service) +
      n(invForm.qty_rusak) +
      n(invForm.qty_hilang);

    const updated: InventoryDetailItem = {
      ...inventoryModal,
      qty_baik: n(invForm.qty_baik),
      qty_service: n(invForm.qty_service),
      qty_rusak: n(invForm.qty_rusak),
      qty_hilang: n(invForm.qty_hilang),
      qty_belum_ada: Math.max(
        0,
        inventoryModal.qty_standar - aktual
      ),
      status_item:
        aktual === 0 ? 'Tidak Ada' : inventoryModal.status_item,
      keterangan: invForm.keterangan.trim(),
    };

    queueUpsert(
      'inventoryItems',
      updated,
      `Inventaris ${updated.nomor_rumah} · ${updated.nama_barang}`,
      `Aktual ${aktual}/${updated.qty_standar}`
    );

    setInventoryModal(null);
  };


  // ============================================================
  // CHECKLIST KELAYAKAN
  // ============================================================

  const createKelayakanChecklist = () => {
    if (!selectedUnit) return;

    const existing = new Set(
      kelayakanForUnit.map((x) => x.komponen.toLowerCase())
    );

    const missing = KELAYAKAN_COMPONENTS.filter(
      (c) =>
        c.jumlahByType[selectedUnit.tipe_rumah] > 0 &&
        !existing.has(c.komponen.toLowerCase())
    );

    missing.forEach((c) => {
      const rec: KelayakanDetailItem = {
        id: buildUid(`KEL-${selectedUnit.kode_wilayah}`),
        kode_wilayah: selectedUnit.kode_wilayah,
        unit_id: selectedUnit.id,
        nomor_rumah: selectedUnit.nomor_rumah,
        tipe_rumah: selectedUnit.tipe_rumah,
        komponen: c.komponen,
        jumlah: c.jumlahByType[selectedUnit.tipe_rumah],
        satuan: c.satuan,
        rusak_berat: 0,
        rusak_sedang: 0,
        rusak_ringan: 0,
        baik: 0,
        keterangan: '',
        tanggal_cek: '',
        is_trial: false,
        trial_batch_id: '',
      };

      queueUpsert(
        'kelayakanItems',
        rec,
        `Kelayakan ${selectedUnit.nomor_rumah} · ${rec.komponen}`,
        `Standar ${rec.jumlah} ${rec.satuan}`
      );
    });
  };

  const openKelayakanEdit = (item: KelayakanDetailItem) => {
    setKelayakanModal(item);
    setKelayakanPhotos(parseKelayakanPhotos(item.foto_unit_json));

    setKelForm({
      rusak_berat: String(item.rusak_berat ?? 0),
      rusak_ringan: String(item.rusak_ringan ?? 0),
      baik: String(item.baik ?? 0),
      keterangan: item.keterangan
    });
  };

  const handleKelayakanPhotoChange = async (unitIndex: number, file?: File) => {
    if (!file || !kelayakanModal) return;

    if (!session?.token) {
      window.alert('Login melalui akun Cloud diperlukan agar foto dapat disimpan ke Google Drive.');
      return;
    }

    if (!file.type.startsWith('image/')) {
      window.alert('File yang dipilih harus berupa foto.');
      return;
    }

    const capturedAt = new Date().toISOString();
    setPhotoUploadingUnit(unitIndex);

    try {
      const compressedDataUrl = await compressCameraPhoto(file);
      const safeComponent = kelayakanModal.komponen
        .replace(/[^a-z0-9]+/gi, '_')
        .replace(/^_+|_+$/g, '');
      const fileName = `KEL_${kelayakanModal.kode_wilayah}_${kelayakanModal.nomor_rumah}_${safeComponent}_${unitIndex}_${Date.now()}.jpg`;
      const result = await uploadPhotoGas(
        session.token,
        fileName,
        'image/jpeg',
        compressedDataUrl
      );

      if (!result.ok || !result.id || !result.url) {
        throw new Error(result.error || 'Foto gagal disimpan ke Google Drive.');
      }

      const label = `${kelayakanModal.komponen} ${unitIndex}`;
      const nextPhotos: KelayakanUnitPhoto[] = [
        ...kelayakanPhotos.filter((photo) => photo.unit_index !== unitIndex),
        {
          unit_index: unitIndex,
          label,
          drive_file_id: result.id,
          foto_url: result.url,
          captured_at: capturedAt,
          uploaded_at: new Date().toISOString(),
        },
      ].sort((a, b) => a.unit_index - b.unit_index);

      const updatedRecord: KelayakanDetailItem = {
        ...kelayakanModal,
        foto_unit_json: JSON.stringify(nextPhotos),
      };

      setKelayakanPhotos(nextPhotos);
      setKelayakanModal(updatedRecord);
      queueUpsert(
        'kelayakanItems',
        updatedRecord,
        `Foto ${label} · ${updatedRecord.nomor_rumah}`,
        'Dokumentasi foto unit komponen tersimpan di Google Drive.'
      );
    } catch (error) {
      window.alert(error instanceof Error ? error.message : String(error));
    } finally {
      setPhotoUploadingUnit(null);
      const input = kelayakanPhotoInputRefs.current[unitIndex];
      if (input) input.value = '';
    }
  };

  const saveKelayakan = (e: React.FormEvent) => {
    e.preventDefault();

    if (!kelayakanModal) return;

    const berat = n(kelForm.rusak_berat);
    const ringan = n(kelForm.rusak_ringan);
    const baik = n(kelForm.baik);

    if (
      ![berat, ringan, baik].every(Number.isSafeInteger)
    ) {
      window.alert('Jumlah kondisi harus berupa bilangan bulat.');
      return;
    }

    if (berat + ringan + baik !== kelayakanModal.jumlah) {
      window.alert(
        `Jumlah ketiga kondisi harus sama dengan standar ${kelayakanModal.jumlah}.`
      );
      return;
    }

    const updated: KelayakanDetailItem = {
      ...kelayakanModal,
      rusak_berat: berat,
      rusak_ringan: ringan,
      baik,
      // Setelah diperiksa ulang, data menggunakan tiga kondisi.
      rusak_sedang: 0,
      keterangan: kelForm.keterangan.trim(),
      tanggal_cek: new Date().toISOString().slice(0, 10),
      foto_unit_json: JSON.stringify(kelayakanPhotos)
    };

    queueUpsert(
      'kelayakanItems',
      updated,
      `Kelayakan ${updated.nomor_rumah} · ${updated.komponen}`,
      `RB ${berat}, RR ${ringan}, Baik ${baik}`
    );

    setKelayakanModal(null);
  };

  const handlePenghuniPhoto = (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      window.alert('Lampiran harus berupa file gambar.');
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      window.alert('Ukuran foto maksimal 8 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setPenghuniPhotoBase64(String(reader.result || ''));
      setPenghuniPhotoMime(file.type || 'image/jpeg');
    };
    reader.onerror = () => window.alert('Foto tidak dapat dibaca.');
    reader.readAsDataURL(file);
  };

  const savePenghuni = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!selectedUnit || !pghForm.nama.trim()) return;
    if (Number(selectedUnit.kapasitas) > 0 && penghuniForUnit.filter((person) => person.status_huni === 'Aktif').length >= Number(selectedUnit.kapasitas)) {
      window.alert(`Kapasitas ${selectedUnit.nomor_rumah} sudah penuh (${selectedUnit.kapasitas} orang).`);
      return;
    }

    setUploadingPenghuniPhoto(true);
    let fotoUrl = '';
    let fotoDriveFileId = '';
    if (penghuniPhotoBase64 && session?.token) {
      const uploaded = await uploadPhotoGas(session.token, `PENGHUNI_${selectedUnit.kode_wilayah}_${selectedUnit.nomor_rumah}_${Date.now()}.jpg`, penghuniPhotoMime, penghuniPhotoBase64);
      if (!uploaded.ok) {
        setUploadingPenghuniPhoto(false);
        window.alert(uploaded.error || 'Foto penghuni gagal disimpan ke Google Drive.');
        return;
      }
      fotoUrl = String(uploaded.url || '');
      fotoDriveFileId = String(uploaded.id || '');
    }

    const rec: PenghuniRecord = {
      id: buildUid('PGH'),
      nik: pghForm.nik.trim(),
      kode_wilayah: selectedUnit.kode_wilayah,
      unit_id: selectedUnit.id,
      nomor_rumah: selectedUnit.nomor_rumah,
      tipe_rumah: selectedUnit.tipe_rumah,
      nama: pghForm.nama.trim(),
      jabatan: pghForm.jabatan.trim() || '-',
      golongan: pghForm.golongan,
      status_nikah: pghForm.status_nikah,
      jenis_karyawan: pghForm.jenis_karyawan,
      status_huni: 'Aktif',
      butuh_rumah: true,
      tanggal_masuk: new Date().toISOString().slice(0, 10),
      tanggal_keluar: '',
      catatan: '',
      foto_url: fotoUrl,
      foto_drive_file_id: fotoDriveFileId,
      is_trial: false,
      trial_batch_id: '',
    };

    queueUpsert(
      'penghuni',
      rec,
      `Penghuni ${selectedUnit.nomor_rumah}`,
      rec.nama
    );

    setPenghuniModal(false);
    setPenghuniPhotoBase64('');
    setPenghuniPhotoMime('image/jpeg');
    setUploadingPenghuniPhoto(false);

    setPghForm({
      nik: '',
      nama: '',
      jabatan: '',
      golongan: 'Staff',
      status_nikah: 'Lajang',
      jenis_karyawan: 'Tempatan'
    });
  };


  // ============================================================
  // EXPORT TEMPLATE OPERASIONAL
  // ============================================================

  const downloadTemplate = () => {
    if (!module) return;

    const wb = XLSX.utils.book_new();

    const aoa: unknown[][] = [];

    if (module === 'perumahan') {
      aoa.push([
        'Wilayah',
        'Tipe Rumah',
        'Nomor Rumah',
        'Jumlah Kamar',
        'Jumlah Kamar Mandi',
        'Keterangan'
      ]);
    }

    if (module === 'inventaris') {
      aoa.push([
        'Wilayah',
        'Tipe Rumah',
        'Nomor Rumah',
        'Nama Inventaris',
        'Spesifikasi',
        'Qty Baik',
        'Qty Service',
        'Qty Rusak',
        'Qty Hilang',
        'Keterangan'
      ]);

      const relevantUnits = selectedUnit
        ? [selectedUnit]
        : wilayah
          ? moduleUnits
          : db.units.filter(
              (u) =>
                canAccessWilayah(u.kode_wilayah) &&
                (showTrial || !u.is_trial)
            );

      relevantUnits.forEach((u) => {
        db.inventoryTemplates
          .filter((t) => t.tipe_rumah === u.tipe_rumah)
          .sort((a, b) => a.no_urut - b.no_urut)
          .forEach((t) => {
            aoa.push([
              u.kode_wilayah,
              u.tipe_rumah,
              u.nomor_rumah,
              t.nama_barang,
              t.spesifikasi,
              0,
              0,
              0,
              0,
              ''
            ]);
          });
      });
    }

    if (module === 'kelayakan') {
      aoa.push([
        'Wilayah',
        'Tipe Rumah',
        'Nomor Rumah',
        'Komponen',
        'Rusak Berat',
        'Rusak Ringan',
        'Baik',
        'Keterangan'
      ]);

      const relevantUnits = selectedUnit
        ? [selectedUnit]
        : wilayah
          ? moduleUnits
          : db.units.filter(
              (u) =>
                canAccessWilayah(u.kode_wilayah) &&
                (showTrial || !u.is_trial)
            );

      relevantUnits.forEach((u) => {
        KELAYAKAN_COMPONENTS
          .filter((c) => c.jumlahByType[u.tipe_rumah] > 0)
          .forEach((c) => {
            aoa.push([
              u.kode_wilayah,
              u.tipe_rumah,
              u.nomor_rumah,
              c.komponen,
              0,
              0,
              0,
              ''
            ]);
          });
      });
    }

    if (module === 'penghuni') {
      aoa.push([
        'Wilayah',
        'Tipe Rumah',
        'Nomor Rumah',
        'NIK / ID Karyawan',
        'Nama Penghuni',
        'Jabatan',
        'Golongan',
        'Status Nikah',
        'Jenis Karyawan'
      ]);

      const relevantUnits = selectedUnit
        ? [selectedUnit]
        : wilayah
          ? moduleUnits
          : db.units.filter(
              (u) =>
                canAccessWilayah(u.kode_wilayah) &&
                (showTrial || !u.is_trial)
            );

      relevantUnits.forEach((u) => {
        aoa.push([
          u.kode_wilayah,
          u.tipe_rumah,
          u.nomor_rumah,
          '',
          '',
          '',
          '',
          '',
          ''
        ]);
      });
    }

    const ws = XLSX.utils.aoa_to_sheet(aoa);

    ws['!cols'] = (aoa[0] || []).map(() => ({ wch: 22 }));

    XLSX.utils.book_append_sheet(
      wb,
      ws,
      module === 'perumahan'
        ? 'Unit_Rumah'
        : module === 'inventaris'
          ? 'Inventaris'
          : module === 'kelayakan'
            ? 'Kelayakan'
            : 'Penghuni'
    );

    const guide = XLSX.utils.aoa_to_sheet([
      ['PETUNJUK SINGKAT'],
      ['Satu file dapat berisi satu wilayah atau beberapa wilayah.'],
      ['Jangan mengubah nama header pada baris pertama.'],
      ['Untuk Inventaris, Kelayakan, dan Penghuni, unit rumah harus sudah terdaftar terlebih dahulu.'],
      ['Standar inventaris tetap mengikuti master Inventaris. Kelayakan menggunakan tiga kondisi: Rusak Berat, Rusak Ringan, dan Baik.'],
      ['Isi kolom jumlah dengan angka. Kosongkan jika tidak ada.'],
      ['Import akan divalidasi dan ditampilkan sebagai pratinjau sebelum masuk ke draf.'],
    ]);

    XLSX.utils.book_append_sheet(wb, guide, 'Petunjuk');

    XLSX.writeFile(
      wb,
      `Template_${module.toUpperCase()}_HR_HOUSING.xlsx`
    );
  };


  // ============================================================
  // EXPORT DATA OPERASIONAL
  // ============================================================

  const exportCurrent = () => {
    if (!module) return;

    const wb = XLSX.utils.book_new();

    const scopeUnits = selectedUnit
      ? [selectedUnit]
      : wilayah
        ? moduleUnits
        : db.units.filter(
            (u) =>
              canAccessWilayah(u.kode_wilayah) &&
              (showTrial || !u.is_trial)
          );

    let rows: Record<string, unknown>[] = [];

    if (module === 'perumahan') {
      rows = scopeUnits.map((u) => ({
        Wilayah: u.kode_wilayah,
        'Tipe Rumah': u.tipe_rumah,
        'Nomor Rumah': u.nomor_rumah,
        'Kategori Mess': u.kategori_mess,
        'Jumlah Kamar': u.jumlah_kamar,
        'Jumlah Kamar Mandi': u.jumlah_km,
        'Kapasitas': u.kapasitas,
        'Jarak Pabrik': u.jarak_pabrik,
        'Status': u.status_unit,
        'Keterangan': u.catatan
      }));
    }

    if (module === 'inventaris') {
      rows = db.inventoryItems
        .filter(
          (x) =>
            scopeUnits.some((u) => u.id === x.unit_id) &&
            (showTrial || !x.is_trial)
        )
        .map((x) => ({
          Wilayah: x.kode_wilayah,
          'Tipe Rumah': x.tipe_rumah,
          'Nomor Rumah': x.nomor_rumah,
          'Nama Inventaris': x.nama_barang,
          Spesifikasi: x.spesifikasi,
          'Qty Baik': x.qty_baik,
          'Qty Service': x.qty_service,
          'Qty Rusak': x.qty_rusak,
          'Qty Hilang': x.qty_hilang,
          Keterangan: x.keterangan
        }));
    }

    if (module === 'kelayakan') {
      rows = db.kelayakanItems
        .filter(
          (x) =>
            scopeUnits.some((u) => u.id === x.unit_id) &&
            (showTrial || !x.is_trial)
        )
        .map((x) => ({
          Wilayah: x.kode_wilayah,
          'Tipe Rumah': x.tipe_rumah,
          'Nomor Rumah': x.nomor_rumah,
          Komponen: x.komponen,
          'Rusak Berat': x.rusak_berat,
          'Rusak Ringan': x.rusak_ringan,
          Baik: x.baik,
          Keterangan: x.keterangan
        }));
    }

    if (module === 'penghuni') {
      rows = db.penghuni
        .filter(
          (x) =>
            scopeUnits.some((u) => u.id === x.unit_id) &&
            (showTrial || !x.is_trial)
        )
        .map((x) => ({
          Wilayah: x.kode_wilayah,
          'Tipe Rumah': x.tipe_rumah,
          'Nomor Rumah': x.nomor_rumah,
          'NIK / ID Karyawan': x.nik || '',
          'Nama Penghuni': x.nama,
          Jabatan: x.jabatan,
          Golongan: x.golongan,
          'Status Nikah': x.status_nikah,
          'Jenis Karyawan': x.jenis_karyawan,
          'Status Huni': x.status_huni
        }));
    }

    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(rows),
      module
    );

    XLSX.writeFile(
      wb,
      `Export_${module.toUpperCase()}_${wilayah || 'SEMUA'}_${new Date().toISOString().slice(0, 10)}.xlsx`
    );
  };


  // ============================================================
  // EXPORT STANDAR TEMPLATE INVENTARIS
  // Admin dan HROPS dapat melakukan Export.
  // ID Standar disimpan dalam kolom Excel tersembunyi.
  // ============================================================

  const exportStandardTemplates = (selectedType?: HouseType) => {
    if (!canSeeTemplates) {
      window.alert(
        'Anda tidak memiliki akses untuk Export Standar Inventaris.'
      );
      return;
    }

    const standards = db.inventoryTemplates
      .filter(
        (item) =>
          !selectedType ||
          item.tipe_rumah === selectedType
      )
      .sort((a, b) => {
        const typeCompare =
          HOUSE_TYPES.indexOf(a.tipe_rumah) -
          HOUSE_TYPES.indexOf(b.tipe_rumah);

        return typeCompare !== 0
          ? typeCompare
          : a.no_urut - b.no_urut;
      });

    const headers = [
      'ID Standar',
      'Tipe Rumah',
      'Nama Inventaris',
      'Spesifikasi',
      'Prioritas',
      'Qty Standar',
      'Bobot (%)',
      'Masa Pakai (Tahun)',
    ];

    const data: unknown[][] = [
      headers,
      ...standards.map((item) => [
        item.id,
        item.tipe_rumah,
        item.nama_barang,
        item.spesifikasi,
        item.status_wajib,
        item.qty_standar,
        item.bobot,
        item.masa_pakai,
      ]),
    ];

    const wb = XLSX.utils.book_new();

    const ws = XLSX.utils.aoa_to_sheet(data);

    // ID tetap tersedia di workbook, tetapi disembunyikan dari tampilan Excel.
    // ID jangan dihapus jika ingin memperbarui data standar yang sudah ada.
    ws['!cols'] = [
      { wch: 28, hidden: true },
      { wch: 14 },
      { wch: 30 },
      { wch: 38 },
      { wch: 20 },
      { wch: 16 },
      { wch: 14 },
      { wch: 22 },
    ];

    XLSX.utils.book_append_sheet(
      wb,
      ws,
      'Standar_Inventaris'
    );

    const guide = XLSX.utils.aoa_to_sheet([
      ['PETUNJUK IMPORT DAN EXPORT STANDAR INVENTARIS'],
      [''],
      ['1. ID Standar adalah identitas permanen setiap barang.'],
      ['2. Kolom ID Standar disembunyikan dan jangan dihapus.'],
      ['3. Jika mengubah nama, spesifikasi, kuantitas, bobot, atau prioritas, pertahankan ID Standar.'],
      ['4. Untuk menambahkan standar baru, tambahkan baris baru dan biarkan ID Standar kosong.'],
      ['5. Tipe Rumah harus menggunakan GH, CM, C, D, D+, atau E.'],
      ['6. Prioritas hanya boleh Must Have, Need To Have, atau Nice To Have.'],
      ['7. Qty Standar harus berupa bilangan bulat lebih dari 0.'],
      ['8. Bobot harus berada di antara 0 sampai 100.'],
      ['9. Total bobot untuk setiap tipe rumah harus tepat 100%.'],
      ['10. Baris yang tidak tercantum dalam file tidak akan dihapus dari aplikasi.'],
      ['11. Jangan mengubah nama header pada baris pertama.'],
      ['12. Setelah Import, periksa pratinjau dan masukkan data ke Draf.'],
      [''],
      ['CATATAN'],
      ['Import hanya dapat dilakukan oleh Admin. HROPS hanya memiliki akses baca dan Export.'],
    ]);

    guide['!cols'] = [{ wch: 105 }];

    XLSX.utils.book_append_sheet(
      wb,
      guide,
      'Petunjuk'
    );

    const fileType = selectedType
      ? `TIPE_${selectedType}`
      : 'SEMUA_TIPE';

    const date = new Date().toISOString().slice(0, 10);

    XLSX.writeFile(
      wb,
      `Standar_Inventaris_${fileType}_${date}.xlsx`
    );
  };


  // ============================================================
  // IMPORT STANDAR TEMPLATE INVENTARIS
  // Hanya Admin yang dapat melakukan Import.
  // ============================================================

  const parseStandardImport = async (file: File) => {
    if (!canEditTemplates) {
      window.alert(
        'Hanya Admin yang dapat melakukan Import Standar Inventaris.'
      );
      return;
    }

    const buffer = await file.arrayBuffer();

    const workbook = XLSX.read(buffer, {
      type: 'array'
    });

    const sheetName =
      workbook.SheetNames.find(
        (name) => norm(name) === 'standarinventaris'
      ) ||
      workbook.SheetNames[0];

    if (!sheetName) {
      throw new Error(
        'Sheet Standar_Inventaris tidak ditemukan.'
      );
    }

    const worksheet = workbook.Sheets[sheetName];

    if (!worksheet) {
      throw new Error(
        'Worksheet tidak dapat dibaca.'
      );
    }

    const sourceRows =
      XLSX.utils.sheet_to_json<Record<string, unknown>>(
        worksheet,
        { defval: '' }
      );

    const prepared: InventoryTemplateItem[] = [];

    const errors: string[] = [];

    const existingById = new Map(
      db.inventoryTemplates.map(
        (item) => [String(item.id), item]
      )
    );

    const seenIds = new Set<string>();

    const seenKeys = new Set<string>();

    const affectedTypes = new Set<HouseType>();

    const nextOrderByType = new Map<string, number>();

    // Cari nomor urut tertinggi setiap tipe rumah.
    HOUSE_TYPES.forEach((houseType) => {
      const maximum = db.inventoryTemplates
        .filter((item) => item.tipe_rumah === houseType)
        .reduce(
          (max, item) =>
            Math.max(max, Number(item.no_urut) || 0),
          0
        );

      nextOrderByType.set(houseType, maximum);
    });

    const allocateOrder = (houseType: HouseType) => {
      const next =
        (nextOrderByType.get(houseType) || 0) + 1;

      nextOrderByType.set(houseType, next);

      return next;
    };

    const parseNumber = (value: unknown): number => {
      if (typeof value === 'number') {
        return value;
      }

      const raw = clean(value).replace(',', '.');

      return raw === '' ? NaN : Number(raw);
    };

    const priorities: InventoryTemplateItem['status_wajib'][] = [
      'Must Have',
      'Need To Have',
      'Nice To Have',
    ];

    sourceRows.forEach((row, index) => {
      const line = index + 2;

      // Abaikan baris kosong.
      if (
        Object.values(row).every(
          (value) => clean(value) === ''
        )
      ) {
        return;
      }

      const get = (...aliases: string[]): unknown => {
        const key = Object.keys(row).find((column) =>
          aliases.some(
            (alias) => norm(column) === norm(alias)
          )
        );

        return key ? row[key] : '';
      };

      const importedId = clean(
        get('ID Standar', 'ID')
      );

      const houseType = clean(
        get('Tipe Rumah')
      ).toUpperCase() as HouseType;

      const itemName = clean(
        get('Nama Inventaris', 'Nama Barang')
      );

      const specification = clean(
        get('Spesifikasi')
      );

      const priorityText = clean(
        get('Prioritas', 'Status Wajib')
      );

      const priority = priorities.find(
        (item) =>
          item.toLowerCase() === priorityText.toLowerCase()
      );

      const qty = parseNumber(
        get('Qty Standar', 'Jumlah Standar')
      );

      const weight = parseNumber(
        get('Bobot (%)', 'Bobot', 'Weight')
      );

      const serviceLife = clean(
        get('Masa Pakai (Tahun)', 'Masa Pakai', 'Umur Pakai')
      );

      // Validasi tipe rumah.
      if (!HOUSE_TYPES.includes(houseType)) {
        errors.push(
          `Baris ${line}: Tipe Rumah tidak valid. Gunakan GH, CM, C, D, D+, atau E.`
        );
        return;
      }

      // Validasi nama barang.
      if (!itemName) {
        errors.push(
          `Baris ${line}: Nama Inventaris wajib diisi.`
        );
        return;
      }

      // Validasi prioritas.
      if (!priority) {
        errors.push(
          `Baris ${line}: Prioritas harus Must Have, Need To Have, atau Nice To Have.`
        );
        return;
      }

      // Validasi Qty Standar.
      if (!Number.isInteger(qty) || qty < 1) {
        errors.push(
          `Baris ${line}: Qty Standar harus bilangan bulat lebih dari 0.`
        );
        return;
      }

      // Validasi bobot.
      if (
        !Number.isFinite(weight) ||
        weight < 0 ||
        weight > 100
      ) {
        errors.push(
          `Baris ${line}: Bobot harus berupa angka antara 0 sampai 100.`
        );
        return;
      }

      let existing: InventoryTemplateItem | undefined;

      // ID tersedia: utamakan pencarian berdasarkan ID.
      if (importedId) {
        existing = existingById.get(importedId);

        if (!existing) {
          errors.push(
            `Baris ${line}: ID Standar "${importedId}" tidak ditemukan di aplikasi.`
          );
          return;
        }

        if (seenIds.has(importedId)) {
          errors.push(
            `Baris ${line}: ID Standar "${importedId}" muncul lebih dari satu kali.`
          );
          return;
        }

        seenIds.add(importedId);
      } else {
        // ID kosong: cari berdasarkan tipe, nama, dan spesifikasi.
        existing = db.inventoryTemplates.find(
          (item) =>
            item.tipe_rumah === houseType &&
            norm(item.nama_barang) === norm(itemName) &&
            norm(item.spesifikasi || '') === norm(specification)
        );
      }

      const importedKey =
        `${houseType}|${norm(itemName)}|${norm(specification)}`;

      if (seenKeys.has(importedKey)) {
        errors.push(
          `Baris ${line}: Standar "${itemName}" dengan spesifikasi tersebut duplikat dalam file.`
        );
        return;
      }

      seenKeys.add(importedKey);

      if (existing) {
        affectedTypes.add(existing.tipe_rumah);
      }

      affectedTypes.add(houseType);

      // Pertahankan nomor urut jika tipe tidak berubah.
      // Data baru atau pindah tipe mendapat nomor urut baru.
      const order =
        existing && existing.tipe_rumah === houseType
          ? existing.no_urut
          : allocateOrder(houseType);

      const record: InventoryTemplateItem = {
        id:
          existing?.id ||
          buildUid(`INV-TPL-${houseType}`),
        tipe_rumah: houseType,
        no_urut: order,
        nama_barang: itemName,
        spesifikasi: specification,
        masa_pakai: serviceLife,
        qty_standar: qty,
        bobot: weight,
        status_wajib: priority,
        updated_at: new Date().toISOString(),
      };

      prepared.push(record);
    });

    if (
      prepared.length === 0 &&
      errors.length === 0
    ) {
      errors.push(
        'Tidak ada baris data yang dapat diimpor.'
      );
    }

    // Gabungkan data lama dan hasil import.
    // Data lama yang tidak ada di file tidak akan dihapus.
    const merged = new Map<string, InventoryTemplateItem>(
      db.inventoryTemplates.map(
        (item) => [item.id, item]
      )
    );

    prepared.forEach((item) => {
      merged.set(item.id, item);
    });

    const finalStandards = Array.from(
      merged.values()
    );

    // Validasi duplikasi dan total bobot setiap tipe terdampak.
    affectedTypes.forEach((houseType) => {
      const items = finalStandards.filter(
        (item) => item.tipe_rumah === houseType
      );

      const keys = new Set<string>();

      items.forEach((item) => {
        const key =
          `${houseType}|${norm(item.nama_barang)}|${norm(item.spesifikasi || '')}`;

        if (keys.has(key)) {
          errors.push(
            `Tipe ${houseType}: ditemukan standar barang duplikat (${item.nama_barang}).`
          );
        }

        keys.add(key);
      });

      const totalWeight = items.reduce(
        (sum, item) =>
          sum + Number(item.bobot || 0),
        0
      );

      if (
        items.length > 0 &&
        Math.abs(totalWeight - 100) > 0.01
      ) {
        errors.push(
          `Tipe ${houseType}: total bobot setelah Import adalah ${totalWeight.toFixed(2)}%. Total harus tepat 100%.`
        );
      }
    });

    setStandardImportPreview({
      rows: prepared,
      errors,
      fileName: file.name
    });
  };


  // ============================================================
  // SIMPAN IMPORT STANDAR KE DRAF
  // ============================================================

  const commitStandardImport = () => {
    if (
      !standardImportPreview ||
      !canEditTemplates
    ) {
      return;
    }

    if (
      standardImportPreview.rows.length === 0 ||
      standardImportPreview.errors.length > 0
    ) {
      window.alert(
        'Import belum dapat diproses. Perbaiki seluruh kesalahan pada file Excel terlebih dahulu.'
      );
      return;
    }

    standardImportPreview.rows.forEach((item) => {
      const existing = db.inventoryTemplates.find(
        (template) => template.id === item.id
      );

      queueUpsert(
        'inventoryTemplates',
        item,
        `${existing ? 'Update' : 'Tambah'} Standar ${item.tipe_rumah} · ${item.nama_barang}`,
        `Qty ${item.qty_standar} · Bobot ${item.bobot}%`
      );
    });

    const total = standardImportPreview.rows.length;

    setStandardImportPreview(null);

    window.alert(
      `${total} standar inventaris berhasil dimasukkan ke Draf. Silakan periksa dan sinkronkan Draf.`
    );
  };


  // ============================================================
  // PILIH FILE IMPORT STANDAR
  // ============================================================

  const handleStandardFileChange = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];

    event.target.value = '';

    if (!file) return;

    try {
      await parseStandardImport(file);
    } catch (error) {
      window.alert(
        `Gagal membaca Excel Standar Inventaris: ${
          error instanceof Error
            ? error.message
            : String(error)
        }`
      );
    }
  };


  // ============================================================
  // IMPORT DATA OPERASIONAL
  // ============================================================

  const parseImport = async (file: File) => {
    if (!module) return;

    const buf = await file.arrayBuffer();

    const workbook = XLSX.read(buf, {
      type: 'array'
    });

    const ws = workbook.Sheets[
      workbook.SheetNames[0]
    ];

    const rows =
      XLSX.utils.sheet_to_json<Record<string, unknown>>(
        ws,
        { defval: '' }
      );

    const prepared: ImportRow[] = [];

    const errors: string[] = [];

    const seen = new Set<string>();

    rows.forEach((row, index) => {
      const get = (...keys: string[]) => {
        for (const key of keys) {
          const found = Object.keys(row).find(
            (k) => norm(k) === norm(key)
          );

          if (found) return row[found];
        }

        return '';
      };

      const code = clean(
        get('Wilayah')
      ).toUpperCase();

      const houseType = clean(
        get('Tipe Rumah')
      ).toUpperCase() as HouseType;

      const number = clean(
        get('Nomor Rumah')
      ).toUpperCase();

      if (
        !code ||
        !number ||
        !HOUSE_TYPES.includes(houseType)
      ) {
        errors.push(
          `Baris ${index + 2}: Wilayah, Tipe Rumah, atau Nomor Rumah tidak valid.`
        );
        return;
      }

      if (
        !canAccessWilayah(code) ||
        !db.wilayah.some(
          (w) =>
            w.kode_wilayah === code &&
            w.status_aktif === 'Aktif'
        )
      ) {
        errors.push(
          `Baris ${index + 2}: wilayah ${code} tidak aktif atau tidak dapat diakses akun ini.`
        );
        return;
      }

      const key = `${code}|${houseType}|${number}`;

      if (module === 'perumahan') {
        if (
          seen.has(key) ||
          db.units.some(
            (u) =>
              `${u.kode_wilayah}|${u.tipe_rumah}|${u.nomor_rumah.toUpperCase()}` === key
          )
        ) {
          errors.push(
            `Baris ${index + 2}: unit ${key} sudah terdaftar/duplikat.`
          );
          return;
        }

            seen.add(key);

            const jumlahKamar = parseOptionalCount(
              get('Jumlah Kamar', 'Kamar')
            );

            const jumlahKamarMandi = parseOptionalCount(
              get('Jumlah Kamar Mandi', 'Kamar Mandi', 'Jumlah KM')
            );

            if (jumlahKamar === null || jumlahKamarMandi === null) {
              errors.push(
                `Baris ${index + 2}: Jumlah Kamar dan Jumlah Kamar Mandi harus berupa bilangan bulat nol atau lebih.`
              );
              return;
            }

            const record: UnitRecord = {
              id: buildUid(`UNIT-${code}`),
              kode_wilayah: code,
              tipe_rumah: houseType,
              nomor_rumah: number,
              kategori_mess: 'Mess Staff / Couple',
              jumlah_kamar: jumlahKamar,
              jumlah_km: jumlahKamarMandi,
              kapasitas: 0,
              jarak_pabrik: '',
              status_unit: 'Kosong',
              qr_id: `QR-${code}-${houseType}-${number}`,
              catatan: clean(get('Keterangan')),
              is_trial: false,
              trial_batch_id: '',
            };

        prepared.push({
          collection: 'units',
          record,
          label: `Unit ${code} ${number}`,
          detail: `Tipe ${houseType}`
        });

        return;
      }

      const unit = db.units.find(
        (u) =>
          u.kode_wilayah === code &&
          u.tipe_rumah === houseType &&
          u.nomor_rumah.toUpperCase() === number
      );

      if (!unit) {
        errors.push(
          `Baris ${index + 2}: rumah ${code} ${houseType} ${number} belum terdaftar.`
        );
        return;
      }

      if (module === 'inventaris') {
        const itemName = clean(
          get('Nama Inventaris')
        );

        const specs = clean(
          get('Spesifikasi')
        );

        const matches = db.inventoryTemplates.filter(
          (t) =>
            t.tipe_rumah === houseType &&
            t.nama_barang.toLowerCase() === itemName.toLowerCase()
        );

        const tpl = specs
          ? matches.find(
              (t) =>
                t.spesifikasi.toLowerCase() === specs.toLowerCase()
            )
          : matches.length === 1
            ? matches[0]
            : undefined;

        if (!tpl) {
          errors.push(
            `Baris ${index + 2}: inventaris "${itemName}" ${
              matches.length > 1
                ? 'memiliki lebih dari satu standar; isi kolom Spesifikasi sesuai template.'
                : 'tidak ditemukan pada standar tipe ' + houseType + '.'
            }`
          );
          return;
        }

        const inventoryKey =
          `${unit.id}|${norm(tpl.nama_barang)}|${norm(tpl.spesifikasi || '')}`;

        const dup = inventoryKey;

        if (seen.has(dup)) {
          errors.push(
            `Baris ${index + 2}: item ${itemName} ganda dalam file.`
          );
          return;
        }

        seen.add(dup);

        const baik = n(get('Qty Baik'));
        const service = n(get('Qty Service'));
        const rusak = n(get('Qty Rusak'));
        const hilang = n(get('Qty Hilang'));


        const existing = db.inventoryItems.find(
          (i) =>
            i.unit_id === unit.id &&
            norm(i.nama_barang) === norm(tpl.nama_barang) &&
            norm(i.spesifikasi || '') === norm(tpl.spesifikasi || '')
        );

        const record: InventoryDetailItem = {
          id: existing?.id || buildUid('INV'),
          kode_wilayah: code,
          unit_id: unit.id,
          nomor_rumah: number,
          tipe_rumah: houseType,
          nama_barang: tpl.nama_barang,
          masa_pakai: tpl.masa_pakai,
          spesifikasi: tpl.spesifikasi,
          qty_standar: tpl.qty_standar,
          bobot: tpl.bobot,
          qty_baik: baik,
          qty_service: service,
          qty_rusak: rusak,
          qty_hilang: hilang,
          qty_belum_ada: Math.max(
            0,
            tpl.qty_standar - baik - service - rusak - hilang
          ),
          status_item:
            baik + service + rusak + hilang > 0
              ? tpl.status_wajib
              : 'Tidak Ada',
          keterangan: clean(get('Keterangan')),
          periode: '',
          is_trial: false,
          trial_batch_id: '',
        };

        prepared.push({
          collection: 'inventoryItems',
          record,
          label: `Inventaris ${number} · ${itemName}`,
          detail: `Aktual ${baik + service + rusak + hilang}/${tpl.qty_standar}`
        });
      }

      if (module === 'kelayakan') {
        const component = clean(
          get('Komponen')
        );

        const eligibilityKey =
          `${unit.id}|${norm(component)}`;

        if (seen.has(eligibilityKey)) {
          errors.push(
            `Baris ${index + 2}: komponen ${component} ganda dalam file.`
          );
          return;
        }

        seen.add(eligibilityKey);

        const master = KELAYAKAN_COMPONENTS.find(
          (c) =>
            c.komponen.toLowerCase() === component.toLowerCase()
        );

        if (
          !master ||
          master.jumlahByType[houseType] <= 0
        ) {
          errors.push(
            `Baris ${index + 2}: komponen ${component} tidak tersedia untuk tipe ${houseType}.`
          );
          return;
        }

        const berat = n(get('Rusak Berat'));
        const ringan = n(get('Rusak Ringan'));
        const baik = n(get('Baik'));

        if (
          ![berat, ringan, baik].every(Number.isSafeInteger) ||
          berat + ringan + baik !==
            master.jumlahByType[houseType]
        ) {
          errors.push(
            `Baris ${index + 2}: jumlah Rusak Berat + Rusak Ringan + Baik untuk ${component} harus sama dengan standar ${master.jumlahByType[houseType]}. Gunakan template kelayakan terbaru.`
          );
          return;
        }

        const existing = db.kelayakanItems.find(
          (k) =>
            k.unit_id === unit.id &&
            k.komponen.toLowerCase() === component.toLowerCase()
        );

        const record: KelayakanDetailItem = {
          id: existing?.id || buildUid('KEL'),
          kode_wilayah: code,
          unit_id: unit.id,
          nomor_rumah: number,
          tipe_rumah: houseType,
          komponen: master.komponen,
          jumlah: master.jumlahByType[houseType],
          satuan: master.satuan,
          rusak_berat: berat,
          rusak_sedang: 0,
          rusak_ringan: ringan,
          baik,
          keterangan: clean(get('Keterangan')),
          tanggal_cek: new Date().toISOString().slice(0, 10),
          is_trial: false,
          trial_batch_id: '',
        };

        prepared.push({
          collection: 'kelayakanItems',
          record,
          label: `Kelayakan ${number} · ${component}`,
          detail: `RB ${berat}, RR ${ringan}, Baik ${baik}`
        });
      }

      if (module === 'penghuni') {
        const name = clean(
          get('Nama Penghuni')
        );

        if (!name) {
          errors.push(
            `Baris ${index + 2}: Nama Penghuni wajib diisi.`
          );
          return;
        }

        const nik = clean(
          get('NIK / ID Karyawan')
        );

        if (
          nik &&
          (
            seen.has(`NIK|${nik.toLowerCase()}`) ||
            db.penghuni.some(
              (p) =>
                String(p.nik || '').trim().toLowerCase() === nik.toLowerCase() &&
                p.id !== clean(get('ID Penghuni'))
            )
          )
        ) {
          errors.push(
            `Baris ${index + 2}: NIK/ID Karyawan ${nik} sudah tercatat atau duplikat.`
          );
          return;
        }

        if (nik) {
          seen.add(`NIK|${nik.toLowerCase()}`);
        }

        const record: PenghuniRecord = {
          id: buildUid('PGH'),
          nik,
          kode_wilayah: code,
          unit_id: unit.id,
          nomor_rumah: number,
          tipe_rumah: houseType,
          nama: name,
          jabatan: clean(get('Jabatan')) || '-',
          golongan: (
            clean(get('Golongan')) || 'Staff'
          ) as PenghuniRecord['golongan'],
          status_nikah: (
            clean(get('Status Nikah')) || 'Lajang'
          ) as PenghuniRecord['status_nikah'],
          jenis_karyawan: (
            clean(get('Jenis Karyawan')) || 'Tempatan'
          ) as PenghuniRecord['jenis_karyawan'],
          status_huni: 'Aktif',
          butuh_rumah: true,
          tanggal_masuk: new Date().toISOString().slice(0, 10),
          tanggal_keluar: '',
          catatan: '',
          is_trial: false,
          trial_batch_id: '',
        };

        prepared.push({
          collection: 'penghuni',
          record,
          label: `Penghuni ${number}`,
          detail: name
        });
      }
    });

    setImportPreview({
      module,
      rows: prepared,
      errors,
      fileName: file.name
    });
  };


  // ============================================================
  // SIMPAN IMPORT OPERASIONAL
  // ============================================================

  const commitImport = () => {
    if (!importPreview) return;

    importPreview.rows.forEach((row) => {
      queueUpsert(
        row.collection,
        row.record as {
          id: string;
          kode_wilayah?: string;
        },
        row.label,
        row.detail
      );
    });

    setImportPreview(null);
  };

  const triggerImport = () => {
    fileRef.current?.click();
  };

  const handleFileChange = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];

    event.target.value = '';

    if (!file) return;

    try {
      await parseImport(file);
    } catch (err) {
      window.alert(
        `Gagal membaca Excel: ${
          err instanceof Error ? err.message : String(err)
        }`
      );
    }
  };


  // ============================================================
  // PERHITUNGAN DASHBOARD DAN NILAI
  // ============================================================

  const activeUnits = moduleUnits.filter(
    (u) =>
      !search ||
      `${u.nomor_rumah} ${u.tipe_rumah} ${u.kategori_mess} ${u.status_unit} ${u.jarak_pabrik} ${u.catatan}`
        .toLocaleLowerCase('id-ID')
        .includes(search.toLocaleLowerCase('id-ID'))
  );

  const totalInvWeight = templatesForUnit.reduce(
    (sum, t) => sum + n(t.bobot),
    0
  );

  const invSummary = summarizeInventoryUnit(
    inventoryForUnit,
    totalInvWeight
  );

  const requiredKelayakanComponents = kelayakanDisplayUnit
    ? KELAYAKAN_COMPONENTS.filter(
        (component) =>
          component.jumlahByType[kelayakanDisplayUnit.tipe_rumah] > 0
      )
    : [];

  const kelSummary = summarizeKelayakanUnit(kelayakanForUnit);

  const completedKelayakanComponents =
    requiredKelayakanComponents.filter((component) => {
      const item = kelayakanForUnit.find(
        (row) =>
          row.komponen.toLowerCase() ===
          component.komponen.toLowerCase()
      );

      return Boolean(
        item && validateKelayakanRow(item).isValid
      );
    });

  const missingKelayakanComponents =
    requiredKelayakanComponents.filter((component) =>
      !kelayakanForUnit.some(
        (row) =>
          row.komponen.toLowerCase() ===
          component.komponen.toLowerCase()
      )
    );

  const kelayakanComplete =
    requiredKelayakanComponents.length > 0 &&
    completedKelayakanComponents.length ===
      requiredKelayakanComponents.length &&
    kelayakanForUnit.length ===
      requiredKelayakanComponents.length;

  // ============================================================
  // TOOLBAR IMPORT / EXPORT OPERASIONAL
  // ============================================================

  const importExportBar = (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={downloadTemplate}
        className="btn-ghost text-xs"
      >
        <Download className="h-3.5 w-3.5" />
        Export Template
      </button>

      <button
        type="button"
        onClick={exportCurrent}
        className="btn-ghost text-xs"
      >
        <FileSpreadsheet className="h-3.5 w-3.5" />
        Export Data
      </button>

      {canEditOperational && (
        <button
          type="button"
          onClick={triggerImport}
          className="btn-primary text-xs"
        >
          <Upload className="h-3.5 w-3.5" />
          Import Template
        </button>
      )}

      <input
        ref={fileRef}
        type="file"
        accept=".xlsx,.xls"
        className="hidden"
        onChange={handleFileChange}
      />
    </div>
  );


  // ============================================================
  // BREADCRUMB
  // ============================================================

  const breadcrumb = (
    <div className="flex min-w-0 flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
      <button
        type="button"
        onClick={goHome}
        className="hover:text-emerald-600"
      >
        Unit Wilayah Housing
      </button>

      {module && (
        <>
          <ChevronRight className="h-3 w-3" />

          <button
            type="button"
            onClick={() => {
              setWilayah(null);
              setType(null);
              setUnitId(null);
            }}
            className="hover:text-emerald-600"
          >
            {moduleName}
          </button>
        </>
      )}

      {wilayah && (
        <>
          <ChevronRight className="h-3 w-3" />

          <button
            type="button"
            onClick={() => {
              setType(null);
              setUnitId(null);
            }}
            className="hover:text-emerald-600"
          >
            {wilayah}
          </button>
        </>
      )}

      {type && (
        <>
          <ChevronRight className="h-3 w-3" />

          <button
            type="button"
            onClick={() => setUnitId(null)}
            className="hover:text-emerald-600"
          >
            Tipe {type}
          </button>
        </>
      )}

      {selectedUnit && (
        <>
          <ChevronRight className="h-3 w-3" />

          <span className="font-semibold text-slate-800 dark:text-slate-200">
            {selectedUnit.nomor_rumah}
          </span>
        </>
      )}
    </div>
  );

  const cardGridClass =
    'grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4';


  // ============================================================
  // TAMPILAN UTAMA
  // ============================================================

  return (
    <div className="flex flex-col gap-4">

      {/* HEADER */}
      <GlassCard className="!p-3.5 sm:!p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">

          <div className="flex items-start gap-3">
            {module && (
              <button
                type="button"
                onClick={back}
                className="btn-ghost !p-2"
                aria-label="Kembali"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
            )}

            <div className="min-w-0">
              <div className="text-sm font-extrabold text-slate-900 dark:text-white">
                {selectedUnit
                  ? `${moduleName} · ${selectedUnit.nomor_rumah}`
                  : moduleName}
              </div>

              <div className="mt-1">
                {breadcrumb}
              </div>
            </div>
          </div>

          {module &&
            !(module === 'inventaris' && inventorySection === 'standards') &&
            importExportBar}
        </div>
      </GlassCard>


      {/* ====================================================== */}
      {/* PILIHAN CHECKLIST UNIT / STANDAR TEMPLATE */}
      {/* ====================================================== */}

      {module === 'inventaris' && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white/70 p-2 dark:border-slate-800 dark:bg-slate-900/60">

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                setInventorySection('units');
                setStandardType(null);
                setWilayah(null);
                setType(null);
                setUnitId(null);
              }}
              className={`rounded-xl px-3 py-2 text-xs font-bold transition ${
                inventorySection === 'units'
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              Checklist Unit
            </button>

            {canSeeTemplates && (
              <button
                type="button"
                onClick={() => {
                  setInventorySection('standards');
                  setStandardType(null);
                  setWilayah(null);
                  setType(null);
                  setUnitId(null);
                }}
                className={`rounded-xl px-3 py-2 text-xs font-bold transition ${
                  inventorySection === 'standards'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                Standar Template · {canEditTemplates ? 'Kelola' : 'Baca Saja'}
              </button>
            )}
          </div>

          {inventorySection === 'standards' && (
            <StatusBadge variant={canEditTemplates ? 'emerald' : 'sky'}>
              {canEditTemplates
                ? 'Admin · Kelola Standar'
                : 'HROPS · Baca Saja'}
            </StatusBadge>
          )}
        </div>
      )}


      {/* ====================================================== */}
      {/* STANDAR TEMPLATE INVENTARIS */}
      {/* ====================================================== */}

      {module === 'inventaris' &&
        inventorySection === 'standards' && (
          <>
            <GlassCard className="!p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">

                <div>
                  <div className="text-sm font-bold text-slate-900 dark:text-white">
                    Standar Template Inventaris
                  </div>

                  <p className="mt-1 text-xs text-slate-500">
                    Acuan nama barang, spesifikasi, prioritas,
                    kuantitas standar, dan bobot per tipe rumah.
                  </p>
                </div>

                {standardType && (
                  <button
                    type="button"
                    onClick={() => setStandardType(null)}
                    className="btn-ghost text-xs"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Semua Tipe
                  </button>
                )}
              </div>
            </GlassCard>


            {/* IMPORT / EXPORT STANDAR */}
            <GlassCard className="!p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">

                <div>
                  <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                    <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
                    Import / Export Excel
                  </div>

                  <p className="mt-1 text-xs text-slate-500">
                    {standardType
                      ? `Export standar tipe ${standardType} atau Import file Excel standar.`
                      : 'Export seluruh standar inventaris atau Import file Excel standar.'}
                  </p>

                  <p className="mt-1 text-[10px] text-slate-500">
                    ID Standar disimpan pada kolom tersembunyi
                    di Excel untuk menjaga identitas data saat diperbarui.
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">

                  <button
                    type="button"
                    onClick={() =>
                      exportStandardTemplates(standardType || undefined)
                    }
                    className="btn-ghost text-xs"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Export Excel
                  </button>

                  {canEditTemplates && (
                    <button
                      type="button"
                      onClick={() => standardFileRef.current?.click()}
                      className="btn-primary text-xs"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      Import Excel
                    </button>
                  )}

                  <input
                    ref={standardFileRef}
                    type="file"
                    accept=".xlsx,.xls"
                    className="hidden"
                    onChange={handleStandardFileChange}
                  />
                </div>
              </div>

              {!canEditTemplates && (
                <div className="mt-3 rounded-xl bg-sky-500/10 p-3 text-xs text-sky-700 dark:text-sky-300">
                  Akun HROPS hanya memiliki akses baca dan Export.
                  Pengubahan master standar hanya dapat dilakukan oleh Admin.
                </div>
              )}
            </GlassCard>


            {!standardType ? (
              <div className={cardGridClass}>
                {HOUSE_TYPES.map((t) => {
                  const count = db.inventoryTemplates.filter(
                    (item) => item.tipe_rumah === t
                  ).length;

                  const weight = db.inventoryTemplates
                    .filter((item) => item.tipe_rumah === t)
                    .reduce(
                      (sum, item) => sum + n(item.bobot),
                      0
                    );

                  return (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setStandardType(t)}
                      className="rounded-2xl border border-slate-200 bg-white/80 p-4 text-left shadow-sm transition hover:border-emerald-400 dark:border-slate-800 dark:bg-slate-900/70"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600">
                          <House className="h-5 w-5" />
                        </div>

                        <ChevronRight className="h-4 w-4 text-slate-400" />
                      </div>

                      <div className="mt-3 text-lg font-extrabold">
                        Tipe {t}
                      </div>

                      <div className="text-xs text-slate-500">
                        {count} standar barang
                      </div>

                      <div className="mt-1 text-[10px] text-slate-500">
                        Total bobot: {weight.toFixed(2)}%
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">

                {db.inventoryTemplates
                  .filter((item) => item.tipe_rumah === standardType)
                  .sort((a, b) => a.no_urut - b.no_urut)
                  .map((t) => (
                    <div
                      key={t.id}
                      className="rounded-2xl border border-slate-200 bg-white/80 p-4 dark:border-slate-800 dark:bg-slate-900/70"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="text-sm font-bold">
                          {t.nama_barang}
                        </div>

                        <div className="text-xs font-extrabold text-emerald-600">
                          {t.bobot}%
                        </div>
                      </div>

                      <div className="mt-2 text-xs text-slate-500">
                        Spesifikasi: {t.spesifikasi || '-'}
                      </div>

                      <div className="mt-1 text-xs text-slate-500">
                        Prioritas: {t.status_wajib} · Qty standar: {t.qty_standar}
                      </div>

                      <div className="mt-1 text-xs text-slate-500">
                        Masa pakai: {t.masa_pakai || '-'}
                      </div>

                      {canEditTemplates && (
                        <button
                          type="button"
                          onClick={() => {
                            setTemplateModal(t);

                            setTemplateForm({
                              spesifikasi: t.spesifikasi,
                              masa_pakai: t.masa_pakai,
                              qty_standar: String(t.qty_standar ?? 0),
                              bobot: String(t.bobot ?? 0),
                              status_wajib: t.status_wajib
                            });
                          }}
                          className="mt-3 text-xs font-bold text-emerald-600"
                        >
                          Edit Standar
                        </button>
                      )}
                    </div>
                  ))}

                {db.inventoryTemplates.filter(
                  (item) => item.tipe_rumah === standardType
                ).length === 0 && (
                  <EmptyState
                    icon={<PackageCheck />}
                    title={`Standar tipe ${standardType} belum tersedia`}
                    description="Template standar belum ada di sumber proyek. Jangan mengisi bobot atau jumlah standar berdasarkan asumsi."
                  />
                )}
              </div>
            )}
          </>
        )}


      {/* ====================================================== */}
      {/* DASHBOARD UTAMA */}
      {/* ====================================================== */}

      {!module && (
        <>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">

            <GlassCard className="!p-4 sm:!p-5">
              <div className="text-xs text-slate-500">
                Total Unit Perumahan
              </div>

              <div className="mt-1 text-3xl font-extrabold text-slate-900 dark:text-white">
                {db.units
                  .filter((u) => showTrial || !u.is_trial)
                  .length.toLocaleString('id-ID')}
              </div>

              <div className="mt-1 text-xs text-slate-500">
                Dari {allowedWilayah.length} wilayah aktif yang dapat diakses.
              </div>
            </GlassCard>

            <GlassCard className="!p-4 sm:!p-5">
              <div className="text-xs text-slate-500">
                Wilayah dengan Unit
              </div>

              <div className="mt-1 text-3xl font-extrabold text-emerald-600 dark:text-emerald-400">
                {new Set(db.units.map((u) => u.kode_wilayah)).size}
              </div>

              <div className="mt-1 text-xs text-slate-500">
                Kartu wilayah bertambah otomatis dari Master Wilayah.
              </div>
            </GlassCard>
          </div>


          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {MODULES.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => goToModule(item.key)}
                className="group rounded-2xl border border-slate-200/80 bg-white/75 p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-emerald-400/60 hover:shadow-lg dark:border-slate-800 dark:bg-slate-900/65 sm:p-5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div
                    className={`flex h-12 w-12 items-center justify-center rounded-2xl ${
                      item.tint === 'emerald'
                        ? 'bg-emerald-500/12 text-emerald-600'
                        : item.tint === 'blue'
                          ? 'bg-blue-500/12 text-blue-600'
                          : item.tint === 'amber'
                            ? 'bg-amber-500/12 text-amber-600'
                            : 'bg-violet-500/12 text-violet-600'
                    }`}
                  >
                    {item.icon}
                  </div>

                  <ChevronRight className="h-5 w-5 text-slate-400 transition group-hover:translate-x-1 group-hover:text-emerald-500" />
                </div>

                <div className="mt-4 text-base font-extrabold text-slate-900 dark:text-white">
                  {item.title}
                </div>

                <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">
                  {item.description}
                </p>

                <div className="mt-3 text-xs font-bold text-emerald-600 dark:text-emerald-400">
                  Buka modul <span aria-hidden="true">→</span>
                </div>
              </button>
            ))}
          </div>
        </>
      )}


      {/* ====================================================== */}
      {/* PILIH WILAYAH */}
      {/* ====================================================== */}

      {module &&
        inventorySection === 'units' &&
        !wilayah && (
          <>
            <GlassCard className="!p-4">
              <div className="flex flex-col gap-1">
                <div className="text-sm font-bold text-slate-900 dark:text-white">
                  Pilih Wilayah
                </div>

                <p className="text-xs text-slate-500">
                  Pilih salah satu wilayah untuk melihat tipe dan nomor rumah.
                </p>
              </div>

              <div className="relative mt-3">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />

                <input
                  className="input-glass pl-9"
                  placeholder="Cari kode wilayah..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
            </GlassCard>

            <div className={cardGridClass}>
              {allowedWilayah
                .filter((w) =>
                  w.kode_wilayah.toLowerCase().includes(search.toLowerCase())
                )
                .map((w) => {
                  const count = db.units.filter(
                    (u) =>
                      u.kode_wilayah === w.kode_wilayah &&
                      (showTrial || !u.is_trial)
                  ).length;

                  return (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => goRegion(w.kode_wilayah)}
                      className="rounded-2xl border border-slate-200 bg-white/80 p-4 text-left shadow-sm transition hover:border-emerald-400 hover:shadow-md dark:border-slate-800 dark:bg-slate-900/70"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/12 text-emerald-600">
                          <Building2 className="h-5 w-5" />
                        </div>

                        <ChevronRight className="h-4 w-4 text-slate-400" />
                      </div>

                      <div className="mt-3 text-lg font-extrabold text-slate-900 dark:text-white">
                        {w.kode_wilayah}
                      </div>

                      <div className="text-xs text-slate-500">
                        {count} unit rumah
                      </div>
                    </button>
                  );
                })}

              {allowedWilayah.length === 0 && (
                <div className="col-span-full">
                  <EmptyState
                    icon={<Building2 />}
                    title="Tidak ada wilayah"
                    description="Akun Anda belum mempunyai akses ke wilayah aktif."
                  />
                </div>
              )}
            </div>
          </>
        )}


      {/* ====================================================== */}
      {/* PILIH TIPE RUMAH */}
      {/* ====================================================== */}

      {module &&
        inventorySection === 'units' &&
        wilayah &&
        !type && (
          <>
            <GlassCard className="!p-4">
              <div className="text-sm font-bold text-slate-900 dark:text-white">
                Wilayah {wilayah} · Pilih Tipe Rumah
              </div>

              <p className="mt-1 text-xs text-slate-500">
                Kartu tipe menampilkan jumlah unit yang sudah terdaftar.
              </p>
            </GlassCard>

            <div className={cardGridClass}>
              {HOUSE_TYPES.map((t) => {
                const count = unitsInRegion.filter(
                  (u) => u.tipe_rumah === t
                ).length;

                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => goType(t)}
                    className="rounded-2xl border border-slate-200 bg-white/80 p-4 text-left shadow-sm transition hover:border-emerald-400 hover:shadow-md dark:border-slate-800 dark:bg-slate-900/70"
                  >
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-emerald-600 dark:bg-slate-800">
                      <House className="h-5 w-5" />
                    </div>

                    <div className="mt-3 text-lg font-extrabold text-slate-900 dark:text-white">
                      Tipe {t}
                    </div>

                    <div className="text-xs text-slate-500">
                      {count} unit rumah
                    </div>
                  </button>
                );
              })}
            </div>
          </>
        )}


      {/* ====================================================== */}
      {/* PILIH NOMOR RUMAH */}
      {/* ====================================================== */}

      {module &&
        inventorySection === 'units' &&
        wilayah &&
        type &&
        !unitId && (
          <>
            <GlassCard className="!p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">

                <div>
                  <div className="text-sm font-bold text-slate-900 dark:text-white">
                    Wilayah {wilayah} · Tipe {type}
                  </div>

                  <p className="text-xs text-slate-500">
                    Pilih nomor rumah. Unit yang ditambahkan pada Data Perumahan otomatis muncul pada modul lain.
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <input
                    className="input-glass !w-auto min-w-[160px] !py-2 text-xs"
                    placeholder={module === 'perumahan' ? 'Cari rumah / kategori / status...' : 'Cari nomor rumah...'}
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />

                  {module === 'perumahan' && canEditOperational && (
                    <button
                      type="button"
                      onClick={openAddUnit}
                      className="btn-primary text-xs"
                    >
                      <Plus className="h-4 w-4" />
                      Tambah Unit
                    </button>
                  )}
                </div>
              </div>
            </GlassCard>


            <div className={cardGridClass}>
              {activeUnits.map((u) => {
                const invCount = db.inventoryItems.filter(
                  (i) => i.unit_id === u.id
                ).length;

                const kelCount = db.kelayakanItems.filter(
                  (i) => i.unit_id === u.id
                ).length;

                const pghCount = db.penghuni.filter(
                  (i) =>
                    i.unit_id === u.id &&
                    i.status_huni === 'Aktif'
                ).length;

                const extra =
                  module === 'inventaris'
                    ? `${invCount} item checklist`
                    : module === 'kelayakan'
                      ? `${kelCount} komponen diperiksa`
                      : module === 'penghuni'
                        ? `${pghCount} penghuni aktif`
                        : `Kapasitas ${u.kapasitas || 0} orang`;

                return (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => {
                      setUnitId(u.id);
                      setDetailSearch('');
                    }}
                    className="rounded-2xl border border-slate-200 bg-white/80 p-4 text-left shadow-sm transition hover:border-emerald-400 hover:shadow-md dark:border-slate-800 dark:bg-slate-900/70"
                  >
                    <div className="flex items-center justify-between">
                      <span className="rounded-lg bg-emerald-500/12 px-2.5 py-1 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                        {u.tipe_rumah}
                      </span>

                      <ChevronRight className="h-4 w-4 text-slate-400" />
                    </div>

                    <div className="mt-3 text-xl font-extrabold text-slate-900 dark:text-white">
                      {u.nomor_rumah}
                    </div>

                    <div className="mt-1 text-xs text-slate-500">
                      {extra}
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <span className="text-[10px] font-medium text-slate-500">
                        Status hunian:
                      </span>
                      <StatusBadge
                        variant={
                          u.status_unit === 'Terisi'
                            ? 'emerald'
                            : u.status_unit === 'Perbaikan'
                              ? 'rose'
                              : 'slate'
                        }
                      >
                        {u.status_unit}
                      </StatusBadge>
                    </div>
                  </button>
                );
              })}

              {activeUnits.length === 0 && (
                <div className="col-span-full">
                  <EmptyState
                    icon={<House />}
                    title={search ? 'Rumah tidak ditemukan' : 'Belum ada unit pada tipe ini'}
                    description={
                      search
                        ? 'Tidak ada rumah yang cocok dengan kata kunci pencarian. Coba kata kunci lain.'
                        : module === 'perumahan'
                          ? 'Tambahkan nomor rumah atau gunakan Import Template untuk memasukkan banyak unit sekaligus.'
                          : 'Belum ada unit. Daftarkan rumah pada Data Perumahan terlebih dahulu.'
                    }
                  />
                </div>
              )}
            </div>
          </>
        )}


      {/* ====================================================== */}
      {/* DETAIL DATA PERUMAHAN */}
      {/* ====================================================== */}

      {selectedUnit &&
        inventorySection === 'units' &&
        module === 'perumahan' && (
          <div className="flex flex-col gap-4">

            <GlassCard className="!p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">

                <div>
                  <div className="text-xs font-semibold text-emerald-600">
                    Detail Unit Perumahan
                  </div>

                  <h2 className="mt-1 text-xl font-extrabold text-slate-900 dark:text-white">
                    {selectedUnit.nomor_rumah}
                  </h2>

                  <p className="text-xs text-slate-500">
                    Wilayah {selectedUnit.kode_wilayah} · Tipe {selectedUnit.tipe_rumah} · {selectedUnit.kategori_mess}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setQrUnit(selectedUnit)}
                    className="btn-ghost text-xs"
                  >
                    <QrCode className="h-4 w-4" />
                    QR Rumah
                  </button>

                  {canEditOperational && (
                    <button
                      type="button"
                      onClick={() => openEditUnit(selectedUnit)}
                      className="btn-primary text-xs"
                    >
                      <Edit3 className="h-4 w-4" />
                      Edit Unit
                    </button>
                  )}
                </div>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {[
                  ['Kamar', selectedUnit.jumlah_kamar],
                  ['Kamar Mandi', selectedUnit.jumlah_km],
                  ['Kapasitas', `${selectedUnit.kapasitas} orang`],
                  ['Status', selectedUnit.status_unit]
                ].map(([label, value]) => (
                  <div
                    key={String(label)}
                    className="rounded-xl bg-slate-100/80 p-3 dark:bg-slate-800/60"
                  >
                    <div className="text-[10px] text-slate-500">
                      {label}
                    </div>

                    <div className="mt-1 text-sm font-bold text-slate-900 dark:text-white">
                      {value}
                    </div>
                  </div>
                ))}
              </div>

              {selectedUnit.catatan && (
                <p className="mt-3 text-xs text-slate-500">
                  Catatan: {selectedUnit.catatan}
                </p>
              )}
            </GlassCard>


            <GlassCard className="!p-4">
              <div className="text-sm font-bold text-slate-900 dark:text-white">
                Data Terhubung pada Unit Ini
              </div>

              <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">

                <button
                  type="button"
                  onClick={() => switchModuleFromUnit('inventaris')}
                  className="rounded-xl bg-blue-500/10 p-3 text-left"
                >
                  <PackageCheck className="h-5 w-5 text-blue-600" />

                  <div className="mt-2 text-xs font-bold">
                    Inventaris
                  </div>

                  <div className="text-xs text-slate-500">
                    {db.inventoryItems.filter(
                      (i) => i.unit_id === selectedUnit.id
                    ).length} item
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => switchModuleFromUnit('kelayakan')}
                  className="rounded-xl bg-amber-500/10 p-3 text-left"
                >
                  <ShieldCheck className="h-5 w-5 text-amber-600" />

                  <div className="mt-2 text-xs font-bold">
                    Kelayakan
                  </div>

                  <div className="text-xs text-slate-500">
                    {db.kelayakanItems.filter(
                      (i) => i.unit_id === selectedUnit.id
                    ).length} komponen
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => switchModuleFromUnit('penghuni')}
                  className="rounded-xl bg-violet-500/10 p-3 text-left"
                >
                  <Users className="h-5 w-5 text-violet-600" />

                  <div className="mt-2 text-xs font-bold">
                    Penghuni
                  </div>

                  <div className="text-xs text-slate-500">
                    {db.penghuni.filter(
                      (i) => i.unit_id === selectedUnit.id
                    ).length} penghuni
                  </div>
                </button>
              </div>
            </GlassCard>
          </div>
        )}


      {/* ====================================================== */}
      {/* DETAIL INVENTARIS UNIT */}
      {/* ====================================================== */}

      {selectedUnit &&
        inventorySection === 'units' &&
        module === 'inventaris' && (
          <div className="flex flex-col gap-4">

            <GlassCard className="!p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">

                <div>
                  <div className="text-xs text-slate-500">
                    Kelengkapan Inventaris · {selectedUnit.kode_wilayah} / {selectedUnit.tipe_rumah} / {selectedUnit.nomor_rumah}
                  </div>

                  <div className="mt-1 text-2xl font-extrabold text-slate-900 dark:text-white">
                    {inventoryForUnit.length
                      ? fmtPct(invSummary.pctTercapai, 2)
                      : 'Belum diisi'}
                  </div>

                  {inventoryForUnit.length > 0 && (
                    <div className="mt-2 w-full max-w-sm">
                      <MiniProgressBar value={invSummary.pctTercapai} />

                      <div className="mt-1 text-[10px] text-slate-500">
                        Dihitung terhadap total bobot master ({totalInvWeight.toFixed(2)}%).
                      </div>
                    </div>
                  )}
                </div>

                {canEditOperational &&
                  inventoryForUnit.length === 0 && (
                    <button
                      type="button"
                      onClick={createInventoryChecklist}
                      className="btn-primary text-xs"
                    >
                      <Layers className="h-4 w-4" />
                      Buat Checklist dari Standar
                    </button>
                  )}
              </div>
            </GlassCard>

            <div className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-white/70 p-3 dark:border-slate-800 dark:bg-slate-900/50 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative w-full sm:max-w-md">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  className="input-glass !pl-9 !py-2 text-xs"
                  placeholder="Cari nama barang, spesifikasi, kondisi..."
                  value={detailSearch}
                  onChange={(e) => setDetailSearch(e.target.value)}
                />
              </div>
              <span className="text-[11px] text-slate-500">
                {filteredInventoryForUnit.length} dari {inventoryForUnit.length} item
              </span>
            </div>

            {filteredInventoryForUnit.length > 0 ? (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {filteredInventoryForUnit.map((item) => {
                  const calc = calcInventoryItemAchievement(item);

                  return (
                    <div
                      key={item.id}
                      className="rounded-2xl border border-slate-200 bg-white/80 p-4 dark:border-slate-800 dark:bg-slate-900/70"
                    >
                      <div className="flex items-start justify-between gap-2">

                        <div>
                          <div className="text-sm font-bold text-slate-900 dark:text-white">
                            {item.nama_barang}
                          </div>

                          {canSeeTemplates && (
                            <div className="mt-1 text-[10px] text-slate-500">
                              {item.spesifikasi} · Bobot {item.bobot}%
                            </div>
                          )}
                        </div>

                        <StatusBadge
                          variant={
                            calc.actual >= item.qty_standar
                              ? 'emerald'
                              : 'amber'
                          }
                        >
                          {calc.actual}/{item.qty_standar}
                        </StatusBadge>
                      </div>

                      <div className="mt-3 grid grid-cols-4 gap-1 text-center text-[10px]">

                        <div className="rounded-lg bg-emerald-500/10 p-2">
                          <b className="text-emerald-600">
                            {item.qty_baik}
                          </b>
                          <div>Baik</div>
                        </div>

                        <div className="rounded-lg bg-amber-500/10 p-2">
                          <b className="text-amber-600">
                            {item.qty_service}
                          </b>
                          <div>Service</div>
                        </div>

                        <div className="rounded-lg bg-rose-500/10 p-2">
                          <b className="text-rose-600">
                            {item.qty_rusak}
                          </b>
                          <div>Rusak</div>
                        </div>

                        <div className="rounded-lg bg-slate-500/10 p-2">
                          <b>{item.qty_hilang}</b>
                          <div>Hilang</div>
                        </div>
                      </div>

                      {canEditOperational && (
                        <button
                          type="button"
                          onClick={() => openInventoryEdit(item)}
                          className="btn-ghost mt-3 w-full text-xs"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          Update Checklist
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : inventoryForUnit.length > 0 ? (
              <EmptyState
                icon={<Search />}
                title="Data inventaris tidak ditemukan"
                description="Coba gunakan kata kunci lain untuk mencari barang pada unit ini."
              />
            ) : (
              <EmptyState
                icon={<PackageCheck />}
                title="Checklist belum dibuat"
                description="Unit ini sudah tersedia di Inventaris. Buat checklist dari standar tipe rumah untuk mulai mengisi barang aktual."
              />
            )}
          </div>
        )}


      {/* ====================================================== */}
      {/* DETAIL KELAYAKAN UNIT */}
      {/* Rekap dan rincian hanya tampil setelah kartu unit dipilih. */}
      {/* ====================================================== */}

      {selectedUnit && inventorySection === 'units' && module === 'kelayakan' && (
      <section className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Rekap Kondisi Rumah
            </h3>
            <p className="text-xs text-slate-500">
              {kelayakanDisplayUnit
                ? `${kelayakanDisplayUnit.kode_wilayah} · ${kelayakanDisplayUnit.tipe_rumah} · ${kelayakanDisplayUnit.nomor_rumah}`
                : moduleUnits.length > 1
                  ? 'Pilih kartu nomor rumah untuk melihat rekapnya.'
                  : 'Belum ada unit rumah yang dapat direkap.'}
            </p>
          </div>

          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
            <div className="rounded-xl bg-slate-100 px-3 py-2 text-xs dark:bg-slate-800">
              Komponen diperiksa:
              <strong className="ml-1">
                {completedKelayakanComponents.length} / {requiredKelayakanComponents.length}
              </strong>
            </div>
            <div className="relative w-full sm:w-72">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                className="input-glass !pl-9 !py-2 text-xs"
                placeholder="Cari komponen, mis. meteran listrik..."
                value={detailSearch}
                onChange={(e) => setDetailSearch(e.target.value)}
              />
            </div>
          </div>
        </div>

        {kelayakanComplete ? (
          <>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-2xl border border-rose-500/20 bg-rose-500/5 p-4">
                <div className="text-xs font-semibold text-rose-600">
                  Rusak Berat
                </div>
                <div className="mt-2 text-2xl font-extrabold text-rose-600">
                  {fmtPct(kelSummary.pctRb, 2)}
                </div>
                <div className="mt-1 text-xs text-slate-500">
                  {kelSummary.totalRb} unit kondisi
                </div>
              </div>

              <div className="rounded-2xl border border-amber-500/20 bg-amber-500/5 p-4">
                <div className="text-xs font-semibold text-amber-600">
                  Rusak Ringan
                </div>
                <div className="mt-2 text-2xl font-extrabold text-amber-600">
                  {fmtPct(kelSummary.pctRr, 2)}
                </div>
                <div className="mt-1 text-xs text-slate-500">
                  {kelSummary.totalRr} unit kondisi
                </div>
              </div>

              <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/5 p-4">
                <div className="text-xs font-semibold text-emerald-600">
                  Baik
                </div>
                <div className="mt-2 text-2xl font-extrabold text-emerald-600">
                  {fmtPct(kelSummary.pctBaik, 2)}
                </div>
                <div className="mt-1 text-xs text-slate-500">
                  {kelSummary.totalBaik} unit kondisi
                </div>
              </div>
            </div>

            <div className="space-y-2 rounded-xl border border-slate-200 p-3 dark:border-slate-800">
              <div className="flex justify-between text-xs font-semibold">
                <span>Distribusi kondisi rumah</span>
                <span>{kelSummary.totalJumlah} total item</span>
              </div>

              <div className="flex h-4 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                <div
                  className="h-full bg-rose-500"
                  style={{ width: `${kelSummary.pctRb}%` }}
                  title="Rusak Berat"
                />
                <div
                  className="h-full bg-amber-500"
                  style={{ width: `${kelSummary.pctRr}%` }}
                  title="Rusak Ringan"
                />
                <div
                  className="h-full bg-emerald-500"
                  style={{ width: `${kelSummary.pctBaik}%` }}
                  title="Baik"
                />
              </div>

              <div className="flex flex-wrap gap-x-4 gap-y-1 text-[10px] text-slate-500">
                <span>● Rusak Berat</span>
                <span>● Rusak Ringan</span>
                <span>● Baik</span>
              </div>
            </div>
          </>
        ) : (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4">
            <div className="font-bold text-sm text-amber-700 dark:text-amber-300">
              Rekap persentase belum tersedia
            </div>

            <p className="mt-1 text-xs text-amber-700 dark:text-amber-200">
              Lengkapi seluruh komponen dan pastikan jumlah Rusak Berat,
              Rusak Ringan, serta Baik sesuai standar setiap komponen.
              Persentase baru dihitung setelah seluruh data valid.
            </p>

            {missingKelayakanComponents.length > 0 && (
              <div className="mt-3">
                <div className="mb-1 text-xs font-bold text-amber-800 dark:text-amber-200">
                  Komponen belum lengkap:
                </div>
                <div className="flex flex-wrap gap-1">
                  {missingKelayakanComponents.map((component) => (
                    <span
                      key={component.komponen}
                      className="rounded-lg bg-amber-500/10 px-2 py-1 text-[10px] text-amber-800 dark:text-amber-200"
                    >
                      {component.komponen}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {kelSummary.invalidRows > 0 && (
              <p className="mt-2 text-xs font-semibold text-rose-600 dark:text-rose-300">
                Ada {kelSummary.invalidRows} komponen yang jumlah kondisinya
                belum valid atau membutuhkan penyesuaian data lama.
              </p>
            )}
          </div>
        )}

        {filteredKelayakanForUnit.length > 0 ? (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {filteredKelayakanForUnit.map((item) => {
              const hasLegacyData =
                Number(item.rusak_sedang || 0) > 0;

              const rowValid =
                validateKelayakanRow(item).isValid &&
                !hasLegacyData;
              const photoCount = parseKelayakanPhotos(item.foto_unit_json).length;

              return (
                <div
                  key={item.id}
                  className="rounded-2xl border border-slate-200 bg-white/60 p-4 dark:border-slate-800 dark:bg-slate-900/40"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-bold text-sm text-slate-900 dark:text-white">
                        {item.komponen}
                      </div>
                      <div className="mt-1 text-[10px] text-slate-500">
                        Standar: {item.jumlah} {item.satuan}
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <span
                        className={`rounded-lg px-2 py-1 text-[10px] font-bold ${
                          rowValid
                            ? 'bg-emerald-500/10 text-emerald-600'
                            : 'bg-amber-500/10 text-amber-600'
                        }`}
                      >
                        {rowValid ? 'Lengkap' : 'Perlu diperiksa'}
                      </span>
                      <span className="text-[10px] text-slate-500">
                        {photoCount}/{Math.max(0, Math.floor(Number(item.jumlah) || 0))} Foto
                      </span>
                    </div>
                  </div>

                  <div className="mt-3 grid grid-cols-3 gap-2">
                    <div className="rounded-lg bg-rose-500/10 p-2">
                      <div className="text-[10px] text-rose-600">
                        Rusak Berat
                      </div>
                      <div className="mt-1 font-bold text-rose-600">
                        {item.rusak_berat}
                      </div>
                    </div>

                    <div className="rounded-lg bg-amber-500/10 p-2">
                      <div className="text-[10px] text-amber-600">
                        Rusak Ringan
                      </div>
                      <div className="mt-1 font-bold text-amber-600">
                        {item.rusak_ringan}
                      </div>
                    </div>

                    <div className="rounded-lg bg-emerald-500/10 p-2">
                      <div className="text-[10px] text-emerald-600">
                        Baik
                      </div>
                      <div className="mt-1 font-bold text-emerald-600">
                        {item.baik}
                      </div>
                    </div>
                  </div>

                  {hasLegacyData && (
                    <div className="mt-2 rounded-lg bg-amber-500/10 p-2 text-[10px] text-amber-700 dark:text-amber-200">
                      Data lama perlu diperiksa dan diklasifikasikan
                      ulang berdasarkan kondisi fisik sebenarnya.
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => openKelayakanEdit(item)}
                    className="btn-ghost mt-3 w-full text-xs"
                  >
                    Periksa / Ubah Kondisi
                  </button>
                </div>
              );
            })}
          </div>
        ) : kelayakanForUnit.length > 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center dark:border-slate-700">
            <div className="text-sm font-semibold text-slate-600 dark:text-slate-300">
              Komponen tidak ditemukan
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Tidak ada komponen yang cocok dengan kata kunci pencarian.
            </p>
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center dark:border-slate-700">
            <div className="text-sm font-semibold text-slate-600 dark:text-slate-300">
              Belum ada data kelayakan
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Buat checklist komponen untuk mulai mencatat kondisi rumah.
            </p>
          </div>
        )}
      </section>
      )}

      {/* ====================================================== */}
      {/* DETAIL PENGHUNI UNIT */}
      {/* ====================================================== */}

      {selectedUnit &&
        inventorySection === 'units' &&
        module === 'penghuni' && (
          <div className="flex flex-col gap-4">

            <GlassCard className="!p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">

                <div>
                  <div className="text-xs text-slate-500">
                    Data Penghuni · {selectedUnit.kode_wilayah} / {selectedUnit.tipe_rumah} / {selectedUnit.nomor_rumah}
                  </div>

                  <div className="mt-1 text-xl font-extrabold text-slate-900 dark:text-white">
                    {activeResidentCount} / {selectedUnit.kapasitas || '-'} Penghuni Aktif
                  </div>
                </div>

                <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
                  <div className="relative w-full sm:w-64">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      className="input-glass !pl-9 !py-2 text-xs"
                      placeholder="Cari nama, jabatan, NIK..."
                      value={detailSearch}
                      onChange={(e) => setDetailSearch(e.target.value)}
                    />
                  </div>
                  {canEditOperational && (
                    <button
                      type="button"
                      onClick={() => setPenghuniModal(true)}
                      className="btn-primary text-xs"
                    >
                      <Plus className="h-4 w-4" />
                      Tambah Penghuni
                    </button>
                  )}
                </div>
              </div>
              <div className="mt-2 text-[11px] text-slate-500">
                Menampilkan {filteredPenghuniForUnit.length} dari {penghuniForUnit.length} penghuni
              </div>
            </GlassCard>


            {filteredPenghuniForUnit.length > 0 || (!normalizedDetailSearch && vacantResidentSlots > 0) ? (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {filteredPenghuniForUnit.map((p) => (
                  <div
                    key={p.id}
                    className="rounded-2xl border border-slate-200 bg-white/80 p-4 dark:border-slate-800 dark:bg-slate-900/70"
                  >
                    <div className="flex items-start gap-3">
                      {p.foto_url ? <img src={p.foto_url} alt={`Foto ${p.nama}`} className="h-14 w-14 rounded-xl object-cover border border-slate-200 dark:border-slate-700" /> : <div className="h-14 w-14 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400"><Users className="h-6 w-6" /></div>}
                      <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">

                      <div>
                        <div className="text-sm font-bold text-slate-900 dark:text-white">
                          {p.nama}
                        </div>

                        <div className="mt-1 text-xs text-slate-500">
                          {p.jabatan} · {p.golongan}
                        </div>
                      </div>

                      <StatusBadge
                        variant={
                          p.status_huni === 'Aktif'
                            ? 'emerald'
                            : 'slate'
                        }
                      >
                        {p.status_huni}
                      </StatusBadge>
                    </div>

                    <div className="mt-2 grid grid-cols-2 gap-2 text-[10px] text-slate-500">
                      <div>NIK / ID: {p.nik || '-'}</div>
                      <div>
                        {p.status_nikah} · {p.jenis_karyawan}
                      </div>
                    </div>

                      </div>
                    </div>

                    {canEditOperational && (
                      <button
                        type="button"
                        onClick={() =>
                          queueDelete(
                            'penghuni',
                            p.id,
                            `Penghuni ${p.nama}`,
                            `Hapus penghuni dari ${selectedUnit.nomor_rumah}`,
                            selectedUnit.kode_wilayah
                          )
                        }
                        className="btn-ghost mt-3 w-full text-xs text-rose-500"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Hapus Data
                      </button>
                    )}
                  </div>
                ))}
                {!normalizedDetailSearch && Array.from({ length: vacantResidentSlots }, (_, slotIndex) => (
                  <button
                    key={`vacant-resident-${slotIndex}`}
                    type="button"
                    onClick={() => { setPenghuniPhotoBase64(''); setPenghuniModal(true); }}
                    className="min-h-32 rounded-2xl border-2 border-dashed border-emerald-500/35 bg-emerald-500/5 p-4 flex items-center gap-3 text-left transition hover:border-emerald-500 hover:bg-emerald-500/10"
                  >
                    <div className="h-14 w-14 shrink-0 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400"><Users className="h-6 w-6" /></div>
                    <div><div className="text-xs font-bold text-slate-700 dark:text-slate-200">Slot Penghuni {activeResidentCount + slotIndex + 1}</div><div className="mt-1 text-[10px] text-slate-500">Belum terdaftar · Foto penghuni ditambahkan saat pendaftaran</div><div className="mt-2 text-[10px] font-bold text-emerald-600">+ Tambah Penghuni</div></div>
                  </button>
                ))}
              </div>
            ) : penghuniForUnit.length > 0 ? (
              <EmptyState
                icon={<Search />}
                title="Penghuni tidak ditemukan"
                description="Coba nama, jabatan, atau NIK yang lain."
              />
            ) : (
              <EmptyState
                icon={<Users />}
                title="Belum ada penghuni"
                description="Tambahkan penghuni untuk menghubungkannya dengan unit rumah yang dipilih."
              />
            )}
          </div>
        )}


      {/* ====================================================== */}
      {/* MODAL TAMBAH / EDIT UNIT */}
      {/* ====================================================== */}

      <Modal
        open={unitModal}
        onClose={() => setUnitModal(false)}
        title={
          editingUnit
            ? `Edit Unit ${editingUnit.nomor_rumah}`
            : `Tambah Unit · ${wilayah || ''}`
        }
        subtitle="Unit yang disimpan langsung tersedia di modul Inventaris, Kelayakan, dan Data Penghuni."
      >
        <form
          onSubmit={saveUnit}
          className="grid grid-cols-1 gap-3 sm:grid-cols-2"
        >
          <div>
            <label className="mb-1 block text-xs font-semibold">
              Nomor Rumah *
            </label>

            <input
              className="input-glass"
              value={unitForm.nomor_rumah}
              onChange={(e) =>
                setUnitForm({
                  ...unitForm,
                  nomor_rumah: e.target.value
                })
              }
              placeholder="Contoh D1"
              required
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold">
              Tipe Rumah *
            </label>

            <select
              className="input-glass"
              value={unitForm.tipe_rumah}
              onChange={(e) =>
                setUnitForm({
                  ...unitForm,
                  tipe_rumah: e.target.value as HouseType
                })
              }
            >
              {HOUSE_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold">
              Kategori
            </label>

            <select
              className="input-glass"
              value={unitForm.kategori_mess}
              onChange={(e) =>
                setUnitForm({
                  ...unitForm,
                  kategori_mess: e.target.value
                })
              }
            >
              {APP_CONFIG.MESS_CATEGORIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold">
              Status
            </label>

            <select
              className="input-glass"
              value={unitForm.status_unit}
              onChange={(e) =>
                setUnitForm({
                  ...unitForm,
                  status_unit: e.target.value as UnitRecord['status_unit']
                })
              }
            >
              <option>Terisi</option>
              <option>Kosong</option>
              <option>Perbaikan</option>
              <option>Khusus</option>
            </select>
          </div>

          <div className="grid grid-cols-3 gap-2 sm:col-span-2">
            {(['jumlah_kamar', 'jumlah_km', 'kapasitas'] as const).map(
              (field) => (
                <div key={field}>
                  <label className="mb-1 block text-xs font-semibold">
                    {field === 'jumlah_kamar'
                      ? 'Kamar'
                      : field === 'jumlah_km'
                        ? 'Kamar Mandi'
                        : 'Kapasitas'}
                  </label>

                  <input
                    type="number"
                    min="0"
                    className="input-glass"
                    value={unitForm[field]}
                    onChange={(e) =>
                      setUnitForm({
                        ...unitForm,
                        [field]: e.target.value
                      })
                    }
                  />
                </div>
              )
            )}
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-semibold">
              Keterangan
            </label>

            <textarea
              rows={2}
              className="input-glass"
              value={unitForm.catatan}
              onChange={(e) =>
                setUnitForm({
                  ...unitForm,
                  catatan: e.target.value
                })
              }
            />
          </div>

          <div className="flex justify-end gap-2 sm:col-span-2">
            <button
              type="button"
              onClick={() => setUnitModal(false)}
              className="btn-ghost text-xs"
            >
              Batal
            </button>

            <button
              type="submit"
              className="btn-primary text-xs"
            >
              <Save className="h-3.5 w-3.5" />
              Simpan Unit
            </button>
          </div>
        </form>
      </Modal>


      {/* ====================================================== */}
      {/* MODAL EDIT INVENTARIS */}
      {/* ====================================================== */}

      <Modal
        open={Boolean(inventoryModal)}
        onClose={() => setInventoryModal(null)}
        title={
          inventoryModal
            ? `Update ${inventoryModal.nama_barang}`
            : ''
        }
        subtitle={
          inventoryModal && selectedUnit
            ? `${selectedUnit.kode_wilayah} · ${selectedUnit.tipe_rumah} · ${selectedUnit.nomor_rumah} · Standar ${inventoryModal.qty_standar}`
            : ''
        }
      >
        {inventoryModal && (
          <form
            onSubmit={saveInventory}
            className="grid grid-cols-2 gap-3 sm:grid-cols-4"
          >
            {(
              [
                'qty_baik',
                'qty_service',
                'qty_rusak',
                'qty_hilang'
              ] as const
            ).map((field) => (
              <div key={field}>
                <label className="mb-1 block text-xs font-semibold">
                  {field === 'qty_baik'
                    ? 'Qty Baik'
                    : field === 'qty_service'
                      ? 'Qty Service'
                      : field === 'qty_rusak'
                        ? 'Qty Rusak'
                        : 'Qty Hilang'}
                </label>

                <input
                  type="number"
                  min="0"
                  className="input-glass"
                  value={invForm[field]}
                  onChange={(e) =>
                    setInvForm({
                      ...invForm,
                      [field]: e.target.value
                    })
                  }
                />
              </div>
            ))}

            <div className="col-span-2 sm:col-span-4">
              <label className="mb-1 block text-xs font-semibold">
                Keterangan
              </label>

              <textarea
                rows={2}
                className="input-glass"
                value={invForm.keterangan}
                onChange={(e) =>
                  setInvForm({
                    ...invForm,
                    keterangan: e.target.value
                  })
                }
              />
            </div>

            <div className="col-span-2 flex justify-end gap-2 sm:col-span-4">
              <button
                type="button"
                onClick={() => setInventoryModal(null)}
                className="btn-ghost text-xs"
              >
                Batal
              </button>

              <button
                type="submit"
                className="btn-primary text-xs"
              >
                Simpan
              </button>
            </div>
          </form>
        )}
      </Modal>


      {/* ====================================================== */}
      {/* MODAL EDIT KELAYAKAN */}
      {/* ====================================================== */}

      <Modal
        open={Boolean(kelayakanModal)}
        onClose={() => {
          if (photoUploadingUnit === null) setKelayakanModal(null);
        }}
        maxWidthClass="max-w-3xl"
        title={
          kelayakanModal
            ? `Periksa ${kelayakanModal.komponen}`
            : ''
        }
        subtitle={
          kelayakanModal
            ? `Standar ${kelayakanModal.jumlah} ${kelayakanModal.satuan}`
            : ''
        }
      >
        {kelayakanModal && (
          <form
            onSubmit={saveKelayakan}
            className="grid grid-cols-1 gap-3 sm:grid-cols-3"
          >
            {Number(kelayakanModal.rusak_sedang || 0) > 0 && (
              <div className="col-span-full rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-200">
                <div className="mb-1 font-bold">
                  Perlu penyesuaian data lama
                </div>
                Data sebelumnya memiliki jumlah kondisi yang belum
                masuk ke klasifikasi baru sebanyak{' '}
                <strong>{kelayakanModal.rusak_sedang}</strong>.
                Periksa kondisi fisik komponen dan distribusikan
                jumlah tersebut secara manual ke tiga kategori
                di bawah. Data tidak akan dipindahkan otomatis.
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-semibold">
                Rusak Berat
              </label>
              <input
                type="number"
                min="0"
                step="1"
                className="input-glass"
                value={kelForm.rusak_berat}
                onChange={(e) =>
                  setKelForm({
                    ...kelForm,
                    rusak_berat: e.target.value
                  })
                }
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold">
                Rusak Ringan
              </label>
              <input
                type="number"
                min="0"
                step="1"
                className="input-glass"
                value={kelForm.rusak_ringan}
                onChange={(e) =>
                  setKelForm({
                    ...kelForm,
                    rusak_ringan: e.target.value
                  })
                }
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold">
                Baik
              </label>
              <input
                type="number"
                min="0"
                step="1"
                className="input-glass"
                value={kelForm.baik}
                onChange={(e) =>
                  setKelForm({
                    ...kelForm,
                    baik: e.target.value
                  })
                }
              />
            </div>

            <div className="col-span-full rounded-2xl border border-slate-200 p-3 dark:border-slate-700">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-bold text-slate-900 dark:text-white">
                    Dokumentasi Foto per Unit
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500">
                    Setiap unit komponen memiliki foto tersendiri. Foto akan diunggah ke Google Drive.
                  </p>
                </div>
                <span className="rounded-lg bg-slate-100 px-2 py-1 text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  {kelayakanPhotos.length} / {Math.max(0, Math.floor(Number(kelayakanModal.jumlah) || 0))} foto
                </span>
              </div>

              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {Array.from(
                  { length: Math.max(0, Math.floor(Number(kelayakanModal.jumlah) || 0)) },
                  (_, index) => index + 1
                ).map((unitIndex) => {
                  const photo = kelayakanPhotos.find((item) => item.unit_index === unitIndex);
                  const isUploading = photoUploadingUnit === unitIndex;

                  return (
                    <div
                      key={unitIndex}
                      className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50/80 p-2 dark:border-slate-700 dark:bg-slate-950/40"
                    >
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
                          {kelayakanModal.komponen} {unitIndex}
                        </span>
                        <span className={`text-[10px] font-semibold ${photo ? 'text-emerald-600' : 'text-slate-400'}`}>
                          {photo ? 'Foto tersimpan' : 'Belum ada foto'}
                        </span>
                      </div>

                      {photo ? (
                        <a
                          href={photo.foto_url}
                          target="_blank"
                          rel="noreferrer"
                          className="block overflow-hidden rounded-lg border border-slate-200 dark:border-slate-700"
                          title="Buka foto asli di Google Drive"
                        >
                          <img
                            src={driveImagePreview(photo)}
                            alt={`Foto ${photo.label}`}
                            className="h-32 w-full object-cover"
                            loading="lazy"
                          />
                        </a>
                      ) : (
                        <div className="flex h-32 flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 text-slate-400 dark:border-slate-700">
                          <ImageIcon className="h-7 w-7" />
                          <span className="text-[10px]">Foto belum tersedia</span>
                        </div>
                      )}

                      {photo?.captured_at && (
                        <div className="mt-2 text-[10px] text-slate-500">
                          Diambil: {new Date(photo.captured_at).toLocaleString('id-ID')}
                        </div>
                      )}

                      <input
                        ref={(element) => {
                          kelayakanPhotoInputRefs.current[unitIndex] = element;
                        }}
                        type="file"
                        accept="image/*"
                        capture="environment"
                        className="hidden"
                        onChange={(event) => {
                          const file = event.currentTarget.files?.[0];
                          void handleKelayakanPhotoChange(unitIndex, file);
                          event.currentTarget.value = '';
                        }}
                      />

                      {canEditOperational && (
                        <button
                          type="button"
                          disabled={photoUploadingUnit !== null}
                          onClick={() => kelayakanPhotoInputRefs.current[unitIndex]?.click()}
                          className="btn-ghost mt-2 w-full text-xs disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {isUploading ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Camera className="h-3.5 w-3.5" />
                          )}
                          {isUploading ? 'Mengunggah foto...' : photo ? 'Ambil Ulang Foto' : 'Ambil Foto Kamera'}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="col-span-full">
              <div
                className={`text-xs font-semibold ${
                  n(kelForm.rusak_berat) +
                  n(kelForm.rusak_ringan) +
                  n(kelForm.baik) === kelayakanModal.jumlah
                    ? 'text-emerald-600'
                    : 'text-rose-500'
                }`}
              >
                Total kondisi:{' '}
                {n(kelForm.rusak_berat) +
                  n(kelForm.rusak_ringan) +
                  n(kelForm.baik)}
                {' / '}
                {kelayakanModal.jumlah}
              </div>

              <label className="mb-1 mt-3 block text-xs font-semibold">
                Keterangan
              </label>
              <textarea
                rows={2}
                className="input-glass"
                value={kelForm.keterangan}
                onChange={(e) =>
                  setKelForm({
                    ...kelForm,
                    keterangan: e.target.value
                  })
                }
              />
            </div>

            <div className="col-span-full flex justify-end gap-2">
              <button
                type="button"
                disabled={photoUploadingUnit !== null}
                onClick={() => setKelayakanModal(null)}
                className="btn-ghost text-xs disabled:opacity-50"
              >
                Batal
              </button>

              <button
                type="submit"
                disabled={photoUploadingUnit !== null}
                className="btn-primary text-xs disabled:opacity-50"
              >
                Simpan
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* ====================================================== */}
      {/* MODAL TAMBAH PENGHUNI */}
      {/* ====================================================== */}

      <Modal
        open={penghuniModal}
        onClose={() => setPenghuniModal(false)}
        title="Tambah Penghuni"
        subtitle={
          selectedUnit
            ? `${selectedUnit.kode_wilayah} · ${selectedUnit.tipe_rumah} · ${selectedUnit.nomor_rumah}`
            : ''
        }
      >
        <form
          onSubmit={savePenghuni}
          className="grid grid-cols-1 gap-3 sm:grid-cols-2"
        >
          <div>
            <label className="mb-1 block text-xs font-semibold">
              NIK / ID Karyawan
            </label>

            <input
              className="input-glass"
              value={pghForm.nik}
              onChange={(e) =>
                setPghForm({
                  ...pghForm,
                  nik: e.target.value
                })
              }
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold">
              Nama Penghuni *
            </label>

            <input
              className="input-glass"
              value={pghForm.nama}
              onChange={(e) =>
                setPghForm({
                  ...pghForm,
                  nama: e.target.value
                })
              }
              required
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold">
              Jabatan
            </label>

            <input
              className="input-glass"
              value={pghForm.jabatan}
              onChange={(e) =>
                setPghForm({
                  ...pghForm,
                  jabatan: e.target.value
                })
              }
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold">
              Golongan
            </label>

            <select
              className="input-glass"
              value={pghForm.golongan}
              onChange={(e) =>
                setPghForm({
                  ...pghForm,
                  golongan: e.target.value as PenghuniRecord['golongan']
                })
              }
            >
              {[
                'Manager',
                'Staff',
                'Mandor',
                'Non Mandor',
                'Outsourcing',
                'BHL',
                'Lainnya'
              ].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold">
              Status Pernikahan
            </label>

            <select
              className="input-glass"
              value={pghForm.status_nikah}
              onChange={(e) =>
                setPghForm({
                  ...pghForm,
                  status_nikah: e.target.value as PenghuniRecord['status_nikah']
                })
              }
            >
              <option>Lajang</option>
              <option>Menikah</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold">
              Jenis Karyawan
            </label>

            <select
              className="input-glass"
              value={pghForm.jenis_karyawan}
              onChange={(e) =>
                setPghForm({
                  ...pghForm,
                  jenis_karyawan: e.target.value as PenghuniRecord['jenis_karyawan']
                })
              }
            >
              <option>Tempatan</option>
              <option>Lokal</option>
              <option>Kontraktor</option>
            </select>
          </div>

          <div className="sm:col-span-2 rounded-xl border border-dashed border-emerald-500/40 bg-emerald-500/5 p-3">
            <div className="mb-2 flex items-center justify-between gap-2">
              <label className="text-xs font-semibold">Foto Penghuni</label>
              <span className="text-[10px] text-slate-500">Kamera atau Galeri · Maks. 8 MB</span>
            </div>
            <div className="flex flex-wrap gap-2">
              <label className="btn-ghost text-xs cursor-pointer"><Camera className="h-3.5 w-3.5" /> Ambil dari Kamera<input type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => { handlePenghuniPhoto(e.target.files?.[0]); e.currentTarget.value = ''; }} /></label>
              <label className="btn-ghost text-xs cursor-pointer"><ImageIcon className="h-3.5 w-3.5" /> Pilih dari Galeri<input type="file" accept="image/*" className="hidden" onChange={(e) => { handlePenghuniPhoto(e.target.files?.[0]); e.currentTarget.value = ''; }} /></label>
            </div>
            {penghuniPhotoBase64 && <div className="mt-3 flex items-center gap-3"><img src={penghuniPhotoBase64} alt="Pratinjau foto penghuni" className="h-20 w-20 rounded-xl object-cover" /><button type="button" onClick={() => setPenghuniPhotoBase64('')} className="text-xs text-rose-500">Hapus Foto</button></div>}
            <p className="mt-2 text-[10px] text-slate-500">Setiap penghuni memiliki satu foto tersendiri. Jumlah slot mengikuti kapasitas rumah dan penghuni aktif yang terdaftar.</p>
          </div>

          <div className="flex justify-end gap-2 sm:col-span-2">
            <button
              type="button"
              onClick={() => setPenghuniModal(false)}
              className="btn-ghost text-xs"
            >
              Batal
            </button>

            <button
              type="submit"
              className="btn-primary text-xs"
            >
              {uploadingPenghuniPhoto ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {uploadingPenghuniPhoto ? 'Mengunggah Foto...' : 'Simpan Penghuni'}
            </button>
          </div>
        </form>
      </Modal>


      {/* ====================================================== */}
      {/* MODAL EDIT MASTER STANDAR */}
      {/* ====================================================== */}

      <Modal
        open={Boolean(templateModal)}
        onClose={() => setTemplateModal(null)}
        title={
          templateModal
            ? `Edit Standar: ${templateModal.nama_barang}`
            : ''
        }
        subtitle="Perubahan master akan memengaruhi checklist baru yang dibuat setelahnya. Checklist rumah yang sudah tersimpan tidak diubah otomatis."
      >
        {templateModal && (
          <form
            onSubmit={(e) => {
              e.preventDefault();

              const updated = {
                ...templateModal,
                ...templateForm,
                qty_standar: n(templateForm.qty_standar),
                bobot: n(templateForm.bobot)
              };

              queueUpsert(
                'inventoryTemplates',
                updated,
                `Standar ${updated.tipe_rumah} · ${updated.nama_barang}`,
                `Qty ${updated.qty_standar}, bobot ${updated.bobot}%`
              );

              setTemplateModal(null);
            }}
            className="grid grid-cols-2 gap-3"
          >
            <div className="col-span-2">
              <label className="mb-1 block text-xs font-semibold">
                Spesifikasi
              </label>

              <input
                className="input-glass"
                value={templateForm.spesifikasi}
                onChange={(e) =>
                  setTemplateForm({
                    ...templateForm,
                    spesifikasi: e.target.value
                  })
                }
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold">
                Masa Pakai
              </label>

              <input
                className="input-glass"
                value={templateForm.masa_pakai}
                onChange={(e) =>
                  setTemplateForm({
                    ...templateForm,
                    masa_pakai: e.target.value
                  })
                }
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold">
                Qty Standar
              </label>

              <input
                type="number"
                min="0"
                className="input-glass"
                value={templateForm.qty_standar}
                onChange={(e) =>
                  setTemplateForm({
                    ...templateForm,
                    qty_standar: e.target.value
                  })
                }
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold">
                Bobot (%)
              </label>

              <input
                type="number"
                min="0"
                max="100"
                step="0.01"
                className="input-glass"
                value={templateForm.bobot}
                onChange={(e) =>
                  setTemplateForm({
                    ...templateForm,
                    bobot: e.target.value
                  })
                }
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold">
                Prioritas
              </label>

              <select
                className="input-glass"
                value={templateForm.status_wajib}
                onChange={(e) =>
                  setTemplateForm({
                    ...templateForm,
                    status_wajib: e.target.value as InventoryTemplateItem['status_wajib']
                  })
                }
              >
                <option>Must Have</option>
                <option>Need To Have</option>
                <option>Nice To Have</option>
              </select>
            </div>

            <div className="col-span-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setTemplateModal(null)}
                className="btn-ghost text-xs"
              >
                Batal
              </button>

              <button
                type="submit"
                className="btn-primary text-xs"
              >
                Simpan Standar
              </button>
            </div>
          </form>
        )}
      </Modal>


      {/* ====================================================== */}
      {/* MODAL PRATINJAU IMPORT OPERASIONAL */}
      {/* ====================================================== */}

      <Modal
        open={Boolean(importPreview)}
        onClose={() => setImportPreview(null)}
        title="Pratinjau Import Excel"
        subtitle={
          importPreview
            ? `${importPreview.fileName} · ${importPreview.rows.length} baris siap diproses`
            : ''
        }
        maxWidthClass="max-w-3xl"
      >
        {importPreview && (
          <div className="flex flex-col gap-3">

            <div className="grid grid-cols-2 gap-2">

              <div className="rounded-xl bg-emerald-500/10 p-3">
                <div className="text-xs text-emerald-700">
                  Siap diimpor
                </div>

                <div className="text-2xl font-extrabold text-emerald-700">
                  {importPreview.rows.length}
                </div>
              </div>

              <div className="rounded-xl bg-amber-500/10 p-3">
                <div className="text-xs text-amber-700">
                  Baris bermasalah
                </div>

                <div className="text-2xl font-extrabold text-amber-700">
                  {importPreview.errors.length}
                </div>
              </div>
            </div>

            {importPreview.errors.length > 0 && (
              <div className="max-h-40 overflow-y-auto rounded-xl bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-200">
                {importPreview.errors.map((e, i) => (
                  <div key={i}>{e}</div>
                ))}
              </div>
            )}

            <div className="max-h-52 overflow-y-auto rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-800">
              {importPreview.rows.slice(0, 20).map((r, i) => (
                <div
                  key={`${r.collection}-${i}`}
                  className="flex justify-between gap-2 border-b border-slate-200/60 py-2 last:border-0 dark:border-slate-800"
                >
                  <span className="font-semibold">
                    {r.label}
                  </span>

                  <span className="text-slate-500">
                    {r.detail}
                  </span>
                </div>
              ))}

              {importPreview.rows.length > 20 && (
                <div className="pt-2 text-slate-500">
                  dan {importPreview.rows.length - 20} baris lainnya...
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setImportPreview(null)}
                className="btn-ghost text-xs"
              >
                Batal
              </button>

              <button
                type="button"
                onClick={commitImport}
                disabled={importPreview.rows.length === 0}
                className="btn-primary text-xs"
              >
                Masukkan {importPreview.rows.length} baris ke Draf
              </button>
            </div>
          </div>
        )}
      </Modal>


      {/* ====================================================== */}
      {/* MODAL PRATINJAU IMPORT STANDAR INVENTARIS */}
      {/* ====================================================== */}

      <Modal
        open={Boolean(standardImportPreview)}
        onClose={() => setStandardImportPreview(null)}
        title="Pratinjau Import Standar Inventaris"
        subtitle={
          standardImportPreview
            ? `${standardImportPreview.fileName} · ${standardImportPreview.rows.length} baris`
            : ''
        }
        maxWidthClass="max-w-3xl"
      >
        {standardImportPreview && (
          <div className="flex flex-col gap-3">

            <div className="grid grid-cols-2 gap-2">

              <div className="rounded-xl bg-emerald-500/10 p-3">
                <div className="text-xs text-emerald-700 dark:text-emerald-300">
                  Data ditemukan
                </div>

                <div className="text-2xl font-extrabold text-emerald-700 dark:text-emerald-300">
                  {standardImportPreview.rows.length}
                </div>
              </div>

              <div className="rounded-xl bg-amber-500/10 p-3">
                <div className="text-xs text-amber-700 dark:text-amber-300">
                  Kesalahan
                </div>

                <div className="text-2xl font-extrabold text-amber-700 dark:text-amber-300">
                  {standardImportPreview.errors.length}
                </div>
              </div>
            </div>


            {standardImportPreview.errors.length > 0 && (
              <div className="max-h-44 overflow-y-auto rounded-xl bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-200">

                <div className="mb-2 font-bold">
                  Perbaiki kesalahan berikut:
                </div>

                {standardImportPreview.errors.map((error, index) => (
                  <div
                    key={index}
                    className="border-b border-amber-500/10 py-1 last:border-0"
                  >
                    {error}
                  </div>
                ))}
              </div>
            )}


            <div className="max-h-64 overflow-y-auto rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-800">

              {standardImportPreview.rows.slice(0, 30).map((item, index) => (
                <div
                  key={`${item.id}-${index}`}
                  className="flex flex-col gap-1 border-b border-slate-200/60 py-2 last:border-0 dark:border-slate-800"
                >
                  <div className="flex items-center justify-between gap-2">

                    <span className="font-bold text-slate-900 dark:text-white">
                      {item.nama_barang}
                    </span>

                    <span className="shrink-0 rounded-lg bg-emerald-500/10 px-2 py-1 font-bold text-emerald-700 dark:text-emerald-300">
                      {item.tipe_rumah}
                    </span>
                  </div>

                  <div className="text-slate-500">
                    Qty: {item.qty_standar}
                    {' · '}
                    Bobot: {item.bobot}%
                    {' · '}
                    {item.status_wajib}
                  </div>

                  <div className="text-[10px] text-slate-400">
                    {item.spesifikasi || 'Tidak ada spesifikasi'}
                  </div>
                </div>
              ))}

              {standardImportPreview.rows.length > 30 && (
                <div className="pt-2 text-slate-500">
                  dan {standardImportPreview.rows.length - 30} data lainnya...
                </div>
              )}

              {standardImportPreview.rows.length === 0 && (
                <div className="py-6 text-center text-slate-500">
                  Tidak ada data standar yang dapat diimpor.
                </div>
              )}
            </div>


            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setStandardImportPreview(null)}
                className="btn-ghost text-xs"
              >
                Batal
              </button>

              <button
                type="button"
                onClick={commitStandardImport}
                disabled={
                  standardImportPreview.rows.length === 0 ||
                  standardImportPreview.errors.length > 0
                }
                className="btn-primary text-xs disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Save className="h-3.5 w-3.5" />
                Masukkan {standardImportPreview.rows.length} Standar ke Draf
              </button>
            </div>

            {standardImportPreview.errors.length > 0 && (
              <p className="text-[10px] text-amber-600">
                Import dinonaktifkan sampai seluruh kesalahan diperbaiki.
              </p>
            )}
          </div>
        )}
      </Modal>


      {/* ====================================================== */}
      {/* QR MODAL */}
      {/* ====================================================== */}

      <QrModal
        unit={qrUnit}
        onClose={() => setQrUnit(null)}
        onOpenPublicForm={onOpenQrPublic}
      />

    </div>
  );
};