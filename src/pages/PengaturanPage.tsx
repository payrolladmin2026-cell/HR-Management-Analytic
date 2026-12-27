import React, { useState } from 'react';
import {
  Wifi,
  Trash2,
  Shield,
  History,
  UserPlus,
  KeyRound,
  RotateCcw,
  Sun,
  Moon,
  CheckCircle2,
  Loader2,
  AlertTriangle,
  MapPin,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataDraftContext';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import { GlassCard, StatusBadge } from '../components/GlassCard';
import { ResponsiveTable, TableColumn } from '../components/ResponsiveTable';
import { Modal } from '../components/Modal';
import { getGasUrl, saveGasUrl } from '../services/storage';
import { changeOwnPasswordGas, saveUserGas, testGasConnection } from '../services/gasApi';
import { APP_CONFIG, ROLE_LABELS } from '../config/appConfig';
import { AuditLogRecord, UserRole, WilayahRecord } from '../types/housing';

export const PengaturanPage: React.FC = () => {
  const { user, session, isAdmin, isCloudMode } = useAuth();
  const { db, trialCounts, totalTrialCount, deleteAllTrialData, resetLocalSnapshot, queueUpsert } = useData();
  const { theme, toggleTheme } = useTheme();
  const { toast } = useToast();

  const [gasUrl, setGasUrl] = useState(() => getGasUrl());
  const [testing, setTesting] = useState(false);
  const [testMsg, setTestMsg] = useState('');

  // Hapus Trial modal
  const [trialModalOpen, setTrialModalOpen] = useState(false);
  const [confirmPhrase, setConfirmPhrase] = useState('');
  const [deletingTrial, setDeletingTrial] = useState(false);

  // User modal (Admin)
  const [userForm, setUserForm] = useState({ username: '', nama_lengkap: '', role: 'KTU' as UserRole, wilayah_akses: 'K05', new_password: '' });
  const [newTerritoryCode, setNewTerritoryCode] = useState('');
  const [newTerritoryNote, setNewTerritoryNote] = useState('');
  const [savingUser, setSavingUser] = useState(false);

  // Change own password
  const [pwForm, setPwForm] = useState({ oldPassword: '', newPassword: '' });

  const handleSaveAndTestUrl = async () => {
    saveGasUrl(gasUrl);
    setTesting(true);
    setTestMsg('Menghubungi Web App...');
    const res = await testGasConnection(gasUrl);
    setTesting(false);
    if (res.ok) {
      setTestMsg(`Terhubung ke ${String(res.spreadsheetName || 'Housing Analytic')} (v${String(res.version || '1.0')})`);
      toast('Koneksi Apps Script berhasil (tanpa Bridge Key)!', 'success');
    } else {
      setTestMsg(res.error || 'Gagal terhubung.');
      toast(res.error || 'Koneksi gagal.', 'error');
    }
  };

  const handleConfirmDeleteTrial = async () => {
    setDeletingTrial(true);
    const res = await deleteAllTrialData(confirmPhrase);
    setDeletingTrial(false);
    if (res.ok) {
      setTrialModalOpen(false);
      setConfirmPhrase('');
    } else {
      toast(res.error || 'Konfirmasi gagal.', 'error');
    }
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isCloudMode || !session?.token) {
      toast('Login ke Cloud Google Sheets terlebih dahulu untuk menyimpan akun server.', 'warning');
      return;
    }
    setSavingUser(true);
    const payload = { ...userForm, wilayah_akses: ['Admin', 'HRPA', 'HROPS'].includes(userForm.role) ? 'ALL' : userForm.wilayah_akses.split(',').map((x) => x.trim().toUpperCase()).filter(Boolean).join(',') };
    const res = await saveUserGas(session.token, payload);
    setSavingUser(false);
    if (res.ok) {
      toast(`Akun ${userForm.username} berhasil disimpan.`, 'success');
      setUserForm({ username: '', nama_lengkap: '', role: 'KTU', wilayah_akses: 'K05', new_password: '' });
    } else {
      toast(res.error || 'Gagal menyimpan akun.', 'error');
    }
  };

  const handleAddTerritory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    const code = newTerritoryCode.trim().toUpperCase();
    if (!/^K\d{2}$/.test(code)) {
      toast('Format kode wilayah harus K00, misalnya K39.', 'error');
      return;
    }
    if (db.wilayah.some((w) => w.kode_wilayah.toUpperCase() === code)) {
      toast(`Wilayah ${code} sudah terdaftar.`, 'warning');
      return;
    }
    const record: WilayahRecord = {
      id: `WIL-${code}`, kode_wilayah: code, region: 'Lainnya', pic: '',
      status_aktif: 'Aktif', catatan: newTerritoryNote.trim(), is_trial: false, trial_batch_id: '',
    };
    queueUpsert('wilayah', record, `Tambah Wilayah ${code}`, 'Master wilayah');
    setNewTerritoryCode('');
    setNewTerritoryNote('');
    toast(`Wilayah ${code} ditambahkan ke draf. Sinkronkan untuk menyimpan ke server.`, 'success');
  };

  const toggleTerritoryStatus = (w: WilayahRecord) => {
    if (!isAdmin) return;
    const next: WilayahRecord = { ...w, status_aktif: w.status_aktif === 'Aktif' ? 'Nonaktif' : 'Aktif' };
    queueUpsert('wilayah', next, `${next.status_aktif} Wilayah ${w.kode_wilayah}`, 'Status master wilayah');
    toast(`Status ${w.kode_wilayah} masuk ke draf.`, 'success');
  };

  const handleChangePw = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isCloudMode || !session?.token) {
      toast('Fitur ganti password hanya aktif di Mode Cloud.', 'warning');
      return;
    }
    const res = await changeOwnPasswordGas(session.token, pwForm.oldPassword, pwForm.newPassword);
    if (res.ok) {
      toast('Password berhasil diperbarui!', 'success');
      setPwForm({ oldPassword: '', newPassword: '' });
    } else {
      toast(res.error || 'Gagal mengganti password.', 'error');
    }
  };

  const logCols: TableColumn<AuditLogRecord>[] = [
    { key: 'act', label: 'Aksi', mobileRole: 'title', render: (l) => <span className="font-bold">{l.action}</span> },
    { key: 'sum', label: 'Ringkasan', mobileRole: 'subtitle', render: (l) => l.summary },
    { key: 'mod', label: 'Modul', mobileRole: 'badge', render: (l) => <StatusBadge variant="sky">{l.module}</StatusBadge> },
    { key: 'usr', label: 'Oleh', mobileRole: 'metric', render: (l) => `${l.username} (${l.role})` },
    { key: 'time', label: 'Waktu', mobileRole: 'metric', render: (l) => new Date(l.timestamp).toLocaleString('id-ID') },
  ];

  return (
    <div className="flex flex-col gap-4">
      {/* Koneksi Google Apps Script Tanpa Bridge Key */}
      {isAdmin && (
        <GlassCard className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center"><Wifi className="w-5 h-5" /></div>
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">Koneksi Cloud Google Sheets (Tanpa Bridge Key)</h2>
                <p className="text-xs text-slate-500">Cukup URL Web App Apps Script (/exec) — langsung jalan di GitHub & Vercel</p>
              </div>
            </div>
            <StatusBadge variant={isCloudMode ? 'emerald' : 'orange'}>
              {isCloudMode ? 'Sesi Cloud Aktif' : 'Mode Lokal (Offline)'}
            </StatusBadge>
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <input className="input-glass font-mono text-xs flex-1" value={gasUrl} onChange={(e) => setGasUrl(e.target.value)} />
            <button type="button" onClick={handleSaveAndTestUrl} disabled={testing} className="btn-primary text-xs shrink-0">
              {testing ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
              Simpan & Test Koneksi
            </button>
          </div>
          {testMsg && <div className="text-xs text-slate-600 dark:text-slate-300">{testMsg}</div>}
        </GlassCard>
      )}

      {/* Manajemen Data Trial (Admin Only) */}
      {isAdmin && (
        <GlassCard className="flex flex-col gap-3 border border-orange-500/35">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-orange-500" />
                Isolasi & Pembersihan Data TRIAL
              </h2>
              <p className="text-xs text-slate-500">
                Total data simulasi TRIAL terdeteksi: <b className="text-orange-500">{totalTrialCount}</b> baris (terpisah dari data produksi)
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {isAdmin && (
                <button type="button" onClick={() => setTrialModalOpen(true)} className="btn-danger text-xs" disabled={totalTrialCount === 0}>
                  <Trash2 className="w-4 h-4" /> HAPUS SEMUA DATA TRIAL
                </button>
              )}
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2 text-xs">
            {Object.entries(trialCounts).map(([sheet, cnt]) => (
              <div key={sheet} className="rounded-xl p-2 bg-slate-100/80 dark:bg-slate-900/70 flex items-center justify-between gap-1">
                <span className="truncate text-slate-500">{sheet.replace('_Detail', '').replace('Master_', '')}</span>
                <span className={`font-bold ${cnt > 0 ? 'text-orange-500' : 'text-slate-400'}`}>{cnt}</span>
              </div>
            ))}
          </div>
        </GlassCard>
      )}

      {/* Preferensi & Keamanan */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <GlassCard className="flex flex-col gap-3">
          <h2 className="text-sm font-bold flex items-center gap-2"><Shield className="w-4 h-4 text-emerald-500" /> Tampilan & Cache Lokal</h2>
          <div className="flex items-center justify-between text-xs py-2 border-b border-slate-200/70 dark:border-slate-800">
            <span>Tema Aplikasi</span>
            <button type="button" onClick={toggleTheme} className="btn-ghost text-xs">
              {theme === 'dark' ? <><Moon className="w-3.5 h-3.5" /> Gelap (Dark)</> : <><Sun className="w-3.5 h-3.5" /> Terang (Light)</>}
            </button>
          </div>
          {isAdmin && (
            <div className="flex items-center justify-between text-xs">
              <span>Reset Cache ke Data Awal (22 Wilayah Awal)</span>
              <button type="button" onClick={() => { if (window.confirm("Reset cache lokal? Data Google Sheets tidak akan dihapus. Jika Mode Lokal, data operasional lokal akan dikosongkan. Reset dibatalkan jika masih ada draf belum tersinkron.")) resetLocalSnapshot(); }} className="btn-ghost text-xs text-rose-500">
                <RotateCcw className="w-3.5 h-3.5" /> Reset Lokal
              </button>
            </div>
          )}
        </GlassCard>

        <GlassCard className="flex flex-col gap-3">
          <h2 className="text-sm font-bold flex items-center gap-2"><KeyRound className="w-4 h-4 text-emerald-500" /> Ganti Password Akun Saya</h2>
          <form onSubmit={handleChangePw} className="flex flex-col gap-2">
            <input type="password" className="input-glass text-xs" placeholder="Password saat ini" value={pwForm.oldPassword} onChange={(e) => setPwForm({ ...pwForm, oldPassword: e.target.value })} required />
            <input type="password" className="input-glass text-xs" placeholder="Password baru (min 6 karakter)" value={pwForm.newPassword} onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })} required />
            <button type="submit" className="btn-primary text-xs self-end">Perbarui Password</button>
          </form>
        </GlassCard>
      </div>

      {/* Master Wilayah Dinamis (Admin Only) */}
      {isAdmin && (
        <GlassCard className="flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <MapPin className="w-4 h-4 text-emerald-500" />
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">Master Wilayah Dinamis</h2>
              <p className="text-xs text-slate-500">22 wilayah awal dapat ditambah kapan saja. Contoh kode baru: K39.</p>
            </div>
          </div>
          <form onSubmit={handleAddTerritory} className="grid grid-cols-1 sm:grid-cols-[150px_1fr_auto] gap-2">
            <input className="input-glass text-xs uppercase" placeholder="Kode baru (K39)" value={newTerritoryCode} onChange={(e) => setNewTerritoryCode(e.target.value.toUpperCase())} pattern="K[0-9]{2}" maxLength={3} required />
            <input className="input-glass text-xs" placeholder="Keterangan opsional" value={newTerritoryNote} onChange={(e) => setNewTerritoryNote(e.target.value)} />
            <button type="submit" className="btn-primary text-xs">Tambah Wilayah</button>
          </form>
          <div className="text-[11px] text-slate-500">Wilayah yang sudah memiliki data tidak dihapus; nonaktifkan agar tidak muncul pada pilihan baru. Penambahan dan perubahan status masuk ke antrean draf.</div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
            {db.wilayah.slice().sort((a, b) => a.kode_wilayah.localeCompare(b.kode_wilayah)).map((w) => (
              <div key={w.id} className="rounded-xl border border-slate-200/70 dark:border-slate-700 p-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-sm font-extrabold text-slate-900 dark:text-white">{w.kode_wilayah}</div>
                  <div className="text-[10px] text-slate-500 truncate">{w.catatan || 'Tanpa keterangan'}</div>
                </div>
                <button type="button" onClick={() => toggleTerritoryStatus(w)} className={`text-[10px] font-bold rounded-lg px-2 py-1 shrink-0 ${w.status_aktif === 'Aktif' ? 'bg-emerald-500/10 text-emerald-600' : 'bg-slate-500/10 text-slate-500'}`}>
                  {w.status_aktif}
                </button>
              </div>
            ))}
          </div>
        </GlassCard>
      )}

      {/* Manajemen Akun (Admin Only) */}
      {isAdmin && (
        <GlassCard className="flex flex-col gap-3">
          <h2 className="text-sm font-bold flex items-center gap-2"><UserPlus className="w-4 h-4 text-emerald-500" /> Tambah / Update Akun & Hak Wilayah (Admin)</h2>
          <form onSubmit={handleSaveUser} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
            <input className="input-glass text-xs" placeholder="Username" value={userForm.username} onChange={(e) => setUserForm({ ...userForm, username: e.target.value })} required />
            <input className="input-glass text-xs" placeholder="Nama Lengkap" value={userForm.nama_lengkap} onChange={(e) => setUserForm({ ...userForm, nama_lengkap: e.target.value })} required />
            <select className="input-glass text-xs" value={userForm.role} onChange={(e) => setUserForm({ ...userForm, role: e.target.value as UserRole })}>
              {APP_CONFIG.ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
            </select>
            <input className="input-glass text-xs" placeholder="Wilayah KTU (contoh K05,K10); HRPA/HROPS/Admin otomatis ALL" value={userForm.wilayah_akses} onChange={(e) => setUserForm({ ...userForm, wilayah_akses: e.target.value })} />
            <input type="password" className="input-glass text-xs" placeholder="Password Awal" value={userForm.new_password} onChange={(e) => setUserForm({ ...userForm, new_password: e.target.value })} />
            <div className="sm:col-span-2 lg:col-span-5 flex justify-end">
              <button type="submit" disabled={savingUser} className="btn-primary text-xs">
                {savingUser ? 'Menyimpan...' : 'Simpan Akun ke Sheets'}
              </button>
            </div>
          </form>
          <div className="text-[11px] text-slate-500">Login aktif: <b>{user?.username}</b> ({user?.role})</div>
        </GlassCard>
      )}

      {/* Audit Log — Admin only */}
      {isAdmin && <GlassCard className="flex flex-col gap-3">
        <h2 className="text-sm font-bold flex items-center gap-2"><History className="w-4 h-4 text-emerald-500" /> Audit Log Aktivitas Terbaru</h2>
        <ResponsiveTable data={db.auditLogs} columns={logCols} keyExtractor={(l) => l.id} pageSize={10} />
      </GlassCard>}

      {/* Konfirmasi Hapus Semua Data Trial */}
      <Modal
        open={trialModalOpen}
        onClose={() => setTrialModalOpen(false)}
        title="Konfirmasi Hapus Semua Data TRIAL"
        subtitle="Tindakan ini menghapus seluruh baris berlabel TRIAL secara atomik dan tidak menyentuh data produksi."
        maxWidthClass="max-w-md"
      >
        <div className="flex flex-col gap-3">
          <div className="rounded-xl p-3 bg-rose-500/12 border border-rose-500/35 text-xs text-rose-700 dark:text-rose-200">
            Total yang akan dihapus: <b>{totalTrialCount}</b> baris data simulasi. Ketik tepat <b>HAPUS TRIAL</b> di bawah untuk melanjutkan:
          </div>
          <input
            className="input-glass font-mono text-sm"
            placeholder="HAPUS TRIAL"
            value={confirmPhrase}
            onChange={(e) => setConfirmPhrase(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setTrialModalOpen(false)} className="btn-ghost text-xs">Batal</button>
            <button
              type="button"
              disabled={confirmPhrase.trim().toUpperCase() !== 'HAPUS TRIAL' || deletingTrial}
              onClick={handleConfirmDeleteTrial}
              className="btn-danger text-xs"
            >
              {deletingTrial ? 'Menghapus...' : 'Hapus Permanen Data TRIAL'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
