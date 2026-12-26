import React, { useState } from 'react';
import { Download, Upload, FileSpreadsheet, CheckCircle2, AlertTriangle, Info } from 'lucide-react';
import { useData } from '../context/DataDraftContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { GlassCard, StatusBadge } from '../components/GlassCard';
import { ResponsiveTable, TableColumn } from '../components/ResponsiveTable';
import { downloadTemplateExcel, exportDatabaseToExcel, parseImportedExcel, ParsedImportResult } from '../services/excelService';
import { SummaryWilayahRecord } from '../types/housing';

/** Global archive/legacy-summary page. Detail unit imports live inside Unit Wilayah Housing. */
export const ImportExportPage: React.FC = () => {
  const { db, showTrial, queueUpsert } = useData();
  const { canEdit } = useAuth();
  const { toast } = useToast();
  const [markTrial, setMarkTrial] = useState(false);
  const [parsed, setParsed] = useState<ParsedImportResult | null>(null);
  const [parsing, setParsing] = useState(false);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setParsing(true);
    try {
      const batchId = `IMP-${Date.now().toString(36).toUpperCase()}`;
      const res = await parseImportedExcel(file, markTrial, batchId);
      setParsed(res);
      if (res.summaries.length > 0) {
        toast(`Berhasil membaca ${res.summaries.length} baris rekap ringkasan lama.`, 'success');
      } else {
        toast('File ini bukan format rekap ringkasan lama. Untuk transaksi detail, gunakan Import Template di Unit Wilayah Housing.', 'warning');
      }
    } catch (err) {
      toast('Gagal membaca file Excel: ' + String(err), 'error');
    } finally {
      setParsing(false);
      e.target.value = '';
    }
  };

  const commitImportToDraft = () => {
    if (!parsed || parsed.summaries.length === 0) return;
    parsed.summaries.forEach((s) => {
      queueUpsert('summaries', s, `Import Rekap ${s.kode_wilayah}`, `Rekap legacy · ${s.kode_wilayah}`);
    });
    toast(`${parsed.summaries.length} baris rekap masuk ke Antrean Draf. Sinkronkan setelah memeriksa hasilnya.`, 'success');
    setParsed(null);
  };

  const previewCols: TableColumn<SummaryWilayahRecord>[] = [
    { key: 'kode', label: 'Kode Wilayah', mobileRole: 'title', render: (r) => <span className="font-extrabold">{r.kode_wilayah}</span> },
    { key: 'reg', label: 'Wilayah / Keterangan', mobileRole: 'subtitle', render: (r) => `${r.region} · ${r.pic}` },
    { key: 'inv', label: 'Rekap Inventaris', mobileRole: 'metric', render: (r) => `${r.inv_nov_tercapai}%` },
    { key: 'kel', label: 'Rekap Kelayakan', mobileRole: 'metric', render: (r) => `${r.kel_nov_baik}%` },
  ];

  return (
    <div className="flex flex-col gap-4">
      <GlassCard className="flex flex-col gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-500"><Download className="h-5 w-5" /></div>
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">Export Global · Arsip Multi-Sheet</h2>
            <p className="text-xs text-slate-500">Unduh salinan data yang tersedia sesuai cakupan akses akun Anda.</p>
          </div>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <button type="button" onClick={() => exportDatabaseToExcel(db, false)} className="btn-primary flex-1 text-xs"><FileSpreadsheet className="h-4 w-4" /> Export Data Produksi</button>
          <button type="button" onClick={() => exportDatabaseToExcel(db, showTrial)} className="btn-ghost flex-1 text-xs">Export Sesuai Filter TRIAL</button>
        </div>
        <button type="button" onClick={downloadTemplateExcel} className="btn-ghost self-start text-xs"><Download className="h-4 w-4" /> Unduh Template Referensi Empat Modul</button>
      </GlassCard>

      <GlassCard className="flex flex-col gap-3">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-500/15 text-sky-600"><Info className="h-5 w-5" /></div>
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">Import / Export Detail per Modul</h2>
            <p className="mt-1 text-xs leading-5 text-slate-500">Untuk Unit Rumah, Inventaris, Kelayakan, dan Penghuni, buka menu <b>Unit Wilayah Housing</b>, pilih salah satu kartu modul, lalu gunakan tombol <b>Export Template</b> atau <b>Import Template</b>. Format akan mengikuti wilayah, tipe, dan unit yang dipilih.</p>
            <p className="mt-2 text-xs leading-5 text-slate-500">Satu file dapat memuat satu atau beberapa wilayah yang diizinkan untuk akun. Data inventaris, kelayakan, dan penghuni harus mengacu pada unit rumah yang sudah terdaftar.</p>
          </div>
        </div>
      </GlassCard>

      <GlassCard className="flex flex-col gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-500/15 text-orange-500"><Upload className="h-5 w-5" /></div>
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">Import Rekap Ringkasan Lama (Opsional)</h2>
            <p className="text-xs text-slate-500">Hanya untuk migrasi file rekap historis lama, bukan untuk transaksi unit rumah atau inventaris detail.</p>
          </div>
        </div>
        <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold">
          <input type="checkbox" checked={markTrial} onChange={(e) => setMarkTrial(e.target.checked)} className="h-4 w-4 accent-orange-500" />
          Tandai hasil impor sebagai data TRIAL
        </label>
        {canEdit ? (
          <label className="flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed border-orange-500/40 bg-orange-500/5 p-5 text-center transition hover:bg-orange-500/10">
            <FileSpreadsheet className="h-7 w-7 text-orange-500" />
            <span className="text-xs font-bold text-orange-700 dark:text-orange-300">{parsing ? 'Membaca file Excel...' : 'Pilih File Rekap Lama (.xlsx / .xls)'}</span>
            <input type="file" accept=".xlsx,.xls" className="hidden" onChange={handleFile} disabled={parsing} />
          </label>
        ) : <div className="text-xs text-slate-500">Akun ini tidak memiliki izin impor.</div>}
      </GlassCard>

      {parsed && (
        <GlassCard className="flex flex-col gap-3">
          <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
            <div>
              <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white"><CheckCircle2 className="h-4 w-4 text-emerald-500" /> Pratinjau Rekap Lama ({parsed.summaries.length} baris)</h3>
              <p className="text-xs text-slate-500">Format: {parsed.formatDetected} · {parsed.anonymizedCount} kode dinormalisasi.</p>
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={() => setParsed(null)} className="btn-ghost text-xs">Batal</button>
              <button type="button" onClick={commitImportToDraft} className="btn-primary text-xs">Masukkan ke Draf</button>
            </div>
          </div>
          {parsed.kelayakanWarnings.length > 0 && <div className="flex flex-col gap-1 rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 text-xs"><div className="flex items-center gap-1.5 font-bold"><AlertTriangle className="h-4 w-4 text-amber-500" /> Peringatan validasi</div>{parsed.kelayakanWarnings.map((w, i) => <div key={i}>• {w}</div>)}</div>}
          <ResponsiveTable data={parsed.summaries} columns={previewCols} keyExtractor={(r) => r.id} isTrialRow={(r) => r.is_trial} />
          <StatusBadge variant="emerald" className="self-start">Data masuk ke draf terlebih dahulu; belum langsung menimpa Google Sheets.</StatusBadge>
        </GlassCard>
      )}
    </div>
  );
};
