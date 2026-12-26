import React, { useEffect, useState } from 'react';
import { Camera, CheckCircle2, ArrowLeft, Loader2, Home, Send, ShieldAlert } from 'lucide-react';
import { fetchPublicUnitGas, submitPublicRepairReportGas } from '../services/gasApi';
import { UnitRecord } from '../types/housing';
import { useData } from '../context/DataDraftContext';
import { buildUid } from '../services/analytics';

export const PublicQrReportPage: React.FC<{
  qrCode: string;
  onExit: () => void;
}> = ({ qrCode, onExit }) => {
  const { db, queueUpsert } = useData();
  const [unit, setUnit] = useState<Partial<UnitRecord> | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  const [pelapor, setPelapor] = useState('');
  const [kategori, setKategori] = useState('Pintu / Jendela');
  const [prioritas, setPrioritas] = useState<'Rendah' | 'Sedang' | 'Tinggi'>('Sedang');
  const [deskripsi, setDeskripsi] = useState('');
  const [photoBase64, setPhotoBase64] = useState<string>('');
  const [photoMime, setPhotoMime] = useState('image/jpeg');
  const [err, setErr] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    const localMatch = db.units.find((u) => u.qr_id === qrCode || u.id === qrCode);
    if (localMatch) {
      setUnit(localMatch);
      setLoading(false);
      return;
    }
    fetchPublicUnitGas(qrCode).then((res) => {
      if (!active) return;
      if (res.ok && res.unit) setUnit(res.unit);
      else setUnit(null);
      setLoading(false);
    });
    return () => { active = false; };
  }, [qrCode, db.units]);

  const handlePhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoMime(file.type || 'image/jpeg');
    const reader = new FileReader();
    reader.onload = () => setPhotoBase64(String(reader.result || ''));
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!unit?.kode_wilayah || !unit?.nomor_rumah) {
      setErr('QR tidak terdaftar atau unit rumah belum ditemukan.');
      return;
    }
    if (!deskripsi.trim()) {
      setErr('Mohon jelaskan kerusakan yang ditemukan.');
      return;
    }
    setErr('');
    setSubmitting(true);
    const payload = {
      unit_id: String(unit?.id || qrCode),
      kode_wilayah: String(unit?.kode_wilayah || ''),
      nomor_rumah: String(unit?.nomor_rumah || qrCode),
      pelapor: pelapor.trim() || 'Penghuni (QR)',
      kategori,
      deskripsi: deskripsi.trim(),
      prioritas,
      photoBase64: photoBase64 || undefined,
      photoMimeType: photoMime,
    };
    const res = await submitPublicRepairReportGas(payload);
    if (!res.ok) {
      // Fallback simpan ke antrean lokal bila offline
      queueUpsert(
        'repairRequests',
        {
          id: buildUid('RPR'),
          kode_wilayah: payload.kode_wilayah,
          unit_id: payload.unit_id,
          nomor_rumah: payload.nomor_rumah,
          pelapor: payload.pelapor,
          kategori: payload.kategori,
          deskripsi: payload.deskripsi,
          prioritas: payload.prioritas,
          foto_url: photoBase64 ? 'Tersimpan lokal' : '',
          status: 'Baru',
          source: 'QR_PUBLIC',
          created_at: new Date().toISOString(),
        },
        `Laporan QR ${payload.nomor_rumah}`,
        payload.deskripsi
      );
    }
    setSubmitting(false);
    setDone(true);
  };

  return (
    <div className="min-h-[100dvh] p-4 flex items-center justify-center">
      <div className="w-full max-w-md flex flex-col gap-4 animate-fade-up">
        <button type="button" onClick={onExit} className="btn-ghost self-start text-xs">
          <ArrowLeft className="w-4 h-4" /> Kembali ke Aplikasi
        </button>

        <div className="glass-panel-strong rounded-3xl p-5 sm:p-6">
          {loading ? (
            <div className="py-12 flex flex-col items-center gap-2 text-sm text-slate-500">
              <Loader2 className="w-6 h-6 animate-spin text-emerald-500" />
              Memuat info unit...
            </div>
          ) : done ? (
            <div className="py-8 flex flex-col items-center text-center gap-3">
              <div className="w-14 h-14 rounded-full bg-emerald-500/15 text-emerald-500 flex items-center justify-center">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">Laporan Terkirim!</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Terima kasih. Laporan kerusakan untuk unit <b>{unit?.kode_wilayah} · {unit?.nomor_rumah}</b> sudah tercatat dan akan ditinjau tim HR Ops / KTU.
              </p>
              <button type="button" onClick={onExit} className="btn-primary text-xs mt-2">
                Selesai
              </button>
            </div>
          ) : !unit?.kode_wilayah || !unit?.nomor_rumah ? (
            <div className="py-10 text-center flex flex-col gap-3">
              <ShieldAlert className="w-9 h-9 mx-auto text-rose-500" />
              <h2 className="font-bold text-slate-900 dark:text-white">QR / Unit Tidak Ditemukan</h2>
              <p className="text-xs text-slate-500">Pastikan QR berasal dari unit rumah yang sudah terdaftar.</p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
              <div className="flex items-center gap-3 pb-3 border-b border-slate-200/70 dark:border-slate-800">
                <div className="w-11 h-11 rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                  <Home className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-[11px] font-bold uppercase text-emerald-600 dark:text-emerald-400">
                    Portal Laporan QR · Tanpa Login
                  </div>
                  <div className="text-base font-extrabold text-slate-900 dark:text-white">
                    {unit?.kode_wilayah} — Unit {unit?.nomor_rumah}
                  </div>
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1 block">Nama Pelapor (Opsional)</label>
                <input className="input-glass" placeholder="Contoh: Penghuni unit" value={pelapor} onChange={(e) => setPelapor(e.target.value)} />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1 block">Kategori</label>
                  <select className="input-glass" value={kategori} onChange={(e) => setKategori(e.target.value)}>
                    <option>Pintu / Jendela</option>
                    <option>Plafon / Atap</option>
                    <option>Air / Kran / Bak</option>
                    <option>Listrik / Panel</option>
                    <option>Sanitasi / Kloset</option>
                    <option>Inventaris Barang</option>
                    <option>Lainnya</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1 block">Prioritas</label>
                  <select className="input-glass" value={prioritas} onChange={(e) => setPrioritas(e.target.value as 'Rendah' | 'Sedang' | 'Tinggi')}>
                    <option value="Rendah">Rendah</option>
                    <option value="Sedang">Sedang</option>
                    <option value="Tinggi">Tinggi (Mendesak)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1 block">Deskripsi Kerusakan</label>
                <textarea
                  rows={3}
                  className="input-glass"
                  placeholder="Contoh: Kran kamar mandi bocor / plafon teras berjamur..."
                  value={deskripsi}
                  onChange={(e) => setDeskripsi(e.target.value)}
                  required
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1 block">Foto Langsung Kamera (Opsional)</label>
                <label className="flex flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed border-emerald-500/40 bg-emerald-500/5 p-4 cursor-pointer hover:bg-emerald-500/10 transition">
                  <Camera className="w-6 h-6 text-emerald-500" />
                  <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                    {photoBase64 ? 'Foto terlampir (klik untuk ganti)' : 'Ambil Foto / Pilih dari Galeri'}
                  </span>
                  <input type="file" accept="image/*" capture="environment" className="hidden" onChange={handlePhoto} />
                </label>
                {photoBase64 && (
                  <img src={photoBase64} alt="Preview" className="mt-2 rounded-xl max-h-40 w-full object-cover border border-emerald-500/30" />
                )}
              </div>

              {err && <div className="text-xs text-rose-500 font-semibold">{err}</div>}

              <button type="submit" disabled={submitting} className="btn-primary w-full py-3 mt-1">
                {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                {submitting ? 'Mengirim Laporan...' : 'Kirim Laporan Kerusakan'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
