import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState
} from 'react';
import {
  AppDatabase,
  CollectionKey,
  DraftChange,
} from '../types/housing';
import { createInitialDatabase } from '../data/seedData';
import {
  getUserStorageScope,
  loadCachedDb,
  loadDraftQueue,
  loadShowTrial,
  saveCachedDb,
  saveDraftQueue,
  saveShowTrial,
} from '../services/storage';
import { batchSyncGas, bootstrapGas, deleteAllTrialGas } from '../services/gasApi';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';
import { buildUid } from '../services/analytics';

interface SyncResultState {
  ok: boolean;
  total: number;
  success: number;
  failed: number;
  message: string;
  details: Array<{ label: string; ok: boolean; error?: string }>;
}

interface DataDraftCtx {
  db: AppDatabase;
  pendingChanges: DraftChange[];
  pendingCount: number;
  showTrial: boolean;
  setShowTrial: (v: boolean) => void;
  cloudStatus: 'local' | 'connected' | 'syncing' | 'error';
  lastSyncedAt: string | null;
  lastSyncResult: SyncResultState | null;
  clearLastSyncResult: () => void;
  queueUpsert: <T extends { id: string; kode_wilayah?: string }>(
    collection: CollectionKey,
    record: T,
    label: string,
    detail: string
  ) => void;
  queueDelete: (
    collection: CollectionKey,
    recordId: string,
    label: string,
    detail: string,
    kode_wilayah?: string
  ) => void;
  discardAllDrafts: () => void;
  commitBatchSync: () => Promise<SyncResultState>;
  refreshFromCloud: () => Promise<void>;
  loadSampleTrialData: () => void;
  deleteAllTrialData: (confirmText: string) => Promise<{ ok: boolean; removed: number; error?: string }>;
  trialCounts: Record<string, number>;
  totalTrialCount: number;
  resetLocalSnapshot: () => void;
}

const DataDraftContext = createContext<DataDraftCtx | null>(null);

function applyChangesToDb(base: AppDatabase, changes: DraftChange[]): AppDatabase {
  const next: AppDatabase = {
    wilayah: [...base.wilayah],
    summaries: [...base.summaries],
    units: [...base.units],
    inventoryTemplates: [...base.inventoryTemplates],
    inventoryItems: [...base.inventoryItems],
    kelayakanItems: [...base.kelayakanItems],
    kelayakanWeights: [...base.kelayakanWeights],
    penghuni: [...base.penghuni],
    visits: [...base.visits],
    budgets: [...base.budgets],
    mapBlocks: [...base.mapBlocks],
    repairRequests: [...base.repairRequests],
    trialRegistry: [...base.trialRegistry],
    users: [...base.users],
    auditLogs: [...base.auditLogs],
  };

  for (const ch of changes) {
    const arr = next[ch.collection] as Array<{ id?: string; trial_batch_id?: string }>;
    const key = ch.collection === 'trialRegistry' ? 'trial_batch_id' : 'id';
    const idx = arr.findIndex((x) => String(x[key]) === String(ch.recordId));
    if (ch.op === 'upsert' && ch.data) {
      if (idx >= 0) arr[idx] = { ...arr[idx], ...ch.data };
      else arr.push(ch.data as { id?: string });
    } else if (ch.op === 'delete') {
      if (idx >= 0) arr.splice(idx, 1);
    }
  }
  return next;
}

export const DataDraftProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { session, isCloudMode, user } = useAuth();
  const { toast } = useToast();
  const storageScope = getUserStorageScope(user);

  const [baseDb, setBaseDb] = useState<AppDatabase>(
    () => loadCachedDb(storageScope) || createInitialDatabase()
  );
  const [pendingChanges, setPendingChanges] = useState<DraftChange[]>(
    () => loadDraftQueue(storageScope)
  );
// Pengendali Auto Sync dan pencegah sinkronisasi bersamaan.
  const syncInFlightRef = useRef(false);

// Mendeteksi perubahan baru ketika sinkronisasi sedang berjalan.
  const queueVersionRef = useRef(0);

