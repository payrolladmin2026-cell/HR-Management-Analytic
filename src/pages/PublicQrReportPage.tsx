import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft, Camera, CheckCircle2, ChevronLeft, ChevronRight, ClipboardList,
  Home, Loader2, Plus, Send, ShieldCheck, Trash2, RefreshCw
} from 'lucide-react';
import {
  fetchPublicQrDataGas,
  PublicQrActionType,
  PublicQrMasterItem,
  PublicQrReportLinePayload,
  submitPublicQrTicketGas,
} from '../services/gasApi';
import { UnitRecord } from '../types/housing';

type ReportKind = 'INVENTARIS' | 'KELAYAKAN';
type ConditionKey = 'qty_baik' | 'qty_rusak_ringan' | 'qty_rusak_berat';
type NumericInput = number | '';
type CameraTarget = { type: 'SELFIE' } | { type: 'LINE'; kind: ReportKind; key: string };
type LineForm = {
  key: string;
  item_id: string;
  action_type: PublicQrActionType;
  qty_pengadaan: NumericInput;
  qty_baik: NumericInput;
  qty_rusak_ringan: NumericInput;
  qty_rusak_berat: NumericInput;
  prioritas: 'Rendah' | 'Sedang' | 'Tinggi';
  keterangan: string;
  photoBase64: string;
  photoMimeType: string;
  photoCaptureMethod: 'CAMERA' | '';
  photoCapturedAt: string;
};

const emptyLine = (): LineForm => ({
  key: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
  item_id: '', action_type: 'PERBAIKAN', qty_pengadaan: '',
  qty_baik: '', qty_rusak_ringan: '', qty_rusak_berat: '',
  prioritas: 'Sedang', keterangan: '', photoBase64: '', photoMimeType: 'image/jpeg',
  photoCaptureMethod: '', photoCapturedAt: '',
});

