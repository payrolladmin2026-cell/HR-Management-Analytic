import React, { useMemo, useState } from 'react';
import { PackageCheck, Plus, Edit3, Layers } from 'lucide-react';
import { useData } from '../context/DataDraftContext';
import { useAuth } from '../context/AuthContext';
import { GlassCard, StatusBadge, MiniProgressBar } from '../components/GlassCard';
import { ResponsiveTable, TableColumn } from '../components/ResponsiveTable';
import { Modal } from '../components/Modal';
import { buildUid, calcInventoryItemAchievement, fmtPct, summarizeInventoryUnit } from '../services/analytics';
import { HouseType, InventoryDetailItem, InventoryTemplateItem } from '../types/housing';

export const InventarisPage: React.FC = () => {
  const { db, showTrial, queueUpsert } = useData();
  const { canEdit } = useAuth();
  const [tab, setTab] = useState<'detail' | 'template'>('detail');
  const [unitFilter, setUnitFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [tplType, setTplType] = useState<HouseType>('GH');

  const [editItem, setEditItem] = useState<InventoryDetailItem | null>(null);
  const [qtyForm, setQtyForm] = useState({ qty_baik: '0', qty_service: '0', qty_rusak: '0', qty_hilang: '0', qty_belum_ada: '0', status_item: 'Clear' as InventoryDetailItem['status_item'], keterangan: '' });

  const unitsAvailable = useMemo(
    () => Array.from(new Set(db.inventoryItems.map((i) => i.nomor_rumah))).sort(),
    [db.inventoryItems]
  );

  const filteredItems = useMemo(() => {
    return db.inventoryItems.filter((it) => {
      if (!showTrial && it.is_trial) return false;
      if (unitFilter !== 'ALL' && it.nomor_rumah !== unitFilter) return false;
      if (statusFilter !== 'ALL' && it.status_item !== statusFilter) return false;
      return true;
    });
  }, [db.inventoryItems, showTrial, unitFilter, statusFilter]);

  const unitSummary = useMemo(() => summarizeInventoryUnit(filteredItems), [filteredItems]);

  const filteredTemplates = useMemo(
    () => db.inventoryTemplates.filter((t) => t.tipe_rumah === tplType).sort((a, b) => a.no_urut - b.no_urut),
    [db.inventoryTemplates, tplType]
  );

  const openEdit = (it: InventoryDetailItem) => {
    setEditItem(it);
    setQtyForm({
      qty_baik: String(it.qty_baik ?? 0),
      qty_service: String(it.qty_service ?? 0),
      qty_rusak: String(it.qty_rusak ?? 0),
      qty_hilang: String(it.qty_hilang ?? 0),
      qty_belum_ada: String(it.qty_belum_ada ?? 0),
      status_item: it.status_item,
      keterangan: it.keterangan,
    });
  };

  const saveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editItem) return;
    const updated: InventoryDetailItem = {
      ...editItem,
      ...qtyForm,
      qty_baik: Number(qtyForm.qty_baik) || 0,
      qty_service: Number(qtyForm.qty_service) || 0,
      qty_rusak: Number(qtyForm.qty_rusak) || 0,
      qty_hilang: Number(qtyForm.qty_hilang) || 0,
      qty_belum_ada: Number(qtyForm.qty_belum_ada) || 0,
    };
    queueUpsert('inventoryItems', updated, `Inventaris ${updated.nomor_rumah} · ${updated.nama_barang}`, `Baik ${updated.qty_baik} / Std ${updated.qty_standar}`);
    setEditItem(null);
  };

  const handleApplyTemplate = () => {
    const code = window.prompt('Masukkan kode wilayah unit (contoh K05):')?.trim().toUpperCase();
    if (!code) return;
    if (!db.wilayah.some((w) => w.kode_wilayah === code && w.status_aktif === 'Aktif')) {
      window.alert('Wilayah tidak ditemukan atau tidak aktif. Tambahkan/aktifkan dahulu di Master Wilayah.');
      return;
    }
    const unitNum = window.prompt(`Masukkan nomor rumah yang sudah terdaftar di ${code}:`)?.trim().toUpperCase();
    if (!unitNum) return;
    const unit = db.units.find((u) => u.kode_wilayah === code && u.nomor_rumah.toUpperCase() === unitNum);
    if (!unit) {
      window.alert('Unit rumah belum terdaftar. Daftarkan unit terlebih dahulu pada menu Data Perumahan.');
      return;
    }
    const tpls = db.inventoryTemplates.filter((t) => t.tipe_rumah === unit.tipe_rumah);
    if (!tpls.length) {
      window.alert(`Template inventaris untuk tipe ${unit.tipe_rumah} belum tersedia.`);
      return;
    }
    tpls.forEach((tpl) => {
      const rec: InventoryDetailItem = {
        id: buildUid(`INV-${code}-${unitNum}`),
        kode_wilayah: code,
        unit_id: unit.id,
        nomor_rumah: unitNum,
        tipe_rumah: unit.tipe_rumah,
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
        keterangan: 'Dibuat dari template standar',
        periode: new Date().toISOString().slice(0, 7),
        is_trial: false,
        trial_batch_id: '',
      };
      queueUpsert('inventoryItems', rec, `Init ${code} ${unitNum} · ${rec.nama_barang}`, `Standar ${rec.qty_standar}`);
    });
    setUnitFilter(unitNum);
    setTab('detail');
  };

  const cols: TableColumn<InventoryDetailItem>[] = [
    {
      key: 'nama', label: 'Nama Barang', mobileRole: 'title',
      render: (r) => <span className="font-bold">{r.nama_barang}</span>,
    },
    {
      key: 'sub', label: 'Unit / Spesifikasi', mobileRole: 'subtitle',
      render: (r) => <span>{r.kode_wilayah} {r.nomor_rumah} · {r.spesifikasi} · {r.masa_pakai}</span>,
    },
    {
      key: 'status', label: 'Status', mobileRole: 'badge',
      render: (r) => (
        <StatusBadge
          variant={
            r.status_item === 'Clear' ? 'emerald'
            : r.status_item === 'Rusak' || r.status_item === 'Tidak Ada' ? 'rose'
            : r.status_item === 'Must Have' ? 'orange'
            : 'amber'
          }
        >
          {r.status_item}
        </StatusBadge>
      ),
    },
    {
      key: 'std', label: 'Std / Aktual', mobileRole: 'metric',
      render: (r) => {
        const calc = calcInventoryItemAchievement(r);
        return (
          <span>
            <b>{calc.actual}</b> / {r.qty_standar}
            {calc.selisih < 0 && <span className="text-rose-500 ml-1">({calc.selisih})</span>}
          </span>
        );
      },
    },
    {
      key: 'bobot', label: 'Capaian / Bobot', mobileRole: 'metric',
      render: (r) => {
        const calc = calcInventoryItemAchievement(r);
        return <span><b>{calc.pctTercapai.toFixed(2)}%</b> / {r.bobot}%</span>;
      },
    },
    {
      key: 'kondisi', label: 'Kondisi Qty', mobileRole: 'detail',
      render: (r) => `Baik ${r.qty_baik} · Svc ${r.qty_service} · Rusak ${r.qty_rusak} · Hilang ${r.qty_hilang} · Blm ${r.qty_belum_ada}`,
    },
    {
      key: 'ket', label: 'Keterangan', mobileRole: 'detail',
      render: (r) => r.keterangan || '-',
    },
  ];

  const tplCols: TableColumn<InventoryTemplateItem>[] = [
    { key: 'no', label: 'No', mobileRole: 'hidden', render: (t) => t.no_urut },
    { key: 'nama', label: 'Item Standar', mobileRole: 'title', render: (t) => <span className="font-bold">{t.nama_barang}</span> },
    { key: 'spec', label: 'Spesifikasi', mobileRole: 'subtitle', render: (t) => `${t.spesifikasi} · Masa pakai: ${t.masa_pakai}` },
    { key: 'wajib', label: 'Prioritas', mobileRole: 'badge', render: (t) => <StatusBadge variant={t.status_wajib === 'Must Have' ? 'orange' : t.status_wajib === 'Need To Have' ? 'amber' : 'sky'}>{t.status_wajib}</StatusBadge> },
    { key: 'qty', label: 'Qty Standar', mobileRole: 'metric', render: (t) => t.qty_standar },
    { key: 'bobot', label: 'Bobot %', mobileRole: 'metric', render: (t) => `${t.bobot.toFixed(2)}%` },
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-2xl p-1 glass-panel gap-1">
          <button type="button" onClick={() => setTab('detail')} className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition ${tab === 'detail' ? 'bg-emerald-600 text-white' : 'text-slate-600 dark:text-slate-300'}`}>
            <PackageCheck className="w-3.5 h-3.5" /> Checklist Unit
          </button>
          <button type="button" onClick={() => setTab('template')} className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition ${tab === 'template' ? 'bg-emerald-600 text-white' : 'text-slate-600 dark:text-slate-300'}`}>
            <Layers className="w-3.5 h-3.5" /> Standar Template
          </button>
        </div>
      </div>

      {tab === 'detail' ? (
        <>
          <GlassCard className="!p-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
              <div>
                <div className="text-xs font-semibold text-slate-500">Rekap Kelengkapan ({unitFilter === 'ALL' ? 'Semua Unit' : `Unit ${unitFilter}`})</div>
                <div className="text-2xl font-extrabold text-slate-900 dark:text-white flex items-baseline gap-2">
                  {fmtPct(unitSummary.pctTercapai, 2)}
                  <span className="text-xs font-semibold text-rose-500">Kurang {fmtPct(unitSummary.pctSelisih, 2)}</span>
                </div>
              </div>
              <div className="grid grid-cols-2 sm:flex gap-2">
                <select className="input-glass !py-2 text-xs" value={unitFilter} onChange={(e) => setUnitFilter(e.target.value)}>
                  <option value="ALL">Semua Unit</option>
                  {unitsAvailable.map((u) => <option key={u} value={u}>Unit {u}</option>)}
                </select>
                <select className="input-glass !py-2 text-xs" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                  <option value="ALL">Semua Status</option>
                  <option value="Clear">Clear</option>
                  <option value="Must Have">Must Have</option>
                  <option value="Need To Have">Need To Have</option>
                  <option value="Nice To Have">Nice To Have</option>
                  <option value="Rusak">Rusak</option>
                  <option value="Tidak Ada">Tidak Ada</option>
                </select>
              </div>
            </div>
            <MiniProgressBar value={unitSummary.pctTercapai} />
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 mt-3 text-center text-xs">
              <div className="rounded-xl p-2 bg-emerald-500/10"><div className="font-bold text-emerald-600 dark:text-emerald-400">{fmtPct(unitSummary.pctBaik)}</div><div className="text-[10px] text-slate-500">Baik</div></div>
              <div className="rounded-xl p-2 bg-amber-500/10"><div className="font-bold text-amber-600 dark:text-amber-400">{fmtPct(unitSummary.pctService)}</div><div className="text-[10px] text-slate-500">Service</div></div>
              <div className="rounded-xl p-2 bg-rose-500/10"><div className="font-bold text-rose-600 dark:text-rose-400">{fmtPct(unitSummary.pctRusak)}</div><div className="text-[10px] text-slate-500">Rusak</div></div>
              <div className="rounded-xl p-2 bg-slate-500/10"><div className="font-bold">{unitSummary.qtyHilang}</div><div className="text-[10px] text-slate-500">Qty Hilang</div></div>
              <div className="rounded-xl p-2 bg-orange-500/10"><div className="font-bold text-orange-600 dark:text-orange-400">{unitSummary.qtyBelumAda}</div><div className="text-[10px] text-slate-500">Belum Ada</div></div>
            </div>
          </GlassCard>

          <ResponsiveTable
            data={filteredItems}
            columns={cols}
            keyExtractor={(r) => r.id}
            isTrialRow={(r) => r.is_trial}
            actions={canEdit ? (r) => (
              <button type="button" onClick={() => openEdit(r)} className="btn-ghost !px-2.5 !py-1.5 text-xs">
                <Edit3 className="w-3.5 h-3.5" /> Update
              </button>
            ) : undefined}
          />
        </>
      ) : (
        <>
          <GlassCard className="!p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">Master Template Standar Inventaris</h2>
              <p className="text-xs text-slate-500">Total Bobot Tipe {tplType}: <b>{filteredTemplates.reduce((a, b) => a + b.bobot, 0).toFixed(1)}%</b> ({filteredTemplates.length} item)</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <select className="input-glass !w-auto !py-2 text-xs" value={tplType} onChange={(e) => setTplType(e.target.value as HouseType)}>
                <option value="GH">Tipe GH (40 item)</option>
                <option value="CM">Tipe CM (27 item)</option>
                <option value="C">Tipe C (13 item)</option>
                <option value="D">Tipe D (13 item)</option>
                <option value="D+">Tipe D+ (12 item)</option>
              </select>
              {canEdit && (
                <button type="button" onClick={handleApplyTemplate} className="btn-primary text-xs">
                  <Plus className="w-4 h-4" /> Terapkan ke Unit
                </button>
              )}
            </div>
          </GlassCard>
          <ResponsiveTable data={filteredTemplates} columns={tplCols} keyExtractor={(t) => t.id} />
        </>
      )}

      <Modal open={Boolean(editItem)} onClose={() => setEditItem(null)} title={editItem ? `Update: ${editItem.nama_barang}` : ''} subtitle={editItem ? `Unit ${editItem.nomor_rumah} · Standar: ${editItem.qty_standar} · Bobot: ${editItem.bobot}%` : ''}>
        {editItem && (
          <form onSubmit={saveEdit} className="flex flex-col gap-3">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              <div><label className="text-xs font-semibold block mb-1">Qty Baik</label><input type="number" min={0} className="input-glass" value={qtyForm.qty_baik} onChange={(e) => setQtyForm({ ...qtyForm, qty_baik: e.target.value })} /></div>
              <div><label className="text-xs font-semibold block mb-1">Qty Service</label><input type="number" min={0} className="input-glass" value={qtyForm.qty_service} onChange={(e) => setQtyForm({ ...qtyForm, qty_service: e.target.value })} /></div>
              <div><label className="text-xs font-semibold block mb-1">Qty Rusak</label><input type="number" min={0} className="input-glass" value={qtyForm.qty_rusak} onChange={(e) => setQtyForm({ ...qtyForm, qty_rusak: e.target.value })} /></div>
              <div><label className="text-xs font-semibold block mb-1">Qty Hilang</label><input type="number" min={0} className="input-glass" value={qtyForm.qty_hilang} onChange={(e) => setQtyForm({ ...qtyForm, qty_hilang: e.target.value })} /></div>
              <div><label className="text-xs font-semibold block mb-1">Belum Ada</label><input type="number" min={0} className="input-glass" value={qtyForm.qty_belum_ada} onChange={(e) => setQtyForm({ ...qtyForm, qty_belum_ada: e.target.value })} /></div>
              <div>
                <label className="text-xs font-semibold block mb-1">Status</label>
                <select className="input-glass" value={qtyForm.status_item} onChange={(e) => setQtyForm({ ...qtyForm, status_item: e.target.value as InventoryDetailItem['status_item'] })}>
                  <option value="Clear">Clear</option>
                  <option value="Must Have">Must Have</option>
                  <option value="Need To Have">Need To Have</option>
                  <option value="Nice To Have">Nice To Have</option>
                  <option value="Rusak">Rusak</option>
                  <option value="Tidak Ada">Tidak Ada</option>
                </select>
              </div>
            </div>
            <div><label className="text-xs font-semibold block mb-1">Keterangan</label><textarea rows={2} className="input-glass" value={qtyForm.keterangan} onChange={(e) => setQtyForm({ ...qtyForm, keterangan: e.target.value })} /></div>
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
