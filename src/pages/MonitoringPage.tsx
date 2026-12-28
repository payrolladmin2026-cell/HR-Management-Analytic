import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, CalendarClock, ChevronRight, ClipboardList, House, MapPin, Plus, Wallet, Wrench, X, Eye, CheckCircle2, RotateCcw, Ban, Clock3, UserRound, Loader2 } from 'lucide-react';
import { useData } from '../context/DataDraftContext';
import { reviewQrTicketGas } from '../services/gasApi';
import { useAuth } from '../context/AuthContext';
import { GlassCard, StatusBadge, EmptyState } from '../components/GlassCard';
import { ResponsiveTable, TableColumn } from '../components/ResponsiveTable';
import { Modal } from '../components/Modal';
import { buildUid, fmtDateId, fmtRp } from '../services/analytics';
import { BudgetRecord, HouseType, RepairRequestRecord, VisitRecord, UnitRecord } from '../types/housing';

type VisitFinding = {
  komponen: string;
  kondisi: 'Baik' | 'Rusak Ringan' | 'Rusak Sedang' | 'Rusak Berat';
  prioritas: 'Rendah' | 'Sedang' | 'Tinggi';
  deskripsi: string;
  tindak_lanjut: string;
};

const HOUSE_TYPES: HouseType[] = ['GH', 'CM', 'C', 'D', 'D+', 'E'];
const emptyFinding = (): VisitFinding => ({ komponen: 'Atap', kondisi: 'Rusak Ringan', prioritas: 'Sedang', deskripsi: '', tindak_lanjut: '' });
const todayLocal = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export const MonitoringPage: React.FC = () => {
  const { db, showTrial, queueUpsert, refreshFromCloud } = useData();
  const { canEdit, isAdmin, user, session, canAccessWilayah } = useAuth();
  const canViewBudget = isAdmin || user?.role === 'HROPS';
  const canViewVisits = isAdmin || user?.role === 'HRPA' || user?.role === 'HROPS';
  const [tab, setTab] = useState<'visits' | 'budget' | 'repairs'>(canViewVisits ? 'visits' : 'repairs');
  const [visitModal, setVisitModal] = useState(false);
  const [selectedTicket, setSelectedTicket] = useState<RepairRequestRecord | null>(null);
  const [ticketNote, setTicketNote] = useState('');
  const [ticketDecision, setTicketDecision] = useState<'SUBMIT' | 'REVISION' | 'REJECT' | 'APPROVE'>('SUBMIT');
  const [ticketBusy, setTicketBusy] = useState(false);
  const [visitStep, setVisitStep] = useState<'region' | 'type' | 'unit' | 'form'>('region');
  const [visitWilayah, setVisitWilayah] = useState<string | null>(null);
  const [visitType, setVisitType] = useState<HouseType | null>(null);
  const [visitUnit, setVisitUnit] = useState<UnitRecord | null>(null);
  const [vForm, setVForm] = useState({ tanggal_kunjungan: todayLocal(), pic_visitor: user?.nama_lengkap || '', findings: [emptyFinding()] as VisitFinding[] });

  const visits = useMemo(() => db.visits.filter((v) => showTrial || !v.is_trial), [db.visits, showTrial]);
  const budgets = useMemo(() => db.budgets.filter((b) => showTrial || !b.is_trial), [db.budgets, showTrial]);
  const repairs = useMemo(() => db.repairRequests, [db.repairRequests]);
  useEffect(() => { void refreshFromCloud(); }, [refreshFromCloud]);
  const accessibleWilayah = useMemo(() => db.wilayah.filter((w) => w.status_aktif === 'Aktif' && canAccessWilayah(w.kode_wilayah)).sort((a, b) => a.kode_wilayah.localeCompare(b.kode_wilayah)), [db.wilayah, canAccessWilayah]);
  const regionUnits = useMemo(() => db.units.filter((u) => u.kode_wilayah === visitWilayah && (showTrial || !u.is_trial)), [db.units, visitWilayah, showTrial]);
  const typeUnits = useMemo(() => regionUnits.filter((u) => u.tipe_rumah === visitType), [regionUnits, visitType]);
  const unvisitedWilayah = useMemo(
    () => accessibleWilayah.filter((w) => !db.visits.some((v) => v.kode_wilayah === w.kode_wilayah)).map((w) => w.kode_wilayah),
    [accessibleWilayah, db.visits]
  );

  const resetVisit = () => {
    setVisitModal(false);
    setVisitStep('region');
    setVisitWilayah(null);
    setVisitType(null);
    setVisitUnit(null);
    setVForm({ tanggal_kunjungan: todayLocal(), pic_visitor: user?.nama_lengkap || '', findings: [emptyFinding()] });
  };

  const openVisit = () => {
    setVisitStep('region');
    setVisitWilayah(null);
    setVisitType(null);
    setVisitUnit(null);
    setVForm({ tanggal_kunjungan: todayLocal(), pic_visitor: user?.nama_lengkap || '', findings: [emptyFinding()] });
    setVisitModal(true);
  };

  const updateFinding = (index: number, patch: Partial<VisitFinding>) => {
    setVForm((prev) => ({ ...prev, findings: prev.findings.map((f, i) => i === index ? { ...f, ...patch } : f) }));
  };

  const saveVisit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!visitUnit) return;
    const validFindings = vForm.findings.filter((f) => f.deskripsi.trim());
    if (!validFindings.length) {
      window.alert('Isi minimal satu deskripsi temuan sebelum menyimpan kunjungan.');
      return;
    }
    const summary = validFindings.map((f, i) => `${i + 1}. ${f.komponen}: ${f.deskripsi.trim()}`).join(' | ');
    const followUp = validFindings.map((f) => f.tindak_lanjut.trim()).filter(Boolean).join(' | ');
    const rec: VisitRecord = {
      id: buildUid('VST'),
      kode_wilayah: visitUnit.kode_wilayah,
      unit_id: visitUnit.id,
      tipe_rumah: visitUnit.tipe_rumah,
      nomor_rumah: visitUnit.nomor_rumah,
      temuan_json: JSON.stringify(validFindings),
      tanggal_kunjungan: vForm.tanggal_kunjungan,
      pic_visitor: vForm.pic_visitor.trim() || user?.nama_lengkap || 'HR Ops',
      ringkasan_temuan: summary,
      tindak_lanjut: followUp,
      status: validFindings.some((f) => f.prioritas === 'Tinggi' || f.kondisi === 'Rusak Berat') ? 'Tindak Lanjut' : 'Selesai',
      is_trial: false,
      trial_batch_id: '',
    };
    queueUpsert('visits', rec, `Visit ${rec.kode_wilayah} · ${rec.nomor_rumah}`, `${validFindings.length} temuan · ${rec.tanggal_kunjungan}`);
    resetVisit();
  };

  const ticketLines = (value?: string) => {
    try { const parsed = JSON.parse(value || '[]'); return Array.isArray(parsed) ? parsed as Array<Record<string, unknown>> : []; }
    catch { return []; }
  };

  const ticketWorkflowStatus = (ticket: RepairRequestRecord) => ticket.workflow_status || (ticket.status === 'Selesai' ? 'APPROVED' : 'LEGACY');
  const workflowLabel = (status: string) => ({
    PENDING_KTU: 'Menunggu KTU', PENDING_HRPA: 'Menunggu HRPA', PENDING_HROPS: 'Menunggu HROPS',
    REVISION_KTU: 'Revisi KTU', APPROVED: 'Disetujui HROPS', REJECTED: 'Ditolak', LEGACY: 'Tiket Lama'
  }[status] || status);
  const workflowTone = (status: string) => status === 'APPROVED' ? 'emerald' : status === 'REJECTED' ? 'rose' : status === 'LEGACY' ? 'slate' : 'amber';
  const canReviewTicket = (ticket: RepairRequestRecord) => {
    const status = ticketWorkflowStatus(ticket);
    if (user?.role === 'KTU') return status === 'PENDING_KTU' || status === 'REVISION_KTU';
    if (user?.role === 'HRPA') return status === 'PENDING_HRPA';
    if (user?.role === 'HROPS') return status === 'PENDING_HROPS';
    return false;
  };

  const openTicket = (ticket: RepairRequestRecord) => {
    setSelectedTicket(ticket);
    setTicketNote('');
    setTicketDecision(user?.role === 'HROPS' ? 'APPROVE' : 'SUBMIT');
  };

  const decideTicket = async (decision: 'SUBMIT' | 'REVISION' | 'REJECT' | 'APPROVE') => {
    if (!selectedTicket || !session?.token) {
      window.alert('Sesi cloud tidak ditemukan. Silakan login kembali.');
      return;
    }
    if ((decision === 'REVISION' || decision === 'REJECT') && !ticketNote.trim()) {
      window.alert('Catatan wajib diisi untuk revisi atau penolakan.');
      return;
    }
    const confirmText = decision === 'REJECT' ? 'Tolak tiket ini secara permanen?' : decision === 'APPROVE' ? 'Setujui tiket dan terapkan perubahan ke data Inventaris/Kelayakan?' : decision === 'REVISION' ? 'Kembalikan tiket kepada KTU untuk revisi?' : 'Kirim tiket ke tahap persetujuan berikutnya?';
    if (!window.confirm(confirmText)) return;
    setTicketBusy(true);
    try {
      const result = await reviewQrTicketGas(session.token, selectedTicket.id, decision, ticketNote.trim());
      if (!result.ok) {
        window.alert(result.error || 'Keputusan tiket gagal disimpan.');
        return;
      }
      await refreshFromCloud();
      setSelectedTicket(null);
      setTicketNote('');
    } catch (error) {
      window.alert(error instanceof Error ? error.message : String(error));
    } finally {
      setTicketBusy(false);
    }
  };


  const visitCols: TableColumn<VisitRecord>[] = [
    { key: 'unit', label: 'Unit Rumah', mobileRole: 'title', render: (v) => <span className="font-extrabold">{v.kode_wilayah} · {v.tipe_rumah || '-'} · {v.nomor_rumah || 'Belum ditautkan'}</span> },
    { key: 'tgl', label: 'Tanggal & PIC', mobileRole: 'subtitle', render: (v) => `${fmtDateId(v.tanggal_kunjungan)} · ${v.pic_visitor}` },
    { key: 'st', label: 'Status', mobileRole: 'badge', render: (v) => <StatusBadge variant={v.status === 'Selesai' ? 'emerald' : 'amber'}>{v.status}</StatusBadge> },
    { key: 'temuan', label: 'Temuan Utama', mobileRole: 'detail', render: (v) => v.ringkasan_temuan },
    { key: 'tl', label: 'Tindak Lanjut', mobileRole: 'detail', render: (v) => v.tindak_lanjut },
  ];

  const budgetCols: TableColumn<BudgetRecord>[] = [
    { key: 'wil', label: 'Wilayah', mobileRole: 'title', render: (b) => <span className="font-extrabold">{b.kode_wilayah}</span> },
    { key: 'kat', label: 'Kategori', mobileRole: 'subtitle', render: (b) => `${b.kategori} · Tahun ${b.tahun}` },
    { key: 'st', label: 'Status', mobileRole: 'badge', render: (b) => <StatusBadge variant={b.status === 'Realisasi' ? 'emerald' : 'sky'}>{b.status}</StatusBadge> },
    { key: 'nom', label: 'Nominal', mobileRole: 'metric', align: 'right', render: (b) => <span className="font-bold">{fmtRp(b.nominal)}</span> },
    { key: 'ket', label: 'Keterangan', mobileRole: 'detail', render: (b) => b.keterangan },
  ];

  const repairCols: TableColumn<RepairRequestRecord>[] = [
    { key: 'unit', label: 'Unit', mobileRole: 'title', render: (r) => <span className="font-bold">{r.kode_wilayah} · {r.nomor_rumah}</span> },
    { key: 'kat', label: 'Kategori / Pelapor', mobileRole: 'subtitle', render: (r) => `${r.kategori} · ${r.pelapor}` },
    { key: 'st', label: 'Status', mobileRole: 'badge', render: (r) => <StatusBadge variant={r.status === 'Selesai' ? 'emerald' : r.status === 'Baru' ? 'rose' : 'amber'}>{r.status}</StatusBadge> },
    { key: 'prio', label: 'Prioritas', mobileRole: 'metric', render: (r) => r.prioritas },
    { key: 'desk', label: 'Deskripsi', mobileRole: 'detail', render: (r) => r.deskripsi },
  ];

  const visitStepTitle = visitStep === 'region' ? 'Pilih Wilayah' : visitStep === 'type' ? `Wilayah ${visitWilayah} · Pilih Tipe Rumah` : visitStep === 'unit' ? `Wilayah ${visitWilayah} · Tipe ${visitType}` : `Catat Temuan · ${visitUnit?.nomor_rumah || ''}`;

  return (
    <div className="flex flex-col gap-4">
      <div className="inline-flex flex-wrap rounded-2xl p-1 glass-panel gap-1 self-start">
        {canViewVisits && <button type="button" onClick={() => setTab('visits')} className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 ${tab === 'visits' ? 'bg-emerald-600 text-white' : 'text-slate-600 dark:text-slate-300'}`}>
          <CalendarClock className="w-3.5 h-3.5" /> Visit HR Ops
        </button>}
        {canViewBudget && <button type="button" onClick={() => setTab('budget')} className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 ${tab === 'budget' ? 'bg-emerald-600 text-white' : 'text-slate-600 dark:text-slate-300'}`}>
          <Wallet className="w-3.5 h-3.5" /> Monitoring Budget
        </button>}
        <button type="button" onClick={() => setTab('repairs')} className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 ${tab === 'repairs' ? 'bg-emerald-600 text-white' : 'text-slate-600 dark:text-slate-300'}`}>
          <Wrench className="w-3.5 h-3.5" /> Tiket QR ({repairs.length})
        </button>
      </div>

      {tab === 'visits' && canViewVisits && (
        <>
          <GlassCard className="!p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">Riwayat Kunjungan HR Ops</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">Belum tercatat visit ({unvisitedWilayah.length}): <b>{unvisitedWilayah.join(', ') || 'Semua wilayah sudah dikunjungi'}</b></p>
            </div>
            {canEdit && <button type="button" onClick={openVisit} className="btn-primary text-xs shrink-0"><Plus className="w-4 h-4" /> Catat Visit</button>}
          </GlassCard>
          <ResponsiveTable data={visits} columns={visitCols} keyExtractor={(v) => v.id} isTrialRow={(v) => v.is_trial} />
        </>
      )}

      {tab === 'budget' && canViewBudget && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <GlassCard>
              <div className="text-xs font-semibold text-slate-500">Total Anggaran Tercatat</div>
              <div className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1">{fmtRp(budgets.reduce((a, b) => a + b.nominal, 0))}</div>
              <div className="text-xs text-slate-500 mt-1">Total seluruh transaksi anggaran yang tersedia.</div>
            </GlassCard>
            <GlassCard>
              <div className="text-xs font-semibold text-slate-500">Jumlah Transaksi</div>
              <div className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1">{budgets.length.toLocaleString('id-ID')}</div>
              <div className="text-xs text-slate-500 mt-1">Transaksi yang dapat diakses akun Anda.</div>
            </GlassCard>
          </div>
          <ResponsiveTable data={budgets} columns={budgetCols} keyExtractor={(b) => b.id} isTrialRow={(b) => b.is_trial} />
        </>
      )}

      {tab === 'repairs' && (
        <div className="flex flex-col gap-3">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {[
              ['Menunggu KTU', repairs.filter((r) => ticketWorkflowStatus(r) === 'PENDING_KTU' || ticketWorkflowStatus(r) === 'REVISION_KTU').length],
              ['Menunggu HRPA', repairs.filter((r) => ticketWorkflowStatus(r) === 'PENDING_HRPA').length],
              ['Menunggu HROPS', repairs.filter((r) => ticketWorkflowStatus(r) === 'PENDING_HROPS').length],
              ['Selesai / Ditolak', repairs.filter((r) => ['APPROVED', 'REJECTED'].includes(ticketWorkflowStatus(r))).length],
            ].map(([label, value]) => <GlassCard key={String(label)} className="!p-3"><div className="text-[10px] text-slate-500">{label}</div><div className="text-xl font-extrabold mt-1">{value}</div></GlassCard>)}
          </div>
          {repairs.length ? repairs.slice().sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || ''))).map((ticket) => {
            const status = ticketWorkflowStatus(ticket);
            return <GlassCard key={ticket.id} className="!p-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2"><span className="text-sm font-extrabold">{ticket.kode_wilayah} · {ticket.nomor_rumah}</span><StatusBadge variant={workflowTone(status) as 'emerald' | 'rose' | 'amber' | 'slate'}>{workflowLabel(status)}</StatusBadge></div>
                  <div className="mt-1 text-xs text-slate-600 dark:text-slate-300">{ticket.pelapor} · {ticket.reporter_position || 'Jabatan belum tersedia'} · {ticket.kategori}</div>
                  <div className="mt-1 text-[10px] text-slate-500">{ticket.id} · {fmtDateId(String(ticket.created_at || '').slice(0, 10))} · Prioritas {ticket.prioritas}</div>
                  <p className="mt-2 text-xs text-slate-500 line-clamp-2">{ticket.deskripsi}</p>
                  {ticket.revision_note && <div className="mt-2 rounded-lg bg-sky-500/10 p-2 text-[11px] text-sky-700 dark:text-sky-300">Catatan revisi: {ticket.revision_note}</div>}
                </div>
                <div className="flex gap-2 shrink-0"><button type="button" className="btn-ghost text-xs" onClick={() => openTicket(ticket)}><Eye className="w-3.5 h-3.5"/> Buka Tiket</button>{canReviewTicket(ticket) && <button type="button" className="btn-primary text-xs" onClick={() => openTicket(ticket)}>Review</button>}</div>
              </div>
            </GlassCard>;
          }) : <EmptyState icon={<Wrench />} title="Belum ada tiket QR" description="Pengajuan penghuni akan muncul di sini setelah berhasil dikirim." />}
        </div>
      )}

      <Modal open={Boolean(selectedTicket)} onClose={() => setSelectedTicket(null)} title={selectedTicket ? `Tiket ${selectedTicket.id}` : 'Detail Tiket QR'} subtitle={selectedTicket ? `${selectedTicket.kode_wilayah} · ${selectedTicket.nomor_rumah}` : ''} maxWidthClass="max-w-4xl">
        {selectedTicket && (() => {
          const ticket = selectedTicket;
          const status = ticketWorkflowStatus(ticket);
          const invLines = ticketLines(ticket.inventory_items_json);
          const kelLines = ticketLines(ticket.kelayakan_items_json);
          const showSystemIdentity = user?.role === 'HRPA' || user?.role === 'HROPS' || isAdmin;
          const renderLines = (title: string, lines: Array<Record<string, unknown>>) => <section className="rounded-xl border border-slate-200 dark:border-slate-700 p-3"><h4 className="text-xs font-extrabold mb-2">{title}</h4>{lines.length ? <div className="flex flex-col gap-2">{lines.map((line, index) => {
            const actionType = String(line.action_type || 'PERBAIKAN').toUpperCase();
            const reviewWarnings = Array.isArray(line.review_warnings) ? line.review_warnings.map(String) : [];
            return <div key={`${String(line.item_id)}-${index}`} className="rounded-lg bg-slate-50 dark:bg-slate-900/60 p-3">
              <div className="flex flex-wrap items-center gap-2"><div className="text-xs font-bold">{String(line.item_name || '-')}</div><span className={`rounded-full px-2 py-0.5 text-[9px] font-extrabold ${actionType === 'PENGADAAN' ? 'bg-sky-500/10 text-sky-600' : 'bg-amber-500/10 text-amber-600'}`}>{actionType === 'PENGADAAN' ? 'PENGADAAN' : 'PERBAIKAN'}</span></div>
              {actionType === 'PENGADAAN' ? <div className="mt-1 text-[11px] font-bold text-sky-600">Qty Penambahan: +{String(line.qty_pengadaan ?? 0)}</div> : <div className="mt-1 grid grid-cols-3 gap-2 text-[10px]"><span className="text-emerald-600">Tetap Baik: {String(line.qty_baik ?? 0)}</span><span className="text-amber-600">Rusak Ringan: {String(line.qty_rusak_ringan ?? 0)}</span><span className="text-rose-600">Rusak Berat: {String(line.qty_rusak_berat ?? 0)}</span></div>}
              <div className="mt-1 text-[10px] text-slate-500">Prioritas {String(line.prioritas || '-')} · {String(line.keterangan || '-')}</div>
              {showSystemIdentity && reviewWarnings.length > 0 && <div className="mt-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-2"><div className="mb-1 text-[10px] font-extrabold text-amber-700 dark:text-amber-300">Catatan pemeriksaan HRPA / HROPS</div><ul className="list-disc pl-4 text-[10px] text-amber-800 dark:text-amber-200">{reviewWarnings.map((warning, warningIndex) => <li key={warningIndex}>{warning}</li>)}</ul><div className="mt-1 text-[9px] text-amber-700/80 dark:text-amber-300/80">Standar sistem: {String(line.system_qty ?? '-')} · Batas/kondisi tercatat saat pengajuan: {String(line.available_qty ?? '-')}</div></div>}
              {line.foto_url ? <a href={String(line.foto_url)} target="_blank" rel="noreferrer" className="mt-2 inline-block text-[10px] font-bold text-emerald-600 underline">Lihat Foto Lampiran</a> : <span className="mt-2 inline-block text-[10px] font-semibold text-rose-500">Foto lampiran tidak tersedia</span>}
            </div>;
          })}</div> : <p className="text-xs text-slate-500">Tidak ada laporan pada bagian ini.</p>}</section>;
          return <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2"><div className="text-sm font-extrabold">{ticket.kode_wilayah} · {ticket.nomor_rumah} · {ticket.kategori}</div><StatusBadge variant={workflowTone(status) as 'emerald' | 'rose' | 'amber' | 'slate'}>{workflowLabel(status)}</StatusBadge></div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <section className="rounded-xl border border-slate-200 dark:border-slate-700 p-3"><h4 className="text-xs font-extrabold mb-2">Tahap 1 · Verifikasi Penghuni</h4><div className="flex items-center gap-3"><UserRound className="w-9 h-9 rounded-xl bg-slate-100 p-2 text-slate-500"/><div><div className="text-xs font-bold">{ticket.pelapor}</div><div className="text-[11px] text-slate-500">{ticket.reporter_position || '-'}</div></div></div>{ticket.selfie_url && <a href={ticket.selfie_url} target="_blank" rel="noreferrer" className="mt-2 block text-[11px] text-emerald-600 underline">Lihat Foto Selfie</a>}{showSystemIdentity && <div className="mt-3 rounded-lg bg-sky-500/10 p-3 text-xs"><div className="font-bold text-sky-700 dark:text-sky-300">Data penghuni terdaftar dari sistem</div><div className="mt-1">Nama: <b>{ticket.registered_name || 'Tidak ditemukan'}</b></div><div>NIK / ID: <b>{ticket.registered_nik || '-'}</b></div><div>Jabatan: <b>{ticket.registered_position || '-'}</b></div><div className="mt-1 font-bold">Kecocokan: {ticket.identity_match || 'Tidak diketahui'}</div></div>}</section>
              <section className="rounded-xl border border-slate-200 dark:border-slate-700 p-3"><h4 className="text-xs font-extrabold mb-2">Riwayat Persetujuan</h4>{(['KTU', 'HRPA', 'HROPS'] as const).map((role) => { const prefix = role.toLowerCase(); const action = ticket[`${prefix}_action` as keyof RepairRequestRecord]; const name = ticket[`${prefix}_name` as keyof RepairRequestRecord]; const note = ticket[`${prefix}_note` as keyof RepairRequestRecord]; const at = ticket[`${prefix}_at` as keyof RepairRequestRecord]; return <div key={role} className="border-b last:border-0 border-slate-100 dark:border-slate-800 py-2"><div className="text-[11px] font-bold">{role} · {String(action || 'Belum diproses')}</div>{name ? <div className="text-[10px] text-slate-500">{String(name)} · {String(at || '')}</div> : null}{note ? <div className="text-[10px] text-slate-500">{String(note)}</div> : null}</div>; })}</section>
            </div>
            {renderLines('Tahap 2 · Inventaris', invLines)}
            {renderLines('Tahap 2 · Kelayakan', kelLines)}
            {canReviewTicket(ticket) && <div className="rounded-xl border border-emerald-500/20 p-3 flex flex-col gap-3"><div className="text-xs font-extrabold">Keputusan {user?.role}</div>
              <div><label className="mb-1 block text-[11px] font-semibold">Pilih Keputusan</label><select className="input-glass" value={ticketDecision} onChange={(e) => setTicketDecision(e.target.value as typeof ticketDecision)}>
                {user?.role === 'KTU' && <><option value="SUBMIT">Ajukan ke HRPA</option><option value="REJECT">Tolak</option></>}
                {user?.role === 'HRPA' && <><option value="SUBMIT">Ajukan ke HROPS</option><option value="REVISION">Revisi — Kembalikan ke KTU</option><option value="REJECT">Tolak</option></>}
                {user?.role === 'HROPS' && <><option value="APPROVE">Setujui</option><option value="REVISION">Revisi — Kembalikan ke KTU</option><option value="REJECT">Tolak</option></>}
              </select></div>
              <textarea className="input-glass" rows={2} placeholder="Catatan reviewer (wajib untuk revisi atau tolak)..." value={ticketNote} onChange={(e) => setTicketNote(e.target.value)} />
              <div className="flex justify-end"><button type="button" disabled={ticketBusy} onClick={() => void decideTicket(ticketDecision)} className={`text-xs ${ticketDecision === 'REJECT' ? 'btn-ghost !text-rose-600' : ticketDecision === 'REVISION' ? 'btn-ghost !text-sky-600' : 'btn-primary'}`}>
                {ticketBusy ? <Loader2 className="w-4 h-4 animate-spin"/> : ticketDecision === 'REJECT' ? <Ban className="w-4 h-4"/> : ticketDecision === 'REVISION' ? <RotateCcw className="w-4 h-4"/> : <CheckCircle2 className="w-4 h-4"/>}
                {ticketDecision === 'SUBMIT' ? (user?.role === 'KTU' ? 'Ajukan ke HRPA' : 'Ajukan ke HROPS') : ticketDecision === 'APPROVE' ? 'Setujui Tiket' : ticketDecision === 'REVISION' ? 'Kirim Revisi ke KTU' : 'Tolak Tiket'}
              </button></div>
            </div>}
            {!canReviewTicket(ticket) && <p className="text-[11px] text-slate-500">Tiket ini sedang berada di luar giliran review akun Anda atau sudah final.</p>}
          </div>;
        })()}
      </Modal>

      <Modal open={visitModal} onClose={resetVisit} title="Catat Kunjungan Rumah" subtitle="Pilih unit rumah terlebih dahulu, kemudian masukkan satu atau beberapa temuan." maxWidthClass="max-w-3xl">
        <div className="mb-4 flex flex-wrap items-center gap-1 text-[11px] text-slate-500">
          <span className={visitStep === 'region' ? 'font-bold text-emerald-600' : ''}>Wilayah</span>
          <ChevronRight className="h-3 w-3" />
          <span className={visitStep === 'type' ? 'font-bold text-emerald-600' : ''}>Tipe Rumah</span>
          <ChevronRight className="h-3 w-3" />
          <span className={visitStep === 'unit' ? 'font-bold text-emerald-600' : ''}>Nomor Rumah</span>
          <ChevronRight className="h-3 w-3" />
          <span className={visitStep === 'form' ? 'font-bold text-emerald-600' : ''}>Temuan</span>
        </div>

        {visitStep !== 'region' && (
          <button type="button" onClick={() => {
            if (visitStep === 'form') setVisitStep('unit');
            else if (visitStep === 'unit') setVisitStep('type');
            else if (visitStep === 'type') { setVisitStep('region'); setVisitWilayah(null); setVisitType(null); }
          }} className="mb-3 inline-flex items-center gap-1 text-xs font-semibold text-emerald-600"><ArrowLeft className="h-3.5 w-3.5"/> Kembali</button>
        )}

        {visitStep === 'region' && (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
            {accessibleWilayah.map((w) => {
              const total = db.units.filter((u) => u.kode_wilayah === w.kode_wilayah && (showTrial || !u.is_trial)).length;
              return <button key={w.id} type="button" onClick={() => { setVisitWilayah(w.kode_wilayah); setVisitStep('type'); }} className="rounded-xl border border-slate-200 bg-white p-3 text-left transition hover:border-emerald-400 hover:shadow-sm dark:border-slate-700 dark:bg-slate-800/60">
                <MapPin className="mb-2 h-4 w-4 text-emerald-600"/><div className="text-base font-extrabold">{w.kode_wilayah}</div><div className="mt-1 text-[10px] text-slate-500">{total} unit rumah</div>
              </button>;
            })}
            {accessibleWilayah.length === 0 && <div className="col-span-full"><EmptyState icon={<MapPin/>} title="Tidak ada wilayah" description="Akun ini belum memiliki akses wilayah."/></div>}
          </div>
        )}

        {visitStep === 'type' && (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {HOUSE_TYPES.map((t) => {
              const count = regionUnits.filter((u) => u.tipe_rumah === t).length;
              return <button key={t} type="button" onClick={() => { setVisitType(t); setVisitStep('unit'); }} className="rounded-xl border border-slate-200 bg-white p-4 text-left transition hover:border-emerald-400 dark:border-slate-700 dark:bg-slate-800/60">
                <House className="mb-2 h-5 w-5 text-emerald-600"/><div className="font-extrabold">Tipe {t}</div><div className="mt-1 text-[10px] text-slate-500">{count} unit</div>
              </button>;
            })}
          </div>
        )}

        {visitStep === 'unit' && (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {typeUnits.map((u) => <button key={u.id} type="button" onClick={() => { setVisitUnit(u); setVisitStep('form'); }} className="rounded-xl border border-slate-200 bg-white p-4 text-left transition hover:border-emerald-400 dark:border-slate-700 dark:bg-slate-800/60"><div className="text-[10px] font-bold uppercase text-emerald-600">{u.tipe_rumah}</div><div className="mt-1 text-lg font-extrabold">{u.nomor_rumah}</div><div className="mt-1 text-[10px] text-slate-500">{u.status_unit}</div></button>)}
            {typeUnits.length === 0 && <div className="col-span-full"><EmptyState icon={<House/>} title="Belum ada unit rumah" description={`Belum ada unit tipe ${visitType} di wilayah ${visitWilayah}. Tambahkan unit terlebih dahulu pada Unit Wilayah Housing.`}/></div>}
          </div>
        )}

        {visitStep === 'form' && visitUnit && (
          <form onSubmit={saveVisit} className="flex flex-col gap-4">
            <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-3">
              <div className="text-[10px] font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">Unit terpilih</div>
              <div className="mt-1 text-base font-extrabold">{visitUnit.kode_wilayah} · {visitUnit.tipe_rumah} · {visitUnit.nomor_rumah}</div>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div><label className="mb-1 block text-xs font-semibold">Tanggal Kunjungan</label><input type="date" className="input-glass" value={vForm.tanggal_kunjungan} onChange={(e) => setVForm({ ...vForm, tanggal_kunjungan: e.target.value })} required/></div>
              <div><label className="mb-1 block text-xs font-semibold">PIC Visitor</label><input className="input-glass" value={vForm.pic_visitor} onChange={(e) => setVForm({ ...vForm, pic_visitor: e.target.value })} placeholder="Nama petugas"/></div>
            </div>
            <div className="flex items-center justify-between gap-2"><div><h4 className="text-sm font-bold">Temuan Kunjungan</h4><p className="text-[11px] text-slate-500">Satu kunjungan dapat memiliki beberapa temuan.</p></div><button type="button" onClick={() => setVForm((prev) => ({ ...prev, findings: [...prev.findings, emptyFinding()] }))} className="btn-ghost text-xs"><Plus className="h-3.5 w-3.5"/> Tambah Temuan</button></div>
            {vForm.findings.map((finding, index) => <div key={index} className="rounded-xl border border-slate-200 p-3 dark:border-slate-700">
              <div className="mb-3 flex items-center justify-between"><div className="text-xs font-extrabold">Temuan {index + 1}</div>{vForm.findings.length > 1 && <button type="button" onClick={() => setVForm((prev) => ({ ...prev, findings: prev.findings.filter((_, i) => i !== index) }))} className="text-slate-400 hover:text-rose-500" aria-label="Hapus temuan"><X className="h-4 w-4"/></button>}</div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div><label className="mb-1 block text-[11px] font-semibold">Komponen</label><select className="input-glass" value={finding.komponen} onChange={(e) => updateFinding(index, { komponen: e.target.value })}>{['Atap','Plafon','Dinding','Lantai','Pintu dan Jendela','Instalasi Listrik','Air dan Plumbing','Sanitasi','AC dan Ventilasi','Lainnya'].map((x) => <option key={x}>{x}</option>)}</select></div>
                <div><label className="mb-1 block text-[11px] font-semibold">Kondisi</label><select className="input-glass" value={finding.kondisi} onChange={(e) => updateFinding(index, { kondisi: e.target.value as VisitFinding['kondisi'] })}>{['Baik','Rusak Ringan','Rusak Sedang','Rusak Berat'].map((x) => <option key={x}>{x}</option>)}</select></div>
                <div><label className="mb-1 block text-[11px] font-semibold">Prioritas</label><select className="input-glass" value={finding.prioritas} onChange={(e) => updateFinding(index, { prioritas: e.target.value as VisitFinding['prioritas'] })}>{['Rendah','Sedang','Tinggi'].map((x) => <option key={x}>{x}</option>)}</select></div>
              </div>
              <div className="mt-3"><label className="mb-1 block text-[11px] font-semibold">Deskripsi Temuan</label><textarea rows={2} className="input-glass" value={finding.deskripsi} onChange={(e) => updateFinding(index, { deskripsi: e.target.value })} placeholder="Jelaskan kondisi yang ditemukan..." required={index === 0}/></div>
              <div className="mt-3"><label className="mb-1 block text-[11px] font-semibold">Rekomendasi / Tindak Lanjut</label><textarea rows={2} className="input-glass" value={finding.tindak_lanjut} onChange={(e) => updateFinding(index, { tindak_lanjut: e.target.value })} placeholder="Tuliskan tindakan yang disarankan..."/></div>
            </div>)}
            <div className="flex flex-wrap justify-end gap-2 border-t border-slate-200 pt-3 dark:border-slate-700"><button type="button" onClick={resetVisit} className="btn-ghost text-xs">Batal</button><button type="submit" className="btn-primary text-xs"><ClipboardList className="h-4 w-4"/> Simpan Kunjungan</button></div>
          </form>
        )}
      </Modal>
    </div>
  );
};
