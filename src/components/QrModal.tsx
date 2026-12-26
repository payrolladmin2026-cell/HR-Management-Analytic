import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Download, ExternalLink, Copy, Check } from 'lucide-react';
import { Modal } from './Modal';
import { UnitRecord } from '../types/housing';

export const QrModal: React.FC<{
  unit: UnitRecord | null;
  onClose: () => void;
  onOpenPublicForm?: (qrId: string) => void;
}> = ({ unit, onClose, onOpenPublicForm }) => {
  const [dataUrl, setDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

  const qrUrl = unit
    ? `${window.location.origin}${window.location.pathname}?qr=${encodeURIComponent(unit.qr_id)}`
    : '';

  useEffect(() => {
    if (!unit) return;
    QRCode.toDataURL(qrUrl, {
      width: 320,
      margin: 2,
      color: { dark: '#064e3b', light: '#ffffff' },
    })
      .then(setDataUrl)
      .catch(() => setDataUrl(''));
  }, [unit, qrUrl]);

  const handleDownload = () => {
    if (!dataUrl || !unit) return;
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `QR_${unit.kode_wilayah}_${unit.nomor_rumah}.png`;
    a.click();
  };

  const handleCopy = async () => {
    if (!qrUrl) return;
    try {
      await navigator.clipboard.writeText(qrUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch { /* ignore */ }
  };

  return (
    <Modal
      open={Boolean(unit)}
      onClose={onClose}
      title={unit ? `QR Pintu Unit ${unit.nomor_rumah}` : 'QR Unit'}
      subtitle={unit ? `Wilayah ${unit.kode_wilayah} · Tipe ${unit.tipe_rumah} · Laporan Kerusakan Tanpa Login` : ''}
      maxWidthClass="max-w-sm"
    >
      {unit && (
        <div className="flex flex-col items-center gap-4">
          <div className="p-4 bg-white rounded-2xl shadow-lg border border-emerald-200">
            {dataUrl ? (
              <img src={dataUrl} alt={`QR ${unit.nomor_rumah}`} className="w-56 h-56 object-contain" />
            ) : (
              <div className="w-56 h-56 flex items-center justify-center text-xs text-slate-500">Membuat QR...</div>
            )}
          </div>
          <div className="text-center">
            <div className="text-lg font-extrabold text-slate-900 dark:text-white">
              {unit.kode_wilayah} — {unit.nomor_rumah}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 font-mono mt-0.5">{unit.qr_id}</div>
          </div>
          <div className="w-full p-2.5 rounded-xl bg-slate-100 dark:bg-slate-900/70 text-[11px] font-mono text-slate-600 dark:text-slate-300 break-all">
            {qrUrl}
          </div>
          <div className="grid grid-cols-2 gap-2 w-full">
            <button type="button" onClick={handleDownload} className="btn-primary text-xs">
              <Download className="w-4 h-4" /> Unduh PNG
            </button>
            <button type="button" onClick={handleCopy} className="btn-ghost text-xs">
              {copied ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
              {copied ? 'Disalin' : 'Salin Link'}
            </button>
          </div>
          {onOpenPublicForm && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenPublicForm(unit.qr_id);
              }}
              className="btn-orange w-full text-xs"
            >
              <ExternalLink className="w-4 h-4" /> Pratinjau Form Laporan QR
            </button>
          )}
        </div>
      )}
    </Modal>
  );
};
