import React, { useState } from 'react';
import { CheckCircle2, CloudUpload, Trash2, XCircle, Loader2 } from 'lucide-react';
import { Modal } from './Modal';
import { StatusBadge } from './GlassCard';
import { useData } from '../context/DataDraftContext';

export const DraftSyncModal: React.FC<{
  open: boolean;
  onClose: () => void;
}> = ({ open, onClose }) => {
  const { pendingChanges, discardAllDrafts, commitBatchSync, lastSyncResult, clearLastSyncResult } = useData();
  const [syncing, setSyncing] = useState(false);

  const handleSync = async () => {
    setSyncing(true);
    clearLastSyncResult();
    await commitBatchSync();
    setSyncing(false);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Antrean Draf & Sinkronisasi Batch"
      subtitle="Perubahan disimpan lokal sampai Anda menekan SIMPAN & SINKRONKAN."
      maxWidthClass="max-w-2xl"
      footer={
        <>
          {pendingChanges.length > 0 && (
            <button
              type="button"
              onClick={() => {
                if (window.confirm('Batalkan seluruh draf yang belum disimpan?')) {
                  discardAllDrafts();
                  onClose();
                }
              }}
              className="btn-ghost text-xs text-rose-600 dark:text-rose-400"
              disabled={syncing}
            >
              <Trash2 className="w-4 h-4" /> Batalkan Draf
            </button>
          )}
          <button type="button" onClick={onClose} className="btn-ghost text-xs" disabled={syncing}>
            Tutup
          </button>
          {pendingChanges.length > 0 && (
            <button type="button" onClick={handleSync} className="btn-primary text-xs" disabled={syncing}>
              {syncing ? <Loader2 className="w-4 h-4 animate-spin" /> : <CloudUpload className="w-4 h-4" />}
              {syncing ? 'Menyinkronkan...' : `SIMPAN & SINKRONKAN (${pendingChanges.length})`}
            </button>
          )}
        </>
      }
    >
      {lastSyncResult && (
        <div
          className={`mb-4 rounded-2xl p-3.5 border text-sm ${
            lastSyncResult.ok
              ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-800 dark:text-emerald-200'
              : 'bg-rose-500/10 border-rose-500/35 text-rose-800 dark:text-rose-200'
          }`}
        >
          <div className="font-bold flex items-center gap-2">
            {lastSyncResult.ok ? <CheckCircle2 className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
            {lastSyncResult.message}
          </div>
          {lastSyncResult.failed > 0 && (
            <ul className="mt-2 space-y-1 text-xs">
              {lastSyncResult.details.filter((d) => !d.ok).map((d, idx) => (
                <li key={idx}>• {d.label}: {d.error}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {pendingChanges.length === 0 ? (
        <div className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
          Tidak ada perubahan tertunda. Semua data sudah tersinkron.
        </div>
      ) : (
        <div className="flex flex-col gap-2.5">
          {pendingChanges.map((ch) => (
            <div
              key={ch.id}
              className="rounded-xl p-3 bg-slate-100/80 dark:bg-slate-900/70 border border-slate-200/70 dark:border-slate-800 flex items-start justify-between gap-2"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <StatusBadge variant={ch.op === 'delete' ? 'rose' : 'emerald'}>
                    {ch.op === 'delete' ? 'HAPUS' : 'SIMPAN'}
                  </StatusBadge>
                  <span className="text-[11px] font-mono text-slate-500">{ch.collection}</span>
                  {ch.kode_wilayah && <StatusBadge variant="sky">{ch.kode_wilayah}</StatusBadge>}
                </div>
                <div className="text-sm font-semibold text-slate-900 dark:text-white mt-1 break-words">{ch.label}</div>
                <div className="text-xs text-slate-500 dark:text-slate-400 break-words">{ch.detail}</div>
              </div>
            </div>
          ))}
        </div>
      )}
    </Modal>
  );
};
