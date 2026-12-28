import { getGasUrl } from './storage';
import { AppDatabase, AuthUser, DraftChange, RepairRequestRecord, UnitRecord } from '../types/housing';

export interface GasResponse<T = Record<string, unknown>> {
  ok: boolean;
  error?: string;
  code?: string;
  [key: string]: unknown;
  data?: T;
}

/**
 * Mengirim request langsung ke Google Apps Script Web App (/exec)
 * TANPA Bridge Key, TANPA Serverless Proxy.
 * Memakai `text/plain;charset=utf-8` agar bebas CORS preflight di Vercel/GitHub/localhost.
 */
async function postGas<T = unknown>(payload: Record<string, unknown>, customUrl?: string): Promise<GasResponse<T>> {
  const url = (customUrl || getGasUrl()).trim();
  if (!url) {
    return { ok: false, error: 'URL Web App Google Apps Script belum diatur.' };
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 35000);
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload),
      redirect: 'follow',
      signal: controller.signal,
    });
    const text = await res.text();
    try {
      return JSON.parse(text) as GasResponse<T>;
    } catch {
      return {
        ok: false,
        error: 'Respons Apps Script bukan JSON. Pastikan Code.gs terbaru sudah di-Deploy (Who has access: Anyone).',
      };
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('abort')) {
      return { ok: false, error: 'Koneksi ke Google Apps Script timeout (35 detik).' };
    }
    return { ok: false, error: 'Gagal menghubungi Apps Script: ' + msg };
  } finally {
    clearTimeout(timeout);
  }
}

export async function testGasConnection(customUrl?: string): Promise<GasResponse> {
  const url = (customUrl || getGasUrl()).trim();
  if (!url) return { ok: false, error: 'URL kosong.' };
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 18000);
  try {
    const sep = url.includes('?') ? '&' : '?';
    const res = await fetch(`${url}${sep}action=ping&_t=${Date.now()}`, {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
    });
    const text = await res.text();
    try {
      return JSON.parse(text) as GasResponse;
    } catch {
      return {
        ok: false,
        error: 'Server merespons non-JSON (kemungkinan URL belum memakai Code.gs versi API atau izin akses belum Anyone).',
      };
    }
  } catch (err) {
    return { ok: false, error: 'Tidak dapat terhubung ke Web App: ' + (err instanceof Error ? err.message : String(err)) };
  } finally {
    clearTimeout(timeout);
  }
}

export async function loginGas(username: string, password: string) {
  return postGas({ action: 'login', username, password }) as Promise<{
    ok: boolean;
    error?: string;
    token?: string;
    expiresAt?: string;
    user?: AuthUser;
  }>;
}

export async function logoutGas(token: string) {
  return postGas({ action: 'logout', token });
}

export async function bootstrapGas(token: string) {
  return postGas<Partial<AppDatabase>>({ action: 'bootstrap', token });
}

export async function batchSyncGas(token: string, changes: DraftChange[]) {
  return postGas({ action: 'batchSync', token, changes }) as Promise<{
    ok: boolean;
    error?: string;
    serverTime?: string;
    summary?: { total: number; success: number; failed: number };
    results?: Array<{ id: string; recordId?: string; collection: string; op: string; ok: boolean; error?: string }>;
  }>;
}

export async function uploadPhotoGas(
  token: string,
  fileName: string,
  mimeType: string,
  base64: string
): Promise<GasResponse & { id?: string; url?: string }> {
  return postGas({
    action: 'uploadPhoto',
    token,
    fileName,
    mimeType,
    base64,
  }) as Promise<GasResponse & { id?: string; url?: string }>;
}

export async function deleteAllTrialGas(token: string, confirmText: string) {
  return postGas({ action: 'deleteAllTrial', token, confirmText }) as Promise<{
    ok: boolean;
    error?: string;
    totalRemoved?: number;
    removedBySheet?: Record<string, number>;
  }>;
}

export async function saveUserGas(
  token: string,
  userPayload: Partial<AuthUser> & { new_password?: string }
) {
  return postGas({ action: 'saveUser', token, user: userPayload }) as Promise<{
    ok: boolean;
    error?: string;
    user?: AuthUser;
  }>;
}

export async function deleteUserGas(token: string, userId: string) {
  return postGas({ action: 'deleteUser', token, user_id: userId });
}

export async function changeOwnPasswordGas(token: string, oldPassword: string, newPassword: string) {
  return postGas({ action: 'changeOwnPassword', token, oldPassword, newPassword });
}

