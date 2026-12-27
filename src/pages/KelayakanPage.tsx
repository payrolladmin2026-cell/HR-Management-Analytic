import React, { useMemo, useState } from 'react';
import { ShieldCheck, AlertTriangle, CheckCircle2, Edit3 } from 'lucide-react';
import { useData } from '../context/DataDraftContext';
import { useAuth } from '../context/AuthContext';
import { GlassCard, StatusBadge, MiniProgressBar } from '../components/GlassCard';
import { ResponsiveTable, TableColumn } from '../components/ResponsiveTable';
import { Modal } from '../components/Modal';
import { buildUid, fmtPct, summarizeKelayakanUnit, validateKelayakanRow } from '../services/analytics';
import { KELAYAKAN_COMPONENTS } from '../data/templates';
import { KelayakanDetailItem } from '../types/housing';

export const KelayakanPage: React.FC = () => {
  const { db, showTrial, queueUpsert } = useData();
  const { canEdit } = useAuth();
  const [unitFilter, setUnitFilter] = useState<string>('ALL');
  const [selectedUnitId, setSelectedUnitId] = useState<string>('');
  const [issueOnly, setIssueOnly] = useState(false);

  const [editItem, setEditItem] = useState<KelayakanDetailItem | null>(null);
  const [form, setForm] = useState({ rusak_berat: '0', rusak_sedang: '0', rusak_ringan: '0', baik: '0', keterangan: '' });

  const unitsAvailable = useMemo(
    () => db.units.filter((u) => !u.is_trial).slice().sort((a, b) => `${a.kode_wilayah}-${a.nomor_rumah}`.localeCompare(`${b.kode_wilayah}-${b.nomor_rumah}`)),
    [db.units]
  );

  const filtered = useMemo(() => {
    return db.kelayakanItems.filter((k) => {
      if (!showTrial && k.is_trial) return false;
      if (unitFilter !== 'ALL' && k.unit_id !== unitFilter) return false;
      if (issueOnly && k.rusak_berat === 0 && k.rusak_ringan === 0 && !k.keterangan) return false;
      return true;
    });
  }, [db.kelayakanItems, showTrial, unitFilter, issueOnly]);

  const summary = useMemo(() => summarizeKelayakanUnit(filtered), [filtered]);

  const createUnitChecklist = () => {
    const unit = db.units.find((u) => u.id === selectedUnitId);
    if (!unit) return;
    const existing = db.kelayakanItems.filter((item) => item.unit_id === unit.id);
    const existingNames = new Set(existing.map((item) => item.komponen));
    const missing = KELAYAKAN_COMPONENTS.filter((component) => component.jumlahByType[unit.tipe_rumah] > 0 && !existingNames.has(component.komponen));
    if (missing.length === 0) {
      window.alert('Checklist kelayakan untuk unit ini sudah tersedia.');
      return;
    }
    missing.forEach((component) => {
      const record: KelayakanDetailItem = {
        id: buildUid(`KEL-${unit.kode_wilayah}`), kode_wilayah: unit.kode_wilayah, unit_id: unit.id,
        nomor_rumah: unit.nomor_rumah, tipe_rumah: unit.tipe_rumah, komponen: component.komponen,
        jumlah: component.jumlahByType[unit.tipe_rumah], satuan: component.satuan,
        rusak_berat: 0, rusak_sedang: 0, rusak_ringan: 0, baik: 0, keterangan: '', tanggal_cek: '',
        is_trial: false, trial_batch_id: '',
      };
      queueUpsert('kelayakanItems', record, `Checklist ${unit.kode_wilayah} · ${unit.nomor_rumah}`, component.komponen);
    });
    setUnitFilter(unit.id);
    window.alert(`${missing.length} komponen checklist dibuat. Silakan lakukan inspeksi untuk mengisi kondisi aktual.`);
  };

  const openEdit = (k: KelayakanDetailItem) => {
    setEditItem(k);
    setForm({ rusak_berat: String(k.rusak_berat ?? 0), rusak_sedang: String(k.rusak_sedang ?? 0), rusak_ringan: String(k.rusak_ringan ?? 0), baik: String(k.baik ?? 0), keterangan: k.keterangan });
  };

  const saveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editItem) return;
    const rb = Number(form.rusak_berat) || 0;
    const rr = Number(form.rusak_ringan) || 0;
    const b = Number(form.baik) || 0;
    const rs = Number(form.rusak_sedang) || 0;
    const next: KelayakanDetailItem = {
      ...editItem,
      rusak_berat: rb,
      rusak_sedang: rs,
      rusak_ringan: rr,
      baik: b,
      keterangan: form.keterangan.trim(),
      tanggal_cek: new Date().toISOString().slice(0, 10),
    };
    queueUpsert('kelayakanItems', next, `Kelayakan ${next.nomor_rumah} · ${next.komponen}`, `B:${b} RR:${rr} RS:${rs} RB:${rb}`);
    setEditItem(null);
  };

  const cols: TableColumn<KelayakanDetailItem>[] = [
    {
      key: 'komp', label: 'Komponen Bangunan', mobileRole: 'title',
      render: (r) => <span className="font-bold">{r.komponen}</span>,
    },
    {
      key: 'unit', label: 'Unit', mobileRole: 'subtitle',
      render: (r) => <span>{r.kode_wilayah} · Unit {r.nomor_rumah} (Tipe {r.tipe_rumah}) · Std {r.jumlah} {r.satuan}</span>,
    },
    {
      key: 'cek', label: 'Validasi', mobileRole: 'badge',
      render: (r) => {
        const v = validateKelayakanRow(r);
        if (!v.isValid) return <StatusBadge variant="rose"><AlertTriangle className="w-3 h-3" /> CEK ({v.sum}/{r.jumlah})</StatusBadge>;
        if (r.rusak_berat > 0) return <StatusBadge variant="rose">Rusak Berat</StatusBadge>;
        if ((r.rusak_sedang || 0) > 0) return <StatusBadge variant="amber">Rusak Sedang</StatusBadge>;
        if (r.rusak_ringan > 0) return <StatusBadge variant="amber">Rusak Ringan</StatusBadge>;
        return <StatusBadge variant="emerald"><CheckCircle2 className="w-3 h-3" /> Baik</StatusBadge>;
      },
    },
    { key: 'b', label: 'Baik', mobileRole: 'metric', render: (r) => <span className="font-bold text-emerald-600 dark:text-emerald-400">{r.baik}</span> },
    { key: 'rr', label: 'R. Ringan', mobileRole: 'metric', render: (r) => <span className="font-bold text-amber-600 dark:text-amber-400">{r.rusak_ringan}</span> },
    { key: 'rs', label: 'R. Sedang', mobileRole: 'metric', render: (r) => <span className="font-bold text-orange-600 dark:text-orange-400">{r.rusak_sedang || 0}</span> },
    { key: 'rb', label: 'R. Berat', mobileRole: 'metric', render: (r) => <span className="font-bold text-rose-600 dark:text-rose-400">{r.rusak_berat}</span> },
    { key: 'ket', label: 'Catatan Temuan', mobileRole: 'detail', render: (r) => r.keterangan || '-' },
  ];

  const editCheck = editItem
    ? (Number(form.rusak_berat) || 0) + (Number(form.rusak_ringan) || 0) + (Number(form.rusak_sedang) || 0) + (Number(form.baik) || 0) === editItem.jumlah
    : true;

  return (
    <div className="flex flex-col gap-4">
      <GlassCard className="!p-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <div className="text-xs font-semibold text-slate-500">Indeks Kelayakan ({unitFilter === 'ALL' ? 'Semua Unit' : `Unit ${db.units.find((u) => u.id === unitFilter)?.nomor_rumah || ''}`})</div>
              <div className="text-2xl font-extrabold text-slate-900 dark:text-white flex items-baseline gap-2">
                {fmtPct(summary.pctBaik)}
                <span className="text-xs font-semibold text-amber-500">RR {fmtPct(summary.pctRr)}</span>
                <span className="text-xs font-semibold text-rose-500">RB {fmtPct(summary.pctRb)}</span>
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select className="input-glass !w-auto !py-2 text-xs" value={unitFilter} onChange={(e) => setUnitFilter(e.target.value)}>
              <option value="ALL">Semua Unit</option>
              {unitsAvailable.map((u) => <option key={u.id} value={u.id}>{u.kode_wilayah} · {u.tipe_rumah} · {u.nomor_rumah}</option>)}
            </select>
            {canEdit && (
              <div className="flex flex-wrap gap-2">
                <select className="input-glass !w-auto !py-2 text-xs" value={selectedUnitId} onChange={(e) => setSelectedUnitId(e.target.value)}>
                  <option value="">Pilih unit untuk checklist</option>
                  {unitsAvailable.map((u) => <option key={u.id} value={u.id}>{u.kode_wilayah} · {u.tipe_rumah} · {u.nomor_rumah}</option>)}
                </select>
                <button type="button" disabled={!selectedUnitId} onClick={createUnitChecklist} className="btn-primary text-xs">Buat Checklist Unit</button>
              </div>
            )}
            <button
              type="button"
              onClick={() => setIssueOnly((x) => !x)}
              className={`text-xs font-bold px-3 py-2 rounded-xl border transition ${
                issueOnly ? 'bg-orange-500 text-white border-orange-400' : 'btn-ghost'
              }`}
            >
              {issueOnly ? 'Hanya Temuan Rusak' : 'Filter Temuan'}
            </button>
          </div>
        </div>
        <MiniProgressBar value={summary.pctBaik} />
        {summary.invalidRows > 0 && (
          <div className="mt-3 rounded-xl p-2.5 bg-rose-500/10 border border-rose-500/35 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>Ditemukan <b>{summary.invalidRows}</b> baris dengan total kondisi tidak sama dengan jumlah standar (Cek ≠ Standar).</span>
          </div>
        )}
      </GlassCard>

      <ResponsiveTable
        data={filtered}
        columns={cols}
        keyExtractor={(r) => r.id}
        isTrialRow={(r) => r.is_trial}
        actions={canEdit ? (r) => (
          <button type="button" onClick={() => openEdit(r)} className="btn-ghost !px-2.5 !py-1.5 text-xs">
            <Edit3 className="w-3.5 h-3.5" /> Inspeksi
          </button>
        ) : undefined}
      />

      <Modal open={Boolean(editItem)} onClose={() => setEditItem(null)} title={editItem ? `Inspeksi: ${editItem.komponen}` : ''} subtitle={editItem ? `Unit ${editItem.nomor_rumah} · Standar Wajib: ${editItem.jumlah} ${editItem.satuan}` : ''}>
        {editItem && (
          <form onSubmit={saveEdit} className="flex flex-col gap-3">
            <div className="grid grid-cols-2 gap-2.5">
              <div><label className="text-xs font-semibold block mb-1">Baik</label><input type="number" min={0} className="input-glass" value={form.baik} onChange={(e) => setForm({ ...form, baik: e.target.value })} /></div>
              <div><label className="text-xs font-semibold block mb-1">R. Ringan</label><input type="number" min={0} className="input-glass" value={form.rusak_ringan} onChange={(e) => setForm({ ...form, rusak_ringan: e.target.value })} /></div>
              <div><label className="text-xs font-semibold block mb-1">R. Berat</label><input type="number" min={0} className="input-glass" value={form.rusak_berat} onChange={(e) => setForm({ ...form, rusak_berat: e.target.value })} /></div>
            </div>
            {!editCheck && (
              <div className="text-xs rounded-xl p-2.5 bg-amber-500/15 border border-amber-500/40 text-amber-800 dark:text-amber-200">
                Peringatan: Total ({Number(form.baik) + Number(form.rusak_ringan) + Number(form.rusak_berat)}) ≠ Standar ({editItem.jumlah}). Aplikasi tetap menandai CEK agar tidak tembus &gt;100%.
              </div>
            )}
            <div><label className="text-xs font-semibold block mb-1">Keterangan Kondisi</label><textarea rows={2} className="input-glass" value={form.keterangan} onChange={(e) => setForm({ ...form, keterangan: e.target.value })} /></div>
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setEditItem(null)} className="btn-ghost text-xs">Batal</button>
              <button type="submit" className="btn-primary text-xs">Simpan ke Draf</button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
};
