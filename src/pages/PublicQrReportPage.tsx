import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft, Camera, CheckCircle2, ChevronLeft, ChevronRight, ClipboardList,
  Home, Image as ImageIcon, Loader2, Plus, Send, ShieldCheck, Trash2
} from 'lucide-react';
import {
  fetchPublicQrDataGas,
  PublicQrMasterItem,
  PublicQrReportLinePayload,
  submitPublicQrTicketGas,
} from '../services/gasApi';
import { UnitRecord } from '../types/housing';

type ReportKind = 'INVENTARIS' | 'KELAYAKAN';
type ConditionKey = 'qty_baik' | 'qty_rusak_ringan' | 'qty_rusak_berat';
type LineForm = {
  key: string;
  item_id: string;
  qty_baik: number;
  qty_rusak_ringan: number;
  qty_rusak_berat: number;
  prioritas: 'Rendah' | 'Sedang' | 'Tinggi';
  keterangan: string;
  photoBase64: string;
  photoMimeType: string;
};

const emptyLine = (): LineForm => ({
  key: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
  item_id: '', qty_baik: 0, qty_rusak_ringan: 0, qty_rusak_berat: 0,
  prioritas: 'Sedang', keterangan: '', photoBase64: '', photoMimeType: 'image/jpeg',
});

const lineQty = (line: LineForm) => line.qty_baik + line.qty_rusak_ringan + line.qty_rusak_berat;
const humanStatus = (status: string) => status === 'PENDING_KTU' ? 'Menunggu KTU' : status;