export async function fetchPublicUnitGas(qr: string) {
  const url = getGasUrl();
  const sep = url.includes('?') ? '&' : '?';
  try {
    const res = await fetch(`${url}${sep}action=publicUnit&qr=${encodeURIComponent(qr)}`);
    return (await res.json()) as { ok: boolean; error?: string; unit?: Partial<UnitRecord> };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

export async function submitPublicRepairReportGas(payload: {
  unit_id: string;
  kode_wilayah: string;
  nomor_rumah: string;
  pelapor: string;
  kategori: string;
  deskripsi: string;
  prioritas: 'Rendah' | 'Sedang' | 'Tinggi';
  photoBase64?: string;
  photoMimeType?: string;
}) {
  return postGas({ action: 'publicRepairReport', ...payload }) as Promise<{
    ok: boolean;
    error?: string;
    report?: RepairRequestRecord;
  }>;
}

export interface PublicQrMasterItem {
  id: string;
  name: string;
  system_qty: number;
  /** Jumlah unit berkondisi Baik yang masih boleh dilaporkan sebagai perbaikan. */
  available_qty: number;
  good_qty: number;
  /** Kekurangan terhadap standar yang masih boleh diajukan sebagai pengadaan. */
  procurement_qty: number;
  masa_pakai?: string;
  satuan?: string;
  spesifikasi?: string;
}

export type PublicQrActionType = 'PERBAIKAN' | 'PENGADAAN';

export interface PublicQrData {
  ok: boolean;
  error?: string;
  unit?: Partial<UnitRecord>;
  inventory?: PublicQrMasterItem[];
  eligibility?: PublicQrMasterItem[];
}

export async function fetchPublicQrDataGas(qr: string): Promise<PublicQrData> {
  const url = getGasUrl();
  if (!url) return { ok: false, error: 'URL Google Apps Script belum diatur.' };
  const sep = url.includes('?') ? '&' : '?';
  try {
    const response = await fetch(`${url}${sep}action=publicQrData&qr=${encodeURIComponent(qr)}&_t=${Date.now()}`, {
      method: 'GET',
      redirect: 'follow',
    });
    return (await response.json()) as PublicQrData;
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}

export interface PublicQrReportLinePayload {
  item_id: string;
  item_name: string;
  item_kind: 'INVENTARIS' | 'KELAYAKAN';
  qty_baik: number;
  qty_rusak_ringan: number;
  qty_rusak_berat: number;
  action_type: PublicQrActionType;
  qty_pengadaan: number;
  prioritas: 'Rendah' | 'Sedang' | 'Tinggi';
  keterangan: string;
  photoBase64: string;
  photoMimeType: string;
  photoCaptureMethod: 'CAMERA';
  photoCapturedAt: string;
}

export async function submitPublicQrTicketGas(payload: {
  qr: string;
  reporter_name: string;
  reporter_position: string;
  selfieBase64: string;
  selfieMimeType: string;
  inventory_items: PublicQrReportLinePayload[];
  kelayakan_items: PublicQrReportLinePayload[];
}): Promise<GasResponse & { ticket?: RepairRequestRecord }> {
  return postGas({ action: 'publicQrSubmit', ...payload }) as Promise<GasResponse & { ticket?: RepairRequestRecord }>;
}

export async function reviewQrTicketGas(
  token: string,
  ticketId: string,
  decision: 'SUBMIT' | 'REVISION' | 'REJECT' | 'APPROVE',
  note: string
): Promise<GasResponse & { ticket?: RepairRequestRecord }> {
  return postGas({ action: 'qrTicketDecision', token, ticketId, decision, note }) as Promise<GasResponse & { ticket?: RepairRequestRecord }>;
}

export async function fetchQrNotificationCountGas(token: string): Promise<{ ok: boolean; count: number; error?: string }> {
  const url = getGasUrl();
  if (!url) return { ok: false, count: 0, error: 'URL Google Apps Script belum diatur.' };
  const separator = url.includes('?') ? '&' : '?';
  try {
    const response = await fetch(`${url}${separator}action=qrNotificationCount&token=${encodeURIComponent(token)}&_t=${Date.now()}`, { method: 'GET', redirect: 'follow' });
    return (await response.json()) as { ok: boolean; count: number; error?: string };
  } catch (error) {
    return { ok: false, count: 0, error: error instanceof Error ? error.message : String(error) };
  }
}