// Memicu pemeriksaan ulang Auto Sync.
  const [autoSyncRevision, setAutoSyncRevision] = useState(0);
  const [showTrial, setShowTrialState] = useState<boolean>(() => loadShowTrial(storageScope));
  const [cloudStatus, setCloudStatus] = useState<'local' | 'connected' | 'syncing' | 'error'>(
    isCloudMode ? 'syncing' : 'local'
  );
  const [bootstrapReady, setBootstrapReady] = useState<boolean>(!isCloudMode);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [lastSyncResult, setLastSyncResult] = useState<SyncResultState | null>(null);

  const db = useMemo(() => applyChangesToDb(baseDb, pendingChanges), [baseDb, pendingChanges]);

  useEffect(() => {
    saveCachedDb(baseDb, storageScope);
  }, [baseDb, storageScope]);

  useEffect(() => {
    saveDraftQueue(pendingChanges, storageScope);
  }, [pendingChanges, storageScope]);

  // Guard beforeunload saat ada draf belum disinkronkan
  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (pendingChanges.length > 0) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [pendingChanges.length]);

  const setShowTrial = (v: boolean) => {
    setShowTrialState(v);
    saveShowTrial(v, storageScope);
  };

  const refreshFromCloud = useCallback(async () => {
    if (!isCloudMode || !session?.token) {
      setCloudStatus('local');
      setBootstrapReady(true);
      return;
    }

    // Tahan Auto Sync selama bootstrap berlangsung.
    setBootstrapReady(false);
    setCloudStatus('syncing');

    const res = await bootstrapGas(session.token);

    if (!res.ok || !res.data) {
      setCloudStatus('error');
      setBootstrapReady(false);
      toast(res.error || 'Gagal menarik data terbaru dari Google Sheets.', 'error');
      return;
    }

    const seed = createInitialDatabase();
    const d = res.data;

    // Standar awal tetap menjadi master referensi.
    const cloudTemplates = Array.isArray(d.inventoryTemplates) ? d.inventoryTemplates : [];
    const templateMap = new Map(seed.inventoryTemplates.map((item) => [item.id, item]));

    cloudTemplates.forEach((item) => {
      const existing = templateMap.get(item.id);
      templateMap.set(item.id, existing ? { ...existing, ...item } : item);
    });

    const merged: AppDatabase = {
      wilayah: Array.isArray(d.wilayah) ? d.wilayah : seed.wilayah,
      summaries: Array.isArray(d.summaries) ? d.summaries : [],
      units: Array.isArray(d.units) ? d.units : [],
      inventoryTemplates: [...templateMap.values()],
      inventoryItems: Array.isArray(d.inventoryItems) ? d.inventoryItems : [],
      kelayakanItems: Array.isArray(d.kelayakanItems) ? d.kelayakanItems : [],
      kelayakanWeights: Array.isArray(d.kelayakanWeights) ? d.kelayakanWeights : [],
      penghuni: Array.isArray(d.penghuni) ? d.penghuni : [],
      visits: Array.isArray(d.visits) ? d.visits : [],
      budgets: Array.isArray(d.budgets) ? d.budgets : [],
      mapBlocks: Array.isArray(d.mapBlocks) ? d.mapBlocks : [],
      repairRequests: Array.isArray(d.repairRequests) ? d.repairRequests : [],
      trialRegistry: Array.isArray(d.trialRegistry) ? d.trialRegistry : [],
      users: Array.isArray(d.users) ? d.users : [],
      auditLogs: Array.isArray(d.auditLogs) ? d.auditLogs : [],
    };

    setBaseDb(merged);
    setCloudStatus('connected');
    setLastSyncedAt(new Date().toISOString());
    setBootstrapReady(true);

    toast('Data berhasil diperbarui dari Google Sheets.', 'success');
  }, [isCloudMode, session?.token, toast]);

  useEffect(() => {
    if (isCloudMode && session?.token) {
      void refreshFromCloud();
    } else {
      setCloudStatus('local');
      setBootstrapReady(true);
    }
  }, [isCloudMode, session?.token]); // eslint-disable-line react-hooks/exhaustive-deps

  // NON-AUTOSAVE: Hanya memasukkan perubahan ke antrean Draf Lokal
  const queueUpsert = useCallback(
  <T extends { id: string; kode_wilayah?: string }>(
    collection: CollectionKey,
    record: T,
    label: string,
    detail: string
  ) => {
    queueVersionRef.current += 1;

    setPendingChanges((prev) => {
        const filtered = prev.filter((x) => !(x.collection === collection && x.recordId === record.id));
        return [
          ...filtered,
          {
            id: buildUid('DFT'),
            collection,
            op: 'upsert',
            recordId: record.id,
            kode_wilayah: record.kode_wilayah,
            label,
            detail,
            data: record as unknown as Record<string, unknown>,
            createdAt: new Date().toISOString(),
          },
        ];
      });
    },
    []
  );

  const queueDelete = useCallback(
  (collection: CollectionKey, recordId: string, label: string, detail: string, kode_wilayah?: string) => {
    queueVersionRef.current += 1;

    setPendingChanges((prev) => {
        const filtered = prev.filter((x) => !(x.collection === collection && x.recordId === recordId));
        return [
          ...filtered,
          {
            id: buildUid('DFT'),
            collection,
            op: 'delete',
            recordId,
            kode_wilayah,
            label,
            detail,
            createdAt: new Date().toISOString(),
          },
        ];
      });
    },
    []
  );

  const discardAllDrafts = useCallback(() => {
    setPendingChanges([]);
    toast('Seluruh draf lokal dibatalkan. Data kembali ke snapshot terakhir.', 'info');
  }, [toast]);

    // ============================================================
  // BATCH SYNC + AUTO SYNC
  // Setiap request maksimal 10 perubahan.
  // ============================================================

  const commitBatchSync = useCallback(async (): Promise<SyncResultState> => {

    const snapshot = [...pendingChanges];

    if (snapshot.length === 0) {
      return {
        ok: true,
        total: 0,
        success: 0,
        failed: 0,
        message: 'Tidak ada perubahan untuk disimpan.',
        details: []
      };
    }

    if (isCloudMode && !bootstrapReady) {
      return {
        ok: false,
        total: snapshot.length,
        success: 0,
        failed: snapshot.length,
        message: 'Data akun belum berhasil dimuat. Draf tetap disimpan dan belum dikirim.',
        details: snapshot.map((change) => ({
          label: change.label,
          ok: false,
          error: 'Menunggu bootstrap data akun.'
        }))
      };
    }

    if (syncInFlightRef.current) {
      return {
        ok: false,
        total: snapshot.length,
        success: 0,
        failed: 0,
        message: 'Sinkronisasi sedang berlangsung. Tunggu proses selesai.',
        details: []
      };
    }

    syncInFlightRef.current = true;

    const queueVersionAtStart = queueVersionRef.current;

    try {

      // ========================================================
      // MODE LOKAL
      // ========================================================

      if (!isCloudMode || !session?.token) {

        const snapshotIds = new Set(
          snapshot.map((change) => change.id)
        );

        setBaseDb((prev) => {
          const committed = applyChangesToDb(prev, snapshot);

          committed.auditLogs = [
            {
              id: buildUid('LOG'),
              timestamp: new Date().toISOString(),
              username: user?.username || 'local',
              role: user?.role || 'Admin',
              action: 'LOCAL_COMMIT',
              module: 'DraftSync',
              summary: `Menyimpan ${snapshot.length} perubahan ke penyimpanan lokal.`,
            },
            ...committed.auditLogs.slice(0, 150),
          ];

          return committed;
        });

        // Hanya hapus perubahan yang masuk dalam snapshot.
        // Perubahan baru tetap dipertahankan.
        setPendingChanges((current) =>
          current.filter((change) => !snapshotIds.has(change.id))
        );

        const result: SyncResultState = {
          ok: true,
          total: snapshot.length,
          success: snapshot.length,
          failed: 0,
          message: `${snapshot.length} perubahan disimpan di Mode Lokal.`,
          details: snapshot.map((change) => ({
            label: change.label,
            ok: true
          }))
        };

        setCloudStatus('local');
        setLastSyncedAt(new Date().toISOString());
        setLastSyncResult(result);

        toast(result.message, 'success');

        return result;
      }


      // ========================================================
      // MODE CLOUD
      // ========================================================

      setCloudStatus('syncing');

      const BATCH_SIZE = 10;

      let successCount = 0;
      let failedCount = 0;

      const details: SyncResultState['details'] = [];

      for (
        let offset = 0;
        offset < snapshot.length;
        offset += BATCH_SIZE
      ) {

        const batch = snapshot.slice(
          offset,
          offset + BATCH_SIZE
        );

        let res;

        try {
          // Kirim maksimal 10 perubahan dalam satu request.
          res = await batchSyncGas(session.token, batch);

        } catch (error) {

          const errorMessage =
            error instanceof Error
              ? error.message
              : String(error);

          const remaining = snapshot.slice(offset);

          remaining.forEach((change) => {
            details.push({
              label: change.label,
              ok: false,
              error: errorMessage
            });
          });

          failedCount += remaining.length;

          // Jangan lanjutkan request setelah koneksi bermasalah.
          break;
        }


        // Tidak ada hasil berarti request gagal atau timeout.
        if (!Array.isArray(res.results)) {

          const errorMessage =
            res.error ||
            'Apps Script tidak mengembalikan hasil sinkronisasi.';

          const remaining = snapshot.slice(offset);

          remaining.forEach((change) => {
            details.push({
              label: change.label,
              ok: false,
              error: errorMessage
            });
          });

          failedCount += remaining.length;

          break;
        }


        // Cocokkan hasil server berdasarkan ID perubahan.
        const resultMap = new Map(
          res.results.map((item) => [item.id, item])
        );

        const successfulChanges: DraftChange[] = [];

        batch.forEach((change) => {

          const response = resultMap.get(change.id);

          if (response?.ok) {

            successfulChanges.push(change);

            details.push({
              label: change.label,
              ok: true
            });

          } else {

            details.push({
              label: change.label,
              ok: false,
              error:
                response?.error ||
                res.error ||
                'Server belum mengonfirmasi keberhasilan perubahan.'
            });

          }

        });


        successCount += successfulChanges.length;

        failedCount +=
          batch.length - successfulChanges.length;


        // ======================================================
        // PERBARUI DATA LOKAL HANYA UNTUK YANG BERHASIL
        // ======================================================

        if (successfulChanges.length > 0) {

          setBaseDb((prev) =>
            applyChangesToDb(prev, successfulChanges)
          );

          const successfulIds = new Set(
            successfulChanges.map((change) => change.id)
          );

          // Perubahan baru selama request berjalan tidak ikut terhapus.
          setPendingChanges((current) =>
            current.filter(
              (change) => !successfulIds.has(change.id)
            )
          );

        }

      }


      // ========================================================
      // HASIL AKHIR SINKRONISASI
      // ========================================================

      const result: SyncResultState = {
        ok: failedCount === 0,
        total: snapshot.length,
        success: successCount,
        failed: failedCount,

        message:
          failedCount === 0
            ? `Sukses! ${successCount} perubahan berhasil disimpan ke Google Sheets.`
            : `${successCount} berhasil, ${failedCount} gagal. Data gagal tetap tersimpan di Draf Lokal.`,

        details
      };

      setCloudStatus(
        failedCount === 0 ? 'connected' : 'error'
      );

      if (successCount > 0) {
        setLastSyncedAt(new Date().toISOString());
      }

      setLastSyncResult(result);

      toast(
        result.message,
        result.ok ? 'success' : 'warning'
      );

      return result;

    } finally {

      syncInFlightRef.current = false;

      // Jika ada perubahan baru saat sinkronisasi berjalan,
      // periksa kembali apakah perlu menjalankan Auto Sync.
      if (queueVersionRef.current > queueVersionAtStart) {
        setAutoSyncRevision((prev) => prev + 1);
      }

    }

  }, [
    isCloudMode,
    bootstrapReady,
    pendingChanges,
    session?.token,
    toast,
    user
  ]);
    // ============================================================
  // AUTO SYNC OTOMATIS SETIAP 10 PERUBAHAN
  // ============================================================

  useEffect(() => {

    // Auto Sync tidak boleh berjalan sebelum bootstrap akun berhasil.
    if (!isCloudMode || !session?.token || !bootstrapReady) {
      return;
    }

    // Belum mencapai 10 perubahan: tetap dalam Draf Lokal.
    if (pendingChanges.length < 10) {
      return;
    }

    if (syncInFlightRef.current) {
      return;
    }

    const timer = window.setTimeout(() => {
      if (!syncInFlightRef.current) {
        void commitBatchSync();
      }
    }, 700);

    return () => {
      window.clearTimeout(timer);
    };

  }, [
    pendingChanges.length,
    autoSyncRevision,
    isCloudMode,
    bootstrapReady,
    session?.token,
    commitBatchSync
  ]);

  const loadSampleTrialData = useCallback(() => {
    toast('Data contoh dinonaktifkan. Isi data operasional melalui master unit dan template import.', 'info');
  }, [toast]);

  const trialCounts = useMemo(() => {
    const count = (arr: Array<{ is_trial?: boolean; trial_batch_id?: string }>) =>
      arr.filter((x) => x.is_trial || Boolean(x.trial_batch_id)).length;
    return {
      Master_Wilayah: count(db.wilayah),
      Summary_Wilayah: count(db.summaries),
      Master_Unit: count(db.units),
      Inventory_Detail: count(db.inventoryItems),
      Kelayakan_Detail: count(db.kelayakanItems),
      Penghuni: count(db.penghuni),
      Monitoring_Kunjungan: count(db.visits),
      Budget_Perbaikan: count(db.budgets),
      Map_Layout: count(db.mapBlocks),
    };
  }, [db]);

  const totalTrialCount = useMemo(
    () => Object.values(trialCounts).reduce((a, b) => a + b, 0),
    [trialCounts]
  );

  const deleteAllTrialData = useCallback(async (confirmText: string) => {
    if (confirmText.trim().toUpperCase() !== 'HAPUS TRIAL') {
      return { ok: false, removed: 0, error: 'Ketik persis: HAPUS TRIAL' };
    }

    let cloudRemoved = 0;
    if (isCloudMode && session?.token) {
      setCloudStatus('syncing');
      const res = await deleteAllTrialGas(session.token, confirmText);
      if (!res.ok) {
        setCloudStatus('error');
        return { ok: false, removed: 0, error: res.error || 'Gagal menghapus trial di server.' };
      }
      cloudRemoved = res.totalRemoved || 0;
      setCloudStatus('connected');
    }

    const filterProd = <T extends { is_trial?: boolean; trial_batch_id?: string }>(arr: T[]) =>
      arr.filter((x) => !x.is_trial && !x.trial_batch_id);

    const beforeLocal = totalTrialCount;
    setBaseDb((prev) => ({
      ...prev,
      wilayah: filterProd(prev.wilayah),
      summaries: filterProd(prev.summaries),
      units: filterProd(prev.units),
      inventoryItems: filterProd(prev.inventoryItems),
      kelayakanItems: filterProd(prev.kelayakanItems),
      penghuni: filterProd(prev.penghuni),
      visits: filterProd(prev.visits),
      budgets: filterProd(prev.budgets),
      mapBlocks: filterProd(prev.mapBlocks),
      repairRequests: prev.repairRequests.filter((r) => !r.id.includes('TRIAL')),
      trialRegistry: [],
      auditLogs: [
        {
          id: buildUid('LOG'),
          timestamp: new Date().toISOString(),
          username: user?.username || 'admin',
          role: user?.role || 'Admin',
          action: 'DELETE_ALL_TRIAL',
          module: 'TrialIsolation',
          summary: `Menghapus seluruh data TRIAL (${Math.max(beforeLocal, cloudRemoved)} baris). Data produksi tetap aman.`,
        },
        ...prev.auditLogs,
      ],
    }));

    setPendingChanges((prev) =>
      prev.filter((c) => {
        const d = c.data as { is_trial?: boolean; trial_batch_id?: string } | undefined;
        return !(d?.is_trial || d?.trial_batch_id || c.label.includes('[TRIAL]'));
      })
    );

    const total = Math.max(beforeLocal, cloudRemoved);
    toast(`Berhasil menghapus ${total} baris data TRIAL. Data produksi aman.`, 'success');
    return { ok: true, removed: total };
  }, [isCloudMode, session?.token, toast, totalTrialCount, user]);

  const resetLocalSnapshot = useCallback(() => {
    if (syncInFlightRef.current) {
      toast('Reset dibatalkan karena sinkronisasi sedang berlangsung.', 'warning');
      return;
    }

    if (pendingChanges.length > 0) {
      toast(`Reset dibatalkan. Masih ada ${pendingChanges.length} draf belum tersinkron. Simpan atau batalkan draf terlebih dahulu.`, 'warning');
      return;
    }

    if (isCloudMode && session?.token) {
      void refreshFromCloud();
      toast('Cache lokal sedang dimuat ulang dari Google Sheets. Data server tidak dihapus.', 'info');
      return;
    }

    setBaseDb(createInitialDatabase());
    toast('Cache Mode Lokal dikembalikan ke data awal. Data operasional lokal dikosongkan.', 'info');
  }, [pendingChanges.length, isCloudMode, session?.token, refreshFromCloud, toast]);

  return (
    <DataDraftContext.Provider
      value={{
        db,
        pendingChanges,
        pendingCount: pendingChanges.length,
        showTrial,
        setShowTrial,
        cloudStatus,
        lastSyncedAt,
        lastSyncResult,
        clearLastSyncResult: () => setLastSyncResult(null),
        queueUpsert,
        queueDelete,
        discardAllDrafts,
        commitBatchSync,
        refreshFromCloud,
        loadSampleTrialData,
        deleteAllTrialData,
        trialCounts,
        totalTrialCount,
        resetLocalSnapshot,
      }}
    >
      {children}
    </DataDraftContext.Provider>
  );
};

export const useData = () => {
  const ctx = useContext(DataDraftContext);
  if (!ctx) throw new Error('useData harus di dalam DataDraftProvider');
  return ctx;
};
