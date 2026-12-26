import React, { useMemo, useState } from 'react';
import { Users, Plus, Trash2, Info } from 'lucide-react';
import { useData } from '../context/DataDraftContext';
import { useAuth } from '../context/AuthContext';
import { GlassCard, StatusBadge, EmptyState } from '../components/GlassCard';
import { ResponsiveTable, TableColumn } from '../components/ResponsiveTable';
import { Modal } from '../components/Modal';
import { buildUid } from '../services/analytics';
import { HouseType, PenghuniRecord } from '../types/housing';

export const DataPenghuniPage: React.FC = () => {
  const { db, showTrial, queueUpsert, queueDelete } = useData();
  const { canEdit } = useAuth();
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    kode_wilayah: 'K05',
    nomor_rumah: '',
    tipe_rumah: 'C' as HouseType,
    nama: '',
    jabatan: '',
    golongan: 'Staff' as PenghuniRecord['golongan'],
    status_nikah: 'Lajang' as PenghuniRecord['status_nikah'],
    jenis_karyawan: 'Tempatan' as PenghuniRecord['jenis_karyawan'],
    is_trial: false,
  });

  const rows = useMemo(
    () => db.penghuni.filter((p) => (showTrial ? true : !p.is_trial)),
    [db.penghuni, showTrial]
  );

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.nama.trim()) return;
    const house = db.units.find((u) => u.kode_wilayah === form.kode_wilayah && u.nomor_rumah.toUpperCase() === form.nomor_rumah.toUpperCase());
    if (!house) { window.alert('Nomor rumah belum terdaftar. Daftarkan unit terlebih dahulu di menu Data Perumahan.'); return; }
    const rec: PenghuniRecord = {
      id: buildUid('PGH'),
      kode_wilayah: form.kode_wilayah,
      unit_id: house.id,
      nomor_rumah: form.nomor_rumah.toUpperCase(),
      tipe_rumah: house.tipe_rumah,
      nama: form.nama.trim(),
      jabatan: form.jabatan.trim() || '-',
      golongan: form.golongan,
      status_nikah: form.status_nikah,
      jenis_karyawan: form.jenis_karyawan,
      status_huni: 'Aktif',
      butuh_rumah: true,
      tanggal_masuk: new Date().toISOString().slice(0, 10),
      tanggal_keluar: '',
      catatan: '',
      is_trial: form.is_trial,
      trial_batch_id: '',
    };
    queueUpsert('penghuni', rec, `${form.is_trial ? '[TRIAL] ' : ''}Penghuni ${rec.nomor_rumah}`, rec.nama);
    setModalOpen(false);
    setForm({ ...form, nama: '', jabatan: '' });
  };

  const pghCols: TableColumn<PenghuniRecord>[] = [
    { key: 'nama', label: 'Nama Penghuni', mobileRole: 'title', render: (p) => <span className="font-bold">{p.nama}</span> },
    { key: 'jab', label: 'Jabatan / Gol', mobileRole: 'subtitle', render: (p) => `${p.jabatan} · ${p.golongan}` },
    { key: 'status', label: 'Status', mobileRole: 'badge', render: (p) => <StatusBadge variant={p.status_huni === 'Aktif' ? 'emerald' : 'slate'}>{p.status_huni}</StatusBadge> },
    { key: 'unit', label: 'Unit', mobileRole: 'metric', render: (p) => `${p.kode_wilayah} · ${p.nomor_rumah}` },
    { key: 'nikah', label: 'Status / Asal', mobileRole: 'metric', render: (p) => `${p.status_nikah} · ${p.jenis_karyawan}` },
  ];

  return (
    <div className="flex flex-col gap-4">
      <GlassCard className="!p-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Users className="w-4 h-4 text-emerald-500" /> Data Penghuni Rumah
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">Data penghuni dihubungkan ke unit rumah yang sudah terdaftar. Tidak ada data contoh awal.</p>
          </div>
          {canEdit && <button type="button" onClick={() => setModalOpen(true)} className="btn-primary text-xs"><Plus className="w-4 h-4" /> Tambah Penghuni</button>}
        </div>
      </GlassCard>

      <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 px-1">
        <Info className="w-4 h-4 text-sky-500 shrink-0" />
        <span>Data penghuni tidak disediakan sebagai data contoh. Setiap penghuni harus dihubungkan ke unit rumah yang sudah tercatat.</span>
      </div>

      {rows.length === 0 ? (
        <EmptyState
          icon={<Users className="w-6 h-6" />}
          title="Belum Ada Daftar Penghuni Aktif"
          description="Belum ada penghuni. Daftarkan unit rumah terlebih dahulu, kemudian tambahkan data penghuni."
        />
      ) : (
        <ResponsiveTable
          data={rows}
          columns={pghCols}
          keyExtractor={(p) => p.id}
          isTrialRow={(p) => p.is_trial}
          actions={canEdit ? (p) => (
            <button
              type="button"
              onClick={() => queueDelete('penghuni', p.id, `Penghuni ${p.nama}`, `Hapus dari ${p.nomor_rumah}`, p.kode_wilayah)}
              className="btn-ghost !px-2.5 !py-1.5 text-xs text-rose-500"
            >
              <Trash2 className="w-3.5 h-3.5" /> Hapus
            </button>
          ) : undefined}
        />
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Tambah Data Penghuni">
        <form onSubmit={handleSave} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div><label className="text-xs font-semibold block mb-1">Kode Wilayah</label><select className="input-glass" value={form.kode_wilayah} onChange={(e) => { const first = db.units.find((u) => u.kode_wilayah === e.target.value); setForm({ ...form, kode_wilayah: e.target.value, nomor_rumah: first?.nomor_rumah || '', tipe_rumah: first?.tipe_rumah || 'C' }); }} required>{db.wilayah.filter((w) => w.status_aktif === 'Aktif').map((w) => <option key={w.id} value={w.kode_wilayah}>{w.kode_wilayah}</option>)}</select></div>
          <div><label className="text-xs font-semibold block mb-1">Nomor Unit</label><select className="input-glass" value={form.nomor_rumah} onChange={(e) => { const house = db.units.find((u) => u.kode_wilayah === form.kode_wilayah && u.nomor_rumah === e.target.value); setForm({ ...form, nomor_rumah: e.target.value, tipe_rumah: house?.tipe_rumah || 'C' }); }} required><option value="">Pilih unit</option>{db.units.filter((u) => u.kode_wilayah === form.kode_wilayah).map((u) => <option key={u.id} value={u.nomor_rumah}>{u.nomor_rumah} · {u.tipe_rumah}</option>)}</select></div>
          <div className="sm:col-span-2"><label className="text-xs font-semibold block mb-1">Nama Penghuni *</label><input className="input-glass" value={form.nama} onChange={(e) => setForm({ ...form, nama: e.target.value })} required /></div>
          <div><label className="text-xs font-semibold block mb-1">Jabatan</label><input className="input-glass" value={form.jabatan} onChange={(e) => setForm({ ...form, jabatan: e.target.value })} /></div>
          <div>
            <label className="text-xs font-semibold block mb-1">Golongan</label>
            <select className="input-glass" value={form.golongan} onChange={(e) => setForm({ ...form, golongan: e.target.value as PenghuniRecord['golongan'] })}>
              <option>Manager</option><option>Staff</option><option>Mandor</option><option>Non Mandor</option><option>Outsourcing</option><option>BHL</option>
            </select>
          </div>
          <div>
            <label className="text-xs font-semibold block mb-1">Status</label>
            <select className="input-glass" value={form.status_nikah} onChange={(e) => setForm({ ...form, status_nikah: e.target.value as PenghuniRecord['status_nikah'] })}>
              <option value="Lajang">Lajang</option><option value="Menikah">Menikah</option>
            </select>
          </div>
          <div>
            <label className="text-xs font-semibold block mb-1">Jenis Karyawan</label>
            <select className="input-glass" value={form.jenis_karyawan} onChange={(e) => setForm({ ...form, jenis_karyawan: e.target.value as PenghuniRecord['jenis_karyawan'] })}>
              <option value="Tempatan">Tempatan</option><option value="Lokal">Lokal</option><option value="Kontraktor">Kontraktor</option>
            </select>
          </div>
          <div className="sm:col-span-2 flex justify-end gap-2 pt-1">
            <button type="button" onClick={() => setModalOpen(false)} className="btn-ghost text-xs">Batal</button>
            <button type="submit" className="btn-primary text-xs">Simpan ke Draf</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