const numericValue = (value: NumericInput): number => value === '' ? 0 : value;
const repairQty = (line: LineForm) => numericValue(line.qty_baik) + numericValue(line.qty_rusak_ringan) + numericValue(line.qty_rusak_berat);
const requestedQty = (line: LineForm) => line.action_type === 'PENGADAAN' ? numericValue(line.qty_pengadaan) : repairQty(line);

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
  const [inventoryLines, setInventoryLines] = useState<LineForm[]>([]);
  const [eligibilityLines, setEligibilityLines] = useState<LineForm[]>([]);
  const [error, setError] = useState('');
  const [cameraError, setCameraError] = useState('');
  const [cameraTarget, setCameraTarget] = useState<CameraTarget | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const inventoryById = useMemo(() => new Map(inventory.map((item) => [item.id, item])), [inventory]);
  const eligibilityById = useMemo(() => new Map(eligibility.map((item) => [item.id, item])), [eligibility]);

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setCameraTarget(null);
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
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

  useEffect(() => {
    if (!cameraTarget || !streamRef.current || !videoRef.current) return;
    videoRef.current.srcObject = streamRef.current;
    void videoRef.current.play().catch(() => setCameraError('Kamera tidak dapat memulai pratinjau.'));
  }, [cameraTarget]);

  useEffect(() => () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
  }, []);

  const setLine = (kind: ReportKind, key: string, patch: Partial<LineForm>) => {
    const updater = (previous: LineForm[]) => previous.map((line) => line.key === key ? { ...line, ...patch } : line);
    if (kind === 'INVENTARIS') setInventoryLines(updater);
    else setEligibilityLines(updater);
  };

  const startCamera = async (target: CameraTarget) => {
    setCameraError('');
    setError('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Kamera tidak tersedia. Buka portal melalui HTTPS atau localhost yang aman, lalu izinkan akses kamera.');
      return;
    }
    stopCamera();
    try {
      const facingMode = target.type === 'SELFIE' ? 'user' : 'environment';
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: facingMode }, width: { ideal: 1280 } }, audio: false });
      streamRef.current = stream;
      setCameraTarget(target);
    } catch (reason) {
      setCameraError(reason instanceof Error ? `Tidak dapat membuka kamera: ${reason.message}` : 'Tidak dapat membuka kamera. Periksa izin browser.');
    }
  };

  const captureCurrentCamera = () => {
    const video = videoRef.current;
    const target = cameraTarget;
    if (!target) return;
    if (!video || !video.videoWidth || !video.videoHeight) {
      setCameraError('Kamera belum siap. Coba kembali.');
      return;
    }
    const canvas = document.createElement('canvas');
    const scale = Math.min(1, 1280 / video.videoWidth);
    canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
    canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
    const context = canvas.getContext('2d');
    if (!context) {
      setCameraError('Tidak dapat memproses foto kamera.');
      return;
    }
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    const photo = canvas.toDataURL('image/jpeg', 0.8);
    if (target.type === 'SELFIE') {
      setSelfie(photo);
    } else {
      setLine(target.kind, target.key, {
        photoBase64: photo,
        photoMimeType: 'image/jpeg',
        photoCaptureMethod: 'CAMERA',
        photoCapturedAt: new Date().toISOString(),
      });
    }
    stopCamera();
  };

  const removeLine = (kind: ReportKind, key: string) => {
    if (cameraTarget?.type === 'LINE' && cameraTarget.key === key) stopCamera();
    if (kind === 'INVENTARIS') setInventoryLines((previous) => previous.filter((line) => line.key !== key));
    else setEligibilityLines((previous) => previous.filter((line) => line.key !== key));
  };

  const remainingForLine = (kind: ReportKind, line: LineForm) => {
    const item = (kind === 'INVENTARIS' ? inventoryById : eligibilityById).get(line.item_id);
    if (!item) return 0;
    const lines = kind === 'INVENTARIS' ? inventoryLines : eligibilityLines;
    if (line.action_type === 'PENGADAAN') {
      const otherAllocated = lines.filter((other) => other.key !== line.key && other.item_id === line.item_id && other.action_type === 'PENGADAAN')
        .reduce((sum, other) => sum + numericValue(other.qty_pengadaan), 0);
      return Math.max(0, item.procurement_qty - otherAllocated);
    }
    const otherAllocated = lines.filter((other) => other.key !== line.key && other.item_id === line.item_id && other.action_type === 'PERBAIKAN')
      .reduce((sum, other) => sum + repairQty(other), 0);
    return Math.max(0, item.available_qty - otherAllocated);
  };

  const validateLines = (kind: ReportKind, lines: LineForm[], items: PublicQrMasterItem[]) => {
    const byId = new Map(items.map((item) => [item.id, item]));
    const groupedRepair: Record<string, number> = {};
    const groupedProcurement: Record<string, number> = {};
    for (const line of lines) {
      const count = requestedQty(line);
      if (!line.item_id && count > 0) return `Pilih nama item ${kind.toLowerCase()} terlebih dahulu.`;
      if (!line.item_id || count === 0) continue;
      const item = byId.get(line.item_id);
      if (!item) return 'Item laporan tidak ditemukan pada data sistem.';
      if (!line.keterangan.trim()) return `Keterangan untuk ${item.name} wajib diisi.`;
      if (!line.photoBase64 || line.photoCaptureMethod !== 'CAMERA' || !line.photoCapturedAt) {
        return `Foto kamera untuk ${item.name} wajib diambil sebelum tiket dapat diajukan.`;
      }
      if (!line.photoBase64.startsWith('data:image/')) return `Foto ${item.name} tidak valid. Ambil ulang melalui kamera.`;
      if (line.action_type === 'PENGADAAN') {
        if (repairQty(line) > 0) return `Pengajuan pengadaan ${item.name} tidak boleh sekaligus mengisi kondisi perbaikan.`;
        groupedProcurement[line.item_id] = (groupedProcurement[line.item_id] || 0) + numericValue(line.qty_pengadaan);
        if (groupedProcurement[line.item_id] > item.procurement_qty) {
          return `Jumlah pengadaan ${item.name} melebihi batas yang dapat diajukan untuk rumah ini.`;
        }
      } else {
        if (numericValue(line.qty_pengadaan) > 0) return `Pengajuan perbaikan ${item.name} tidak boleh mengisi Qty Penambahan.`;
        groupedRepair[line.item_id] = (groupedRepair[line.item_id] || 0) + repairQty(line);
        if (groupedRepair[line.item_id] > item.available_qty) {
          return `Jumlah perbaikan ${item.name} melebihi batas yang dapat diajukan untuk rumah ini.`;
        }
      }
    }
    return '';
  };

  const toPayload = (kind: ReportKind, lines: LineForm[], items: PublicQrMasterItem[]): PublicQrReportLinePayload[] => {
    const itemMap = new Map(items.map((item) => [item.id, item]));
    return lines.filter((line) => line.item_id && requestedQty(line) > 0).map((line) => ({
      item_id: line.item_id,
      item_name: itemMap.get(line.item_id)?.name || '',
      item_kind: kind,
      action_type: line.action_type,
      qty_pengadaan: line.action_type === 'PENGADAAN' ? numericValue(line.qty_pengadaan) : 0,
      qty_baik: line.action_type === 'PERBAIKAN' ? numericValue(line.qty_baik) : 0,
      qty_rusak_ringan: line.action_type === 'PERBAIKAN' ? numericValue(line.qty_rusak_ringan) : 0,
      qty_rusak_berat: line.action_type === 'PERBAIKAN' ? numericValue(line.qty_rusak_berat) : 0,
      prioritas: line.prioritas,
      keterangan: line.keterangan.trim(),
      photoBase64: line.photoBase64,
      photoMimeType: line.photoMimeType || 'image/jpeg',
      photoCaptureMethod: 'CAMERA',
      photoCapturedAt: line.photoCapturedAt,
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
    if (!selfie || !reporterName.trim() || !reporterPosition.trim()) {
      setError('Lengkapi verifikasi penghuni dan selfie kamera pada Tahap 1.');
      setStep(1);
      return;
    }
    const invError = validateLines('INVENTARIS', inventoryLines, inventory);
    const kelError = validateLines('KELAYAKAN', eligibilityLines, eligibility);
    if (invError || kelError) {
      setError(invError || kelError);
      return;
    }
    const invPayload = toPayload('INVENTARIS', inventoryLines, inventory);
    const kelPayload = toPayload('KELAYAKAN', eligibilityLines, eligibility);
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

  const hasAnyReportedLine = inventoryLines.some((line) => line.item_id && requestedQty(line) > 0)
    || eligibilityLines.some((line) => line.item_id && requestedQty(line) > 0);
  const stage2ValidationError = validateLines('INVENTARIS', inventoryLines, inventory)
    || validateLines('KELAYAKAN', eligibilityLines, eligibility);
  const stage2ReadyMessage = stage2ValidationError
    || (!selfie || !reporterName.trim() || !reporterPosition.trim()
      ? 'Verifikasi Tahap 1 belum lengkap.'
      : 'Tambahkan minimal satu laporan. Inventaris saja, Kelayakan saja, atau keduanya boleh; salah satu bagian boleh dikosongkan.');
  const canSubmitTicket = hasAnyReportedLine && !stage2ValidationError
    && !!selfie && !!reporterName.trim() && !!reporterPosition.trim();

  const renderReportLines = (kind: ReportKind, title: string, items: PublicQrMasterItem[], lines: LineForm[]) => (
    <section className="rounded-2xl border border-slate-200 dark:border-slate-700 p-3 sm:p-4 flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">{title}</h3>
          <p className="text-[11px] text-slate-500">Pilih item yang terdaftar pada rumah ini untuk dilaporkan.</p>
        </div>
        <button type="button" aria-label={`Tambah ${title}`} title={`Tambah ${title}`} onClick={() => kind === 'INVENTARIS' ? setInventoryLines((prev) => [...prev, emptyLine()]) : setEligibilityLines((prev) => [...prev, emptyLine()])} className="btn-ghost !h-9 !w-9 !p-0 flex items-center justify-center shrink-0 rounded-full">
          <Plus className="w-5 h-5" />
        </button>
      </div>
      {lines.map((line, index) => {
        const item = (kind === 'INVENTARIS' ? inventoryById : eligibilityById).get(line.item_id);
        const remaining = remainingForLine(kind, line);
        const total = requestedQty(line);
        const isLineCameraOpen = cameraTarget?.type === 'LINE' && cameraTarget.kind === kind && cameraTarget.key === line.key;
        const updateCount = (field: ConditionKey, raw: string) => {
          // Kosongkan nilai saat pengguna menghapus angka; nanti dikonversi menjadi 0 ketika payload dibuat.
          if (raw === '') {
            setLine(kind, line.key, { [field]: '' });
            return;
          }
          const parsed = Number.parseInt(raw, 10);
          if (!Number.isFinite(parsed)) return;
          // Input kondisi harus tetap bisa diketik walaupun kuota Baik saat ini 0.
          // Batas stok tetap diperiksa saat validasi Submit dan oleh backend.
          const numeric = Math.max(0, parsed);
          setLine(kind, line.key, { [field]: numeric });
        };
        const updateProcurement = (raw: string) => {
          if (raw === '') {
            setLine(kind, line.key, { qty_pengadaan: '' });
            return;
          }
          const parsed = Number.parseInt(raw, 10);
          if (!Number.isFinite(parsed)) return;
          const numeric = Math.max(0, parsed);
          setLine(kind, line.key, { qty_pengadaan: Math.min(numeric, remaining) });
        };
        return (
          <div key={line.key} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-700 dark:bg-slate-900/50 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-extrabold">{title} {index + 1}</div>
              {lines.length > 1 && <button type="button" onClick={() => removeLine(kind, line.key)} className="text-slate-400 hover:text-rose-500" aria-label="Hapus baris"><Trash2 className="w-4 h-4" /></button>}
            </div>
            <div className="grid grid-cols-1 gap-2">
              <div>
                <label className="block text-[11px] font-semibold mb-1">Nama {kind === 'INVENTARIS' ? 'Inventaris' : 'Komponen Kelayakan'}</label>
                <select className="input-glass" value={line.item_id} onChange={(e) => setLine(kind, line.key, {
                  item_id: e.target.value, qty_baik: '', qty_rusak_ringan: '', qty_rusak_berat: '', qty_pengadaan: '',
                  photoBase64: '', photoCaptureMethod: '', photoCapturedAt: '', keterangan: ''
                })}>
                  <option value="">Pilih item dari sistem...</option>
                  {items.map((option) => (
                    <option key={option.id} value={option.id}>
                      {String(option.name || '').trim()}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-1 gap-2">
              <div>
                <label className="block text-[11px] font-semibold mb-1">Prioritas</label>
                <select className="input-glass" value={line.prioritas} onChange={(e) => setLine(kind, line.key, { prioritas: e.target.value as LineForm['prioritas'] })}>
                  <option>Rendah</option><option>Sedang</option><option>Tinggi</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">Jenis Pengajuan</label>
                <select className="input-glass" value={line.action_type} onChange={(e) => setLine(kind, line.key, {
                  action_type: e.target.value as PublicQrActionType, qty_pengadaan: '',
                  qty_baik: '', qty_rusak_ringan: '', qty_rusak_berat: '',
                  photoBase64: '', photoCaptureMethod: '', photoCapturedAt: ''
                })}>
                  <option value="PERBAIKAN">Perbaikan</option>
                  <option value="PENGADAAN">Pengadaan</option>
                </select>
              </div>
            </div>
            {line.action_type === 'PENGADAAN' ? (
              <div className="rounded-xl bg-sky-500/5 border border-sky-500/20 p-3">
                <div className="text-[11px] font-semibold mb-1">Jumlah Penambahan</div>
                <input type="number" min="0" max={remaining} step="1" className="input-glass" value={line.qty_pengadaan === '' ? '' : String(line.qty_pengadaan)} onChange={(e) => updateProcurement(e.target.value)} disabled={!item || remaining <= 0} />
                <p className="mt-1 text-[10px] text-slate-500">Jumlah penambahan akan divalidasi oleh sistem. Data master hanya diperbarui setelah HROPS menyetujui.</p>
              </div>
            ) : (
              <div>
                <div className="text-[11px] font-semibold mb-1.5">Laporan Kondisi</div>
                {kind === 'INVENTARIS' && (
                  <p className="mb-2 text-[10px] text-slate-500">Ketik 1 di setiap Kondisi Aktual Inventaris.</p>
                )}
                <div className="grid grid-cols-3 gap-2">
                  {([
                    ['qty_baik', 'Tetap Baik', 'text-emerald-600'],
                    ['qty_rusak_ringan', 'Rusak Ringan', 'text-amber-600'],
                    ['qty_rusak_berat', 'Rusak Berat', 'text-rose-600'],
                  ] as Array<[ConditionKey, string, string]>).map(([field, label, color]) => (
                    <div key={field}>
                      <label className={`block text-[10px] font-bold mb-1 ${color}`}>{label}</label>
                      <input type="number" min="0" step="1" className="input-glass !px-2" value={line[field] === '' ? '' : String(line[field])} onChange={(e) => updateCount(field, e.target.value)} disabled={!item} />
                    </div>
                  ))}
                </div>
                <p className="mt-1 text-[10px] text-slate-500">Jumlah laporan divalidasi otomatis berdasarkan data rumah dan pengajuan aktif.</p>
              </div>
            )}
            <div className="rounded-xl border border-dashed border-emerald-500/40 p-3 flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <div className="text-[11px] font-semibold">Foto Lampiran <span className="text-rose-500">* WAJIB KAMERA</span></div>
                {line.photoBase64 && <span className="text-[10px] font-bold text-emerald-600">Foto tersedia</span>}
              </div>
              {line.photoBase64 ? (
                <>
                  <img src={line.photoBase64} alt="Foto lampiran dari kamera" className="rounded-xl max-h-40 w-full object-cover" />
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] text-slate-500">Diambil {line.photoCapturedAt ? new Date(line.photoCapturedAt).toLocaleString('id-ID') : 'melalui kamera'}</span>
                    <button type="button" className="btn-ghost text-xs" onClick={() => setLine(kind, line.key, { photoBase64: '', photoCaptureMethod: '', photoCapturedAt: '' })}><RefreshCw className="w-3.5 h-3.5" /> Ambil Ulang</button>
                  </div>
                </>
              ) : isLineCameraOpen ? (
                <div className="flex flex-col gap-2">
                  <video ref={videoRef} autoPlay muted playsInline className="w-full rounded-xl bg-black aspect-video object-cover" />
                  <div className="flex gap-2">
                    <button type="button" className="btn-primary flex-1" onClick={captureCurrentCamera}><Camera className="w-4 h-4" /> Ambil Foto</button>
                    <button type="button" className="btn-ghost" onClick={stopCamera}>Batal</button>
                  </div>
                </div>
              ) : (
                <button type="button" className="rounded-xl border-2 border-dashed border-emerald-500/50 bg-emerald-500/5 p-4 flex items-center justify-center gap-2 text-emerald-600" onClick={() => void startCamera({ type: 'LINE', kind, key: line.key })}>
                  <Camera className="w-5 h-5" /><span className="text-xs font-bold">Ambil Foto dengan Kamera</span>
                </button>
              )}
              {cameraError && <p className="text-[10px] text-rose-500">{cameraError}</p>}
              {!line.photoBase64 && requestedQty(line) > 0 && <p className="text-[10px] text-rose-500">Foto kamera wajib dilampirkan sebelum Submit.</p>}
            </div>
            <div>
              <label className="block text-[11px] font-semibold mb-1">Keterangan *</label>
              <textarea className="input-glass" rows={2} placeholder="Jelaskan kebutuhan pengadaan atau kondisi barang/komponen..." value={line.keterangan} onChange={(e) => setLine(kind, line.key, { keterangan: e.target.value })} />
            </div>
          </div>
        );
      })}
      {lines.length === 0 && <div className="rounded-xl bg-slate-100 dark:bg-slate-800 p-3 text-xs text-slate-500">Belum ada laporan {title.toLowerCase()}. Tekan tombol + jika ingin menambahkan laporan.</div>}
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
                    {selfie ? <div className="flex flex-col gap-2"><img src={selfie} alt="Foto selfie dari kamera" className="rounded-xl max-h-72 w-full object-contain bg-slate-950" /><button type="button" className="btn-ghost text-xs" onClick={() => setSelfie('')}><RefreshCw className="w-3.5 h-3.5" /> Ambil Ulang Foto</button></div> : cameraTarget?.type === 'SELFIE' ? <div className="flex flex-col gap-2"><video ref={videoRef} autoPlay muted playsInline className="w-full rounded-xl bg-black aspect-video object-cover" /><div className="flex gap-2"><button type="button" className="btn-primary flex-1" onClick={captureCurrentCamera}><Camera className="w-4 h-4" /> Ambil Foto</button><button type="button" className="btn-ghost" onClick={stopCamera}>Batal</button></div></div> : <button type="button" className="rounded-xl border-2 border-dashed border-emerald-500/50 bg-emerald-500/5 p-5 flex flex-col items-center gap-2 text-emerald-600" onClick={() => void startCamera({ type: 'SELFIE' })}><Camera className="w-7 h-7" /><span className="text-xs font-bold">Buka Kamera Selfie</span><span className="text-[10px] text-slate-500">Tidak tersedia upload galeri.</span></button>}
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
                  {(error || !canSubmitTicket) && <div className="rounded-xl bg-rose-500/10 p-3 text-xs font-semibold text-rose-500">{error || stage2ReadyMessage}</div>}
                  <div className="flex flex-col-reverse sm:flex-row gap-2"><button type="button" className="btn-ghost flex-1" onClick={() => { setError(''); stopCamera(); setStep(1); }}><ChevronLeft className="w-4 h-4" /> Kembali ke Tahap 1</button><button type="submit" disabled={submitting || !canSubmitTicket} className="btn-primary flex-1 py-3 disabled:cursor-not-allowed disabled:opacity-50">{submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}{submitting ? 'Mengirim Tiket...' : 'AJUKAN TIKET QR'}</button></div>
                  <p className="text-[10px] text-slate-500">Anda tidak wajib mengisi Inventaris dan Kelayakan sekaligus. Cukup laporkan Inventaris saja atau Kelayakan saja; boleh juga mengisi keduanya. Tambahkan minimal satu item laporan secara keseluruhan. Setiap item yang dilaporkan wajib memiliki keterangan serta foto hasil kamera langsung sebelum Submit.</p>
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
