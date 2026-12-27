import React, { useEffect, useMemo, useState } from 'react';
import {
  Search,
  Plus,
  QrCode,
  ArrowLeft,
  Edit3,
  Trash2,
  Building2,
} from 'lucide-react';
import { useData } from '../context/DataDraftContext';
import { useAuth } from '../context/AuthContext';
import { ResponsiveTable, TableColumn } from '../components/ResponsiveTable';
import { GlassCard, StatusBadge, MiniProgressBar } from '../components/GlassCard';
import { Modal } from '../components/Modal';
import { QrModal } from '../components/QrModal';
import { buildUid, fmtDateId, fmtPct, totalHousesOfSummary } from '../services/analytics';
import { HouseType, SummaryWilayahRecord, UnitRecord } from '../types/housing';
import { APP_CONFIG } from '../config/appConfig';

export const DataPerumahanPage: React.FC<{
  initialWilayah?: string | null;
  onOpenQrPublic: (qrId: string) => void;
}> = ({ initialWilayah = null, onOpenQrPublic }) => {
  const { db, showTrial, queueUpsert, queueDelete } = useData();
  const { canEdit, canAccessWilayah } = useAuth();
  const [selectedWilayah, setSelectedWilayah] = useState<string | null>(initialWilayah);
  useEffect(() => { if (initialWilayah) setSelectedWilayah(initialWilayah); }, [initialWilayah]);
  const [search, setSearch] = useState('');
  const [regionFilter, setRegionFilter] = useState<'ALL' | 'Lainnya'>('ALL');
  const [typeFilter, setTypeFilter] = useState<string>('ALL');
  const [qrUnit, setQrUnit] = useState<UnitRecord | null>(null);

  const [unitModalOpen, setUnitModalOpen] = useState(false);
  const [editingUnit, setEditingUnit] = useState<UnitRecord | null>(null);
  const [form, setForm] = useState({
    nomor_rumah: '',
    tipe_rumah: 'C' as HouseType,
    kategori_mess: 'Mess Staff / Couple',
    jumlah_kamar: '2',
    jumlah_km: '1',
    kapasitas: '2',
    jarak_pabrik: '200 m',
    status_unit: 'Terisi' as UnitRecord['status_unit'],
    catatan: '',
    is_trial: false,
  });

  const wilayahList = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.wilayah.filter((w) => {
      if (w.status_aktif !== 'Aktif') return false;
      if (!canAccessWilayah(w.kode_wilayah)) return false;
      if (regionFilter !== 'ALL' && w.region !== regionFilter) return false;
      if (q && !w.kode_wilayah.toLowerCase().includes(q)) return false;
      return true;
    }).map((w) => {
      const existing = db.summaries.find((s) => s.kode_wilayah === w.kode_wilayah);
      if (existing) return existing;
      return {
        id: w.id, kode_wilayah: w.kode_wilayah, pic: '', region: w.region,
        inv_okt_total: 0, inv_okt_tercapai: 0, inv_okt_selisih: 0, inv_okt_baik: 0, inv_okt_service: 0, inv_okt_rusak: 0,
        inv_nov_total: 0, inv_nov_tercapai: 0, inv_nov_selisih: 0, inv_nov_baik: 0, inv_nov_service: 0, inv_nov_rusak: 0,
        kel_okt_std: 0, kel_okt_rb: 0, kel_okt_rr: 0, kel_okt_baik: 0,
        kel_nov_std: 0, kel_nov_rb: 0, kel_nov_rr: 0, kel_nov_baik: 0,
        jml_gh: 0, jml_cm: 0, jml_c: 0, jml_d: 0, jml_e: 0,
        last_visit_date: '', keterangan: w.catatan || '', is_trial: false, trial_batch_id: '',
      } as SummaryWilayahRecord;
    });
  }, [db.wilayah, db.summaries, canAccessWilayah, search, regionFilter]);

  const unitList = useMemo(() => {
    if (!selectedWilayah) return [];
    const q = search.trim().toLowerCase();
    return db.units.filter((u) => {
      if (u.kode_wilayah !== selectedWilayah) return false;
      if (!showTrial && u.is_trial) return false;
      if (typeFilter !== 'ALL' && u.tipe_rumah !== typeFilter) return false;
      if (q && !`${u.nomor_rumah} ${u.tipe_rumah} ${u.kategori_mess} ${u.catatan}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [db.units, selectedWilayah, showTrial, typeFilter, search]);

  const openAddUnit = () => {
    setEditingUnit(null);
    setForm({
      nomor_rumah: '',
      tipe_rumah: 'C',
      kategori_mess: 'Mess Staff / Couple',
      jumlah_kamar: '2',
      jumlah_km: '1',
      kapasitas: '2',
      jarak_pabrik: '200 m',
      status_unit: 'Kosong',
      catatan: '',
      is_trial: false,
    });
    setUnitModalOpen(true);
  };

  const openEditUnit = (u: UnitRecord) => {
    setEditingUnit(u);
    setForm({
      nomor_rumah: u.nomor_rumah,
      tipe_rumah: u.tipe_rumah,
      kategori_mess: u.kategori_mess,
      jumlah_kamar: String(u.jumlah_kamar ?? 0),
      jumlah_km: String(u.jumlah_km ?? 0),
      kapasitas: String(u.kapasitas ?? 0),
      jarak_pabrik: u.jarak_pabrik,
      status_unit: u.status_unit,
      catatan: u.catatan,
      is_trial: u.is_trial,
    });
    setUnitModalOpen(true);
  };

  const saveUnit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedWilayah || !form.nomor_rumah.trim()) return;
    const rec: UnitRecord = {
      id: editingUnit?.id || buildUid(`UNIT-${selectedWilayah}`),
      kode_wilayah: selectedWilayah,
      nomor_rumah: form.nomor_rumah.trim().toUpperCase(),
      tipe_rumah: form.tipe_rumah,
      kategori_mess: form.kategori_mess,
      jumlah_kamar: Number(form.jumlah_kamar) || 0,
      jumlah_km: Number(form.jumlah_km) || 0,
      kapasitas: Number(form.kapasitas) || 0,
      jarak_pabrik: form.jarak_pabrik.trim(),
      status_unit: form.status_unit,
      qr_id: editingUnit?.qr_id || `QR-${selectedWilayah}-${form.nomor_rumah.trim().toUpperCase()}`,
      catatan: form.catatan.trim(),
      is_trial: form.is_trial,
      trial_batch_id: form.is_trial ? (editingUnit?.trial_batch_id || 'TRIAL-MANUAL') : '',
    };
    queueUpsert('units', rec, `Unit ${selectedWilayah} ${rec.nomor_rumah}`, `${rec.tipe_rumah} · ${rec.status_unit}`);
    setUnitModalOpen(false);
  };

  const wilayahCols: TableColumn<SummaryWilayahRecord>[] = [
    {
      key: 'kode', label: 'Kode Wilayah', mobileRole: 'title',
      render: (r) => <span className="font-extrabold text-emerald-700 dark:text-emerald-400">{r.kode_wilayah}</span>,
    },
    {
      key: 'sub', label: 'Region / PIC', mobileRole: 'subtitle',
      render: (r) => <span className="text-xs text-slate-500 dark:text-slate-400">{r.region}</span>,
    },
    {
      key: 'badge', label: 'Status', mobileRole: 'badge',
      render: (r) => (
        <StatusBadge variant={r.inv_nov_tercapai >= 90 ? 'emerald' : r.inv_nov_tercapai >= 75 ? 'amber' : 'rose'}>
          {r.inv_nov_tercapai >= 90 ? 'Baik' : r.inv_nov_tercapai >= 75 ? 'Perlu Cek' : 'Kritis'}
        </StatusBadge>
      ),
    },
    {
      key: 'inv', label: 'Inventaris Nov', mobileRole: 'metric',
      render: (r) => (
        <div className="min-w-[85px]">
          <div className="font-bold">{fmtPct(r.inv_nov_tercapai)}</div>
          <MiniProgressBar value={r.inv_nov_tercapai} className="mt-1" />
        </div>
      ),
    },
    {
      key: 'kel', label: 'Kelayakan Nov', mobileRole: 'metric',
      render: (r) => (
        <span>
          <b className="text-emerald-600 dark:text-emerald-400">{fmtPct(r.kel_nov_baik)}</b>
          <span className="text-[11px] text-rose-500 ml-1">RB {fmtPct(r.kel_nov_rb)}</span>
        </span>
      ),
    },
    {
      key: 'unit', label: 'Total Unit', mobileRole: 'metric', align: 'center',
      render: (r) => <span className="font-bold">{totalHousesOfSummary(r)}</span>,
    },
    {
      key: 'visit', label: 'Visit Terakhir', mobileRole: 'metric',
      render: (r) => <span className="text-xs">{fmtDateId(r.last_visit_date)}</span>,
    },
    {
      key: 'komposisi', label: 'Komposisi Tipe', mobileRole: 'detail',
      render: (r) => <span className="text-xs">GH {r.jml_gh} · CM {r.jml_cm} · C {r.jml_c} · D {r.jml_d} · E {r.jml_e}</span>,
    },
    {
      key: 'ket', label: 'Keterangan', mobileRole: 'detail',
      render: (r) => <span className="text-xs text-slate-500">{r.keterangan || '-'}</span>,
    },
  ];

  const unitCols: TableColumn<UnitRecord>[] = [
    {
      key: 'nomor', label: 'Nomor Unit', mobileRole: 'title',
      render: (u) => <span className="font-extrabold">{u.nomor_rumah}</span>,
    },
    {
      key: 'kat', label: 'Kategori', mobileRole: 'subtitle',
      render: (u) => <span>Tipe {u.tipe_rumah} · {u.kategori_mess}</span>,
    },
    {
      key: 'status', label: 'Status', mobileRole: 'badge',
      render: (u) => (
        <StatusBadge
          variant={u.status_unit === 'Terisi' ? 'emerald' : u.status_unit === 'Kosong' ? 'sky' : u.status_unit === 'Perbaikan' ? 'rose' : 'amber'}
        >
          {u.status_unit}
        </StatusBadge>
      ),
    },
    {
      key: 'kamar', label: 'Kamar / KM', mobileRole: 'metric',
      render: (u) => `${u.jumlah_kamar} KT / ${u.jumlah_km} KM`,
    },
    {
      key: 'kap', label: 'Kapasitas', mobileRole: 'metric',
      render: (u) => `${u.kapasitas} org`,
    },
    {
      key: 'jarak', label: 'Jarak ke Pabrik', mobileRole: 'metric',
      render: (u) => u.jarak_pabrik || '-',
    },
    {
      key: 'qr', label: 'Kode QR', mobileRole: 'detail',
      render: (u) => <span className="font-mono text-[11px]">{u.qr_id}</span>,
    },
    {
      key: 'note', label: 'Catatan', mobileRole: 'detail',
      render: (u) => u.catatan || '-',
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      {selectedWilayah ? (
        <>
          <GlassCard className="!p-3.5 sm:!p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => {
                  setSelectedWilayah(null);
                  setSearch('');
                }}
                className="btn-ghost !p-2 shrink-0"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">Detail Unit Perumahan</div>
                <h2 className="text-lg font-extrabold text-slate-900 dark:text-white truncate">
                  Wilayah {selectedWilayah} ({unitList.length} unit detail)
                </h2>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select className="input-glass !w-auto !py-2 text-xs" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
                <option value="ALL">Semua Tipe</option>
                {APP_CONFIG.HOUSE_TYPES.map((t) => <option key={t} value={t}>Tipe {t}</option>)}
              </select>
              {canEdit && (
                <button type="button" onClick={openAddUnit} className="btn-primary text-xs">
                  <Plus className="w-4 h-4" /> Tambah Unit
                </button>
              )}
            </div>
          </GlassCard>

          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input className="input-glass pl-10" placeholder="Cari nomor rumah, tipe, atau catatan..." value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>

          <ResponsiveTable
            data={unitList}
            columns={unitCols}
            keyExtractor={(u) => u.id}
            isTrialRow={(u) => u.is_trial}
            emptyMessage={`Belum ada rincian per-unit untuk ${selectedWilayah}. Klik "Tambah Unit" atau impor workbook detail di menu Import/Export.`}
            actions={(u) => (
              <>
                <button type="button" onClick={() => setQrUnit(u)} className="btn-ghost !px-2.5 !py-1.5 text-xs" title="Lihat QR">
                  <QrCode className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span className="md:hidden">QR</span>
                </button>
                {canEdit && (
                  <>
                    <button type="button" onClick={() => openEditUnit(u)} className="btn-ghost !px-2.5 !py-1.5 text-xs">
                      <Edit3 className="w-3.5 h-3.5" />
                      <span className="md:hidden">Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm(`Hapus unit ${u.nomor_rumah} dari draf?`)) {
                          queueDelete('units', u.id, `Unit ${selectedWilayah} ${u.nomor_rumah}`, 'Hapus unit', selectedWilayah);
                        }
                      }}
                      className="btn-ghost !px-2.5 !py-1.5 text-xs text-rose-500"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </>
                )}
              </>
            )}
          />
        </>
      ) : (
        <>
          <GlassCard className="!p-3.5 sm:!p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Building2 className="w-5 h-5 text-emerald-500 shrink-0" />
              <div>
                <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">Daftar Wilayah Aktif</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">Ketuk kartu / baris wilayah untuk membuka rincian unit & QR</p>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:flex items-center gap-2">
              <select className="input-glass !py-2 text-xs" value={regionFilter} onChange={(e) => setRegionFilter(e.target.value as 'ALL' | 'Lainnya')}>
                <option value="ALL">Semua Region</option>
                <option value="Lainnya">Lainnya</option>
              </select>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input className="input-glass !py-2 !pl-8 text-xs" placeholder="Cari kode wilayah..." value={search} onChange={(e) => setSearch(e.target.value)} />
              </div>
            </div>
          </GlassCard>

          <ResponsiveTable
            data={wilayahList}
            columns={wilayahCols}
            keyExtractor={(r) => r.id}
            isTrialRow={(r) => r.is_trial}
            onRowClick={(r) => {
              setSelectedWilayah(r.kode_wilayah);
              setSearch('');
            }}
            actions={(r) => (
              <button
                type="button"
                onClick={() => {
                  setSelectedWilayah(r.kode_wilayah);
                  setSearch('');
                }}
                className="btn-primary !px-3 !py-1.5 text-xs"
              >
                Buka Unit
              </button>
            )}
          />
        </>
      )}

      {/* Add/Edit Unit Modal */}
      <Modal
        open={unitModalOpen}
        onClose={() => setUnitModalOpen(false)}
        title={editingUnit ? `Edit Unit ${editingUnit.nomor_rumah}` : `Tambah Unit Baru (${selectedWilayah})`}
        subtitle="Perubahan masuk ke Draf Lokal dan baru tersimpan ke Sheets saat klik SIMPAN & SINKRONKAN."
      >
        <form onSubmit={saveUnit} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="text-xs font-semibold block mb-1">Nomor Rumah *</label>
            <input className="input-glass" placeholder="Contoh: C9 atau D13" value={form.nomor_rumah} onChange={(e) => setForm({ ...form, nomor_rumah: e.target.value })} required />
          </div>
          <div>
            <label className="text-xs font-semibold block mb-1">Tipe Rumah</label>
            <select className="input-glass" value={form.tipe_rumah} onChange={(e) => setForm({ ...form, tipe_rumah: e.target.value as HouseType })}>
              {APP_CONFIG.HOUSE_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </div>
          <div>
            <label className="text-xs font-semibold block mb-1">Kategori Mess</label>
            <select className="input-glass" value={form.kategori_mess} onChange={(e) => setForm({ ...form, kategori_mess: e.target.value })}>
              {APP_CONFIG.MESS_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div>
            <label className="text-xs font-semibold block mb-1">Status Unit</label>
            <select className="input-glass" value={form.status_unit} onChange={(e) => setForm({ ...form, status_unit: e.target.value as UnitRecord['status_unit'] })}>
              <option value="Terisi">Terisi</option>
              <option value="Kosong">Kosong</option>
              <option value="Perbaikan">Perbaikan</option>
              <option value="Khusus">Khusus</option>
            </select>
          </div>
          <div className="grid grid-cols-3 gap-2 sm:col-span-2">
            <div>
              <label className="text-xs font-semibold block mb-1">Kamar</label>
              <input type="number" min={0} className="input-glass" value={form.jumlah_kamar} onChange={(e) => setForm({ ...form, jumlah_kamar: e.target.value })} />
            </div>
            <div>
              <label className="text-xs font-semibold block mb-1">KM</label>
              <input type="number" min={0} className="input-glass" value={form.jumlah_km} onChange={(e) => setForm({ ...form, jumlah_km: e.target.value })} />
            </div>
            <div>
              <label className="text-xs font-semibold block mb-1">Kapasitas</label>
              <input type="number" min={0} className="input-glass" value={form.kapasitas} onChange={(e) => setForm({ ...form, kapasitas: e.target.value })} />
            </div>
          </div>
          <div>
            <label className="text-xs font-semibold block mb-1">Jarak ke Pabrik</label>
            <input className="input-glass" value={form.jarak_pabrik} onChange={(e) => setForm({ ...form, jarak_pabrik: e.target.value })} />
          </div>
          <div className="flex items-end">
            <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer pb-2.5">
              <input type="checkbox" checked={form.is_trial} onChange={(e) => setForm({ ...form, is_trial: e.target.checked })} className="w-4 h-4 accent-orange-500" />
              Tandai sebagai data TRIAL
            </label>
          </div>
          <div className="sm:col-span-2">
            <label className="text-xs font-semibold block mb-1">Catatan</label>
            <textarea rows={2} className="input-glass" value={form.catatan} onChange={(e) => setForm({ ...form, catatan: e.target.value })} />
          </div>
          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setUnitModalOpen(false)} className="btn-ghost text-xs">Batal</button>
            <button type="submit" className="btn-primary text-xs">Masukkan ke Draf</button>
          </div>
        </form>
      </Modal>

      <QrModal unit={qrUnit} onClose={() => setQrUnit(null)} onOpenPublicForm={onOpenQrPublic} />
    </div>
  );
};