export const PublicQrReportPage: React.FC<{
  qrCode: string;
  onExit: () => void;
}> = ({ qrCode, onExit }) => {
  const [unit, setUnit] = useState<Partial<UnitRecord> | null>(null);
  const [inventory, setInventory] = useState<PublicQrMasterItem[]>([]);
  const [eligibility, setEligibility] = useState<PublicQrMasterItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [ticketId, setTicketId] = useState('');
  const [step, setStep] = useState<1 | 2>(1);
  const [reporterName, setReporterName] = useState('');
  const [reporterPosition, setReporterPosition] = useState('');
  const [selfie, setSelfie] = useState('');
  const [inventoryLines, setInventoryLines] = useState<LineForm[]>([emptyLine()]);
  const [eligibilityLines, setEligibilityLines] = useState<LineForm[]>([emptyLine()]);
  const [error, setError] = useState('');
  const [cameraError, setCameraError] = useState('');
  const [cameraOpen, setCameraOpen] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const inventoryById = useMemo(() => new Map(inventory.map((item) => [item.id, item])), [inventory]);
  const eligibilityById = useMemo(() => new Map(eligibility.map((item) => [item.id, item])), [eligibility]);

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setCameraOpen(false);
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchPublicQrDataGas(qrCode).then((response) => {
      if (!active) return;
      if (response.ok && response.unit) {
        setUnit(response.unit as Partial<UnitRecord>);
        setInventory(response.inventory || []);
        setEligibility(response.eligibility || []);
      } else {
        setUnit(null);
        setError(response.error || 'Data unit tidak dapat dimuat.');
      }
      setLoading(false);
    }).catch((reason) => {
      if (!active) return;
      setError(reason instanceof Error ? reason.message : String(reason));
      setLoading(false);
    });
    return () => { active = false; };
  }, [qrCode]);

  useEffect(() => () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
  }, []);

  const startCamera = async () => {
    setCameraError('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Kamera tidak tersedia. Buka portal melalui HTTPS atau localhost yang aman, lalu izinkan akses kamera.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false });
      streamRef.current = stream;
      setCameraOpen(true);
      window.setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play().catch(() => undefined);
        }
      }, 60);
    } catch (reason) {
      setCameraError(reason instanceof Error ? `Tidak dapat membuka kamera: ${reason.message}` : 'Tidak dapat membuka kamera. Periksa izin browser.');
    }
  };

  const captureSelfie = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) {
      setCameraError('Kamera belum siap. Coba kembali.');
      return;
    }
    const canvas = document.createElement('canvas');
    const scale = Math.min(1, 1280 / video.videoWidth);
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    const context = canvas.getContext('2d');
    if (!context) {
      setCameraError('Tidak dapat memproses foto kamera.');
      return;
    }
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    setSelfie(canvas.toDataURL('image/jpeg', 0.84));
    stopCamera();
  };

  const readAttachment = (file: File, callback: (base64: string, mime: string) => void) => {
    if (!file.type.startsWith('image/')) {
      setError('Lampiran harus berupa file gambar.');
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setError('Ukuran foto maksimal 8 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => callback(String(reader.result || ''), file.type || 'image/jpeg');
    reader.onerror = () => setError('Foto tidak dapat dibaca. Coba pilih kembali.');
    reader.readAsDataURL(file);
  };

  const setLine = (kind: ReportKind, key: string, patch: Partial<LineForm>) => {
    const updater = (previous: LineForm[]) => previous.map((line) => line.key === key ? { ...line, ...patch } : line);
    if (kind === 'INVENTARIS') setInventoryLines(updater);
    else setEligibilityLines(updater);
  };

  const removeLine = (kind: ReportKind, key: string) => {
    if (kind === 'INVENTARIS') setInventoryLines((previous) => previous.length > 1 ? previous.filter((line) => line.key !== key) : [emptyLine()]);
    else setEligibilityLines((previous) => previous.length > 1 ? previous.filter((line) => line.key !== key) : [emptyLine()]);
  };

  const remainingForLine = (kind: ReportKind, line: LineForm) => {
    const item = (kind === 'INVENTARIS' ? inventoryById : eligibilityById).get(line.item_id);
    if (!item) return 0;
    const lines = kind === 'INVENTARIS' ? inventoryLines : eligibilityLines;
    const otherAllocated = lines.filter((other) => other.key !== line.key && other.item_id === line.item_id).reduce((sum, other) => sum + lineQty(other), 0);
    return Math.max(0, item.available_qty - otherAllocated);
  };

  const validateLines = (kind: ReportKind, lines: LineForm[], items: PublicQrMasterItem[]) => {
    const byId = new Map(items.map((item) => [item.id, item]));
    const grouped: Record<string, number> = {};
    for (const line of lines) {
      const count = lineQty(line);
      if (!line.item_id && count > 0) return `Pilih nama item ${kind.toLowerCase()} terlebih dahulu.`;
      if (!line.item_id || count === 0) continue;
      const item = byId.get(line.item_id);
      if (!item) return 'Item laporan tidak ditemukan pada data sistem.';
      grouped[line.item_id] = (grouped[line.item_id] || 0) + count;
      if (grouped[line.item_id] > item.available_qty) {
        return `${item.name}: jumlah yang dilaporkan melebihi sisa ${item.available_qty} ${item.satuan || 'unit'}.`;
      }
      if (count > 0 && !line.keterangan.trim()) return `Keterangan untuk ${item.name} wajib diisi.`;
    }
    return '';
  };

  const toPayload = (kind: ReportKind, lines: LineForm[], items: PublicQrMasterItem[]): PublicQrReportLinePayload[] => {
    const itemMap = new Map(items.map((item) => [item.id, item]));
    return lines.filter((line) => line.item_id && lineQty(line) > 0).map((line) => ({
      item_id: line.item_id,
      item_name: itemMap.get(line.item_id)?.name || '',
      item_kind: kind,
      qty_baik: line.qty_baik,
      qty_rusak_ringan: line.qty_rusak_ringan,
      qty_rusak_berat: line.qty_rusak_berat,
      prioritas: line.prioritas,
      keterangan: line.keterangan.trim(),
      photoBase64: line.photoBase64 || undefined,
      photoMimeType: line.photoMimeType || 'image/jpeg',
    }));
  };

  const continueToStepTwo = (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    if (!reporterName.trim() || !reporterPosition.trim() || !selfie) {
      setError('Nama, jabatan, dan foto selfie kamera wajib dilengkapi sebelum melanjutkan.');
      return;
    }
    setStep(2);
  };

  const submitTicket = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    if (!unit) return;
    const invError = validateLines('INVENTARIS', inventoryLines, inventory);
    const kelError = validateLines('KELAYAKAN', eligibilityLines, eligibility);
    if (invError || kelError) {
      setError(invError || kelError);
      return;
    }
    const invPayload = toPayload('INVENTARIS', inventoryLines, inventory);
    const kelPayload = toPayload('KELAYAKAN', eligibilityLines, eligibility);
    if (!invPayload.length && !kelPayload.length) {
      setError('Isi minimal satu laporan Inventaris atau Kelayakan.');
      return;
    }

    setSubmitting(true);
    try {
      const response = await submitPublicQrTicketGas({
        qr: qrCode,
        reporter_name: reporterName.trim(),
        reporter_position: reporterPosition.trim(),
        selfieBase64: selfie,
        selfieMimeType: 'image/jpeg',
        inventory_items: invPayload,
        kelayakan_items: kelPayload,
      });
      if (!response.ok) {
        setError(response.error || 'Tiket QR gagal dikirim.');
        return;
      }
      setTicketId(String(response.ticket?.id || ''));
      setDone(true);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setSubmitting(false);
    }
  };

  const renderReportLines = (kind: ReportKind, title: string, items: PublicQrMasterItem[], lines: LineForm[]) => (
    <section className="rounded-2xl border border-slate-200 dark:border-slate-700 p-3 sm:p-4 flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">{title}</h3>
          <p className="text-[11px] text-slate-500">Item dan jumlah standar diambil dari database rumah.</p>
        </div>
        <button type="button" onClick={() => kind === 'INVENTARIS' ? setInventoryLines((prev) => [...prev, emptyLine()]) : setEligibilityLines((prev) => [...prev, emptyLine()])} className="btn-ghost !px-2.5 !py-1.5 text-xs shrink-0">
          <Plus className="w-3.5 h-3.5" /> Item
        </button>
      </div>
      {lines.map((line, index) => {
        const item = (kind === 'INVENTARIS' ? inventoryById : eligibilityById).get(line.item_id);
        const remaining = remainingForLine(kind, line);
        const total = lineQty(line);
        const updateCount = (field: ConditionKey, raw: string) => {
          const numeric = Math.max(0, Math.floor(Number(raw) || 0));
          const current = lineQty(line) - line[field];
          const next = Math.min(numeric, Math.max(0, remaining - current));
          setLine(kind, line.key, { [field]: next } as Partial<LineForm>);
        };
        return (
          <div key={line.key} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-700 dark:bg-slate-900/50 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-extrabold">{title} {index + 1}</div>
              {lines.length > 1 && <button type="button" onClick={() => removeLine(kind, line.key)} className="text-slate-400 hover:text-rose-500" aria-label="Hapus baris"><Trash2 className="w-4 h-4" /></button>}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold mb-1">Nama {kind === 'INVENTARIS' ? 'Inventaris' : 'Komponen Kelayakan'}</label>
                <select className="input-glass" value={line.item_id} onChange={(e) => setLine(kind, line.key, { item_id: e.target.value, qty_baik: 0, qty_rusak_ringan: 0, qty_rusak_berat: 0 })}>
                  <option value="">Pilih item dari sistem...</option>
                  {items.map((option) => <option key={option.id} value={option.id} disabled={option.available_qty <= 0 && option.id !== line.item_id}>{option.name} · sisa {option.available_qty}/{option.system_qty}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">Qty Sistem / Sisa</label>
                <div className="input-glass flex items-center h-[42px] text-xs font-bold">{item ? `${item.system_qty} / ${remaining}` : '-'}</div>
              </div>
            </div>
            {item && <div className="grid grid-cols-2 gap-2 text-[10px] text-slate-500">
              <div>Masa Pakai: <b className="text-slate-700 dark:text-slate-300">{item.masa_pakai || '-'}</b></div>
              <div>Spesifikasi: <b className="text-slate-700 dark:text-slate-300">{item.spesifikasi || item.satuan || '-'}</b></div>
            </div>}
            <div>
              <div className="text-[11px] font-semibold mb-1.5">Laporan Kondisi · Total dilaporkan {total}/{remaining}</div>
              <div className="grid grid-cols-3 gap-2">
                {([
                  ['qty_baik', 'Baik', 'text-emerald-600'],
                  ['qty_rusak_ringan', 'Rusak Ringan', 'text-amber-600'],
                  ['qty_rusak_berat', 'Rusak Berat', 'text-rose-600'],
                ] as Array<[ConditionKey, string, string]>).map(([field, label, color]) => (
                  <div key={field}>
                    <label className={`block text-[10px] font-bold mb-1 ${color}`}>{label}</label>
                    <input type="number" min="0" max={remaining} step="1" className="input-glass !px-2" value={line[field]} onChange={(e) => updateCount(field, e.target.value)} disabled={!item || remaining <= 0} />
                  </div>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-semibold mb-1">Prioritas</label>
                <select className="input-glass" value={line.prioritas} onChange={(e) => setLine(kind, line.key, { prioritas: e.target.value as LineForm['prioritas'] })}>
                  <option>Rendah</option><option>Sedang</option><option>Tinggi</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">Foto Lampiran (opsional)</label>
                <label className="input-glass flex items-center gap-2 cursor-pointer text-xs"><ImageIcon className="w-4 h-4 text-emerald-500" />{line.photoBase64 ? 'Foto terlampir' : 'Pilih foto'}<input type="file" accept="image/*" className="hidden" onChange={(e) => { const file = e.target.files?.[0]; if (file) readAttachment(file, (base64, mime) => setLine(kind, line.key, { photoBase64: base64, photoMimeType: mime })); e.currentTarget.value = ''; }} /></label>
              </div>
            </div>
            {line.photoBase64 && <img src={line.photoBase64} alt="Pratinjau lampiran" className="rounded-xl max-h-36 w-full object-cover" />}
            <div>
              <label className="block text-[11px] font-semibold mb-1">Keterangan</label>
              <textarea className="input-glass" rows={2} placeholder="Jelaskan kondisi atau temuan..." value={line.keterangan} onChange={(e) => setLine(kind, line.key, { keterangan: e.target.value })} />
            </div>
          </div>
        );
      })}
      {items.length === 0 && <div className="rounded-xl bg-slate-100 dark:bg-slate-800 p-3 text-xs text-slate-500">Belum ada data {title.toLowerCase()} yang terdaftar untuk rumah ini.</div>}
    </section>
  );

  return (
    <div className="min-h-[100dvh] p-4 flex items-center justify-center">
      <div className="w-full max-w-3xl flex flex-col gap-4 animate-fade-up">
        <button type="button" onClick={onExit} className="btn-ghost self-start text-xs"><ArrowLeft className="w-4 h-4" /> Kembali ke Aplikasi</button>
        <div className="glass-panel-strong rounded-3xl p-4 sm:p-6">
          {loading ? <div className="py-12 flex flex-col items-center gap-2 text-sm text-slate-500"><Loader2 className="w-6 h-6 animate-spin text-emerald-500" />Memuat data rumah...</div> : done ? (
            <div className="py-10 flex flex-col items-center text-center gap-3">
              <div className="w-16 h-16 rounded-full bg-emerald-500/15 text-emerald-500 flex items-center justify-center"><CheckCircle2 className="w-9 h-9" /></div>
              <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">Tiket QR Berhasil Diajukan</h2>
              <p className="text-sm text-slate-500 max-w-md">Laporan rumah {unit?.kode_wilayah} · {unit?.nomor_rumah} sudah masuk antrean KTU wilayah. Perubahan Inventaris dan Kelayakan baru diterapkan setelah persetujuan akhir HROPS.</p>
              {ticketId && <div className="rounded-xl bg-emerald-500/10 px-4 py-2 text-xs font-bold text-emerald-600">Nomor Tiket: {ticketId}</div>}
              <button type="button" onClick={onExit} className="btn-primary text-xs mt-2">Selesai</button>
            </div>
          ) : !unit?.id ? (
            <div className="py-10 text-center flex flex-col gap-3"><ShieldCheck className="w-10 h-10 mx-auto text-rose-500" /><h2 className="font-bold text-slate-900 dark:text-white">QR / Unit Tidak Ditemukan</h2><p className="text-xs text-slate-500">{error || 'Pastikan QR berasal dari unit rumah yang sudah terdaftar.'}</p></div>
          ) : (
            <>
              <div className="flex items-center gap-3 pb-4 mb-4 border-b border-slate-200/70 dark:border-slate-800">
                <div className="w-11 h-11 rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center"><Home className="w-5 h-5" /></div>
                <div className="min-w-0 flex-1"><div className="text-[11px] font-bold uppercase text-emerald-600 dark:text-emerald-400">Portal Tiket QR · Tanpa Login</div><div className="text-base font-extrabold text-slate-900 dark:text-white">{unit.kode_wilayah} — Unit {unit.nomor_rumah}</div><div className="text-[11px] text-slate-500">Type {unit.tipe_rumah} · Kapasitas {unit.kapasitas || '-'} orang</div></div>
              </div>
              <div className="grid grid-cols-2 gap-2 mb-4">
                <div className={`rounded-xl p-3 border ${step === 1 ? 'border-emerald-500 bg-emerald-500/10' : 'border-slate-200 dark:border-slate-700'}`}><div className="text-[10px] font-bold text-emerald-600">TAHAP 1</div><div className="text-xs font-bold">Verifikasi Penghuni</div></div>
                <div className={`rounded-xl p-3 border ${step === 2 ? 'border-emerald-500 bg-emerald-500/10' : 'border-slate-200 dark:border-slate-700'}`}><div className="text-[10px] font-bold text-emerald-600">TAHAP 2</div><div className="text-xs font-bold">Inventaris & Kelayakan</div></div>
              </div>
              {step === 1 ? (
                <form onSubmit={continueToStepTwo} className="flex flex-col gap-4">
                  <div><label className="block text-xs font-semibold mb-1">Nama Penghuni *</label><input className="input-glass" placeholder="Ketik nama lengkap sesuai data penghuni..." value={reporterName} onChange={(e) => setReporterName(e.target.value)} required /></div>
                  <div><label className="block text-xs font-semibold mb-1">Jabatan *</label><input className="input-glass" placeholder="Masukkan jabatan..." value={reporterPosition} onChange={(e) => setReporterPosition(e.target.value)} required /></div>
                  <div className="rounded-2xl border border-slate-200 dark:border-slate-700 p-3 flex flex-col gap-3">
                    <div className="flex items-center justify-between"><div className="text-xs font-bold">Foto Selfie Penghuni <span className="text-rose-500">* WAJIB</span></div>{selfie && <span className="text-[10px] text-emerald-600 font-bold">Foto diambil</span>}</div>
                    {selfie ? <div className="flex flex-col gap-2"><img src={selfie} alt="Foto selfie dari kamera" className="rounded-xl max-h-72 w-full object-contain bg-slate-950" /><button type="button" className="btn-ghost text-xs" onClick={() => setSelfie('')}>Ambil Ulang Foto</button></div> : cameraOpen ? <div className="flex flex-col gap-2"><video ref={videoRef} autoPlay muted playsInline className="w-full rounded-xl bg-black aspect-video object-cover" /><div className="flex gap-2"><button type="button" className="btn-primary flex-1" onClick={captureSelfie}><Camera className="w-4 h-4" /> Ambil Foto</button><button type="button" className="btn-ghost" onClick={stopCamera}>Batal</button></div></div> : <button type="button" className="rounded-xl border-2 border-dashed border-emerald-500/50 bg-emerald-500/5 p-5 flex flex-col items-center gap-2 text-emerald-600" onClick={() => void startCamera()}><Camera className="w-7 h-7" /><span className="text-xs font-bold">Buka Kamera Selfie</span><span className="text-[10px] text-slate-500">Tidak ada fitur upload galeri untuk selfie.</span></button>}
                    {cameraError && <div className="text-xs text-rose-500">{cameraError}</div>}
                    {!window.isSecureContext && <div className="text-[10px] text-amber-600">Browser saat ini tidak berada pada koneksi aman. Kamera biasanya memerlukan HTTPS atau localhost.</div>}
                  </div>
                  {error && <div className="rounded-xl bg-rose-500/10 p-3 text-xs font-semibold text-rose-500">{error}</div>}
                  <button type="submit" className="btn-primary w-full py-3"><ShieldCheck className="w-4 h-4" /> Konfirmasi & Lanjut ke Tahap 2 <ChevronRight className="w-4 h-4" /></button>
                </form>
              ) : (
                <form onSubmit={submitTicket} className="flex flex-col gap-4">
                  <div className="rounded-xl bg-slate-100 dark:bg-slate-800 p-3 text-xs"><b>Pengaju:</b> {reporterName} · {reporterPosition}<span className="block text-[10px] text-slate-500 mt-1">Data pembanding penghuni terdaftar disimpan untuk pemeriksaan HRPA dan HROPS.</span></div>
                  {renderReportLines('INVENTARIS', 'Inventaris', inventory, inventoryLines)}
                  {renderReportLines('KELAYAKAN', 'Kelayakan', eligibility, eligibilityLines)}
                  {error && <div className="rounded-xl bg-rose-500/10 p-3 text-xs font-semibold text-rose-500">{error}</div>}
                  <div className="flex flex-col-reverse sm:flex-row gap-2"><button type="button" className="btn-ghost flex-1" onClick={() => setStep(1)}><ChevronLeft className="w-4 h-4" /> Kembali ke Tahap 1</button><button type="submit" disabled={submitting} className="btn-primary flex-1 py-3">{submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}{submitting ? 'Mengirim Tiket...' : 'AJUKAN TIKET QR'}</button></div>
                </form>
              )}
            </>
          )}
        </div>
        <div className="text-center text-[10px] text-slate-500 flex items-center justify-center gap-1"><ClipboardList className="w-3 h-3" /> Alur persetujuan: Penghuni → KTU → HRPA → HROPS</div>
      </div>
    </div>
  );
};
