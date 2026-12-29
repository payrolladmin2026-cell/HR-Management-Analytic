/**
 * ============================================================================
 * HOUSING MANAGEMENT ANALYTICS — Google Apps Script Backend (Code.gs)
 * ============================================================================
 * Desain Koneksi: LANGSUNG (Tanpa Bridge Key / Tanpa Proxy Server)
 * Kompatibel dengan React + Vite + GitHub -> Vercel (static hosting)
 * menggunakan GET query string dan POST text/plain (bebas CORS preflight).
 *
 * Spreadsheet Target : Housing Analytic
 * ID Default         : 1hHjv3EXgyXSNyu3P9TeIbg98KIBX7MNOTduBf2qUolw
 *
 * Cara Setup Singkat:
 * 1. Buka Google Sheets target -> Ekstensi -> Apps Script (proyek "Housing Analytic").
 * 2. Ganti isi Code.gs dengan seluruh file ini, lalu Simpan (Ctrl+S).
 * 3. Jalankan fungsi `setupDatabase()` sekali (Izinkan akses Google Sheets).
 *    Akun Admin awal dibuat otomatis (lihat SETUP_ADMIN.md untuk detail).
 * 4. Klik Deploy -> Kelola deployment -> Edit -> Versi baru ->
 *    Execute as: Me | Who has access: Anyone -> Deploy.
 * ============================================================================
 */

const CONFIG = {
  SPREADSHEET_ID: '1hHjv3EXgyXSNyu3P9TeIbg98KIBX7MNOTduBf2qUolw',
  DRIVE_FOLDER_NAME: 'Housing_Analytic_Dokumentasi',
  SESSION_TTL_HOURS: 24,
  APP_VERSION: '1.0.1',
  // Password awal tidak disimpan di source code; gunakan Script Property INITIAL_ADMIN_PASSWORD.
  DEFAULT_ADMIN_USER: 'admin',
  DEFAULT_ADMIN_NAME: 'Administrator Utama',
};

const SHEET_SCHEMAS = {
  Config: ['key', 'value', 'updated_at'],
  Users: [
    'user_id', 'username', 'nama_lengkap', 'password_hash', 'password_salt',
    'role', 'wilayah_akses', 'status_aktif', 'must_change_password',
    'created_at', 'updated_at'
  ],
  Sessions: ['token', 'user_id', 'username', 'role', 'wilayah_akses', 'expires_at', 'created_at'],
  Master_Wilayah: [
    'id', 'kode_wilayah', 'region', 'pic', 'status_aktif',
    'catatan', 'is_trial', 'trial_batch_id', 'created_at', 'updated_at'
  ],
  Summary_Wilayah: [
    'id', 'kode_wilayah', 'pic', 'region',
    'inv_okt_total', 'inv_okt_tercapai', 'inv_okt_selisih', 'inv_okt_baik', 'inv_okt_service', 'inv_okt_rusak',
    'inv_nov_total', 'inv_nov_tercapai', 'inv_nov_selisih', 'inv_nov_baik', 'inv_nov_service', 'inv_nov_rusak',
    'kel_okt_std', 'kel_okt_rb', 'kel_okt_rr', 'kel_okt_baik',
    'kel_nov_std', 'kel_nov_rb', 'kel_nov_rr', 'kel_nov_baik',
    'jml_gh', 'jml_cm', 'jml_c', 'jml_d', 'jml_e',
    'last_visit_date', 'keterangan', 'is_trial', 'trial_batch_id', 'updated_at'
  ],
  Master_Unit: [
    'id', 'kode_wilayah', 'nomor_rumah', 'tipe_rumah', 'kategori_mess',
    'jumlah_kamar', 'jumlah_km', 'kapasitas', 'jarak_pabrik', 'status_unit',
    'qr_id', 'catatan', 'is_trial', 'trial_batch_id', 'created_at', 'updated_at'
  ],
  Inventory_Standar: [
    'id', 'tipe_rumah', 'no_urut', 'nama_barang', 'masa_pakai',
    'spesifikasi', 'qty_standar', 'bobot', 'status_wajib', 'updated_at'
  ],
  Inventory_Detail: [
    'id', 'kode_wilayah', 'unit_id', 'nomor_rumah', 'tipe_rumah',
    'nama_barang', 'masa_pakai', 'spesifikasi', 'qty_standar', 'bobot',
    'qty_baik', 'qty_service', 'qty_rusak', 'qty_hilang', 'qty_belum_ada',
    'status_item', 'keterangan', 'periode', 'is_trial', 'trial_batch_id', 'updated_at'
  ],
  Kelayakan_Standar_Bobot: [
    'id', 'tipe_rumah', 'komponen', 'bobot', 'skor_baik', 'skor_rusak_ringan', 'skor_rusak_sedang', 'skor_rusak_berat', 'updated_at'
  ],
  Kelayakan_Detail: [
    'id', 'kode_wilayah', 'unit_id', 'nomor_rumah', 'tipe_rumah',
    'komponen', 'jumlah', 'satuan', 'rusak_berat', 'rusak_sedang', 'rusak_ringan', 'baik',
    'keterangan', 'tanggal_cek', 'foto_unit_json', 'is_trial', 'trial_batch_id', 'updated_at'
  ],
  Penghuni: [
    'id', 'kode_wilayah', 'unit_id', 'nomor_rumah', 'tipe_rumah',
    'nik', 'nama', 'jabatan', 'golongan', 'status_nikah', 'jenis_karyawan',
    'status_huni', 'butuh_rumah', 'tanggal_masuk', 'tanggal_keluar',
    'catatan', 'is_trial', 'trial_batch_id', 'updated_at', 'foto_url', 'foto_drive_file_id'
  ],
  Monitoring_Kunjungan: [
    'id', 'kode_wilayah', 'unit_id', 'tipe_rumah', 'nomor_rumah', 'temuan_json', 'tanggal_kunjungan', 'pic_visitor', 'ringkasan_temuan',
    'tindak_lanjut', 'status', 'is_trial', 'trial_batch_id', 'updated_at'
  ],
  Budget_Perbaikan: [
    'id', 'kode_wilayah', 'tahun', 'kategori', 'nominal',
    'keterangan', 'status', 'is_trial', 'trial_batch_id', 'updated_at'
  ],
  Map_Layout: [
    'id', 'kode_wilayah', 'unit_id', 'objek_id', 'label', 'jenis_objek',
    'tipe_rumah', 'pos_x', 'pos_z', 'rotasi', 'status_warna',
    'is_trial', 'trial_batch_id', 'updated_at'
  ],
  Repair_Requests: [
    'id', 'kode_wilayah', 'unit_id', 'nomor_rumah', 'pelapor',
    'kategori', 'deskripsi', 'prioritas', 'foto_url', 'status',
    'source', 'created_at', 'updated_at', 'workflow_status',
    'reporter_position', 'selfie_url', 'selfie_drive_file_id',
    'registered_name', 'registered_nik', 'registered_position', 'identity_match',
    'inventory_items_json', 'kelayakan_items_json', 'workflow_history_json', 'revision_note',
    'ktu_name', 'ktu_action', 'ktu_note', 'ktu_at',
    'hrpa_name', 'hrpa_action', 'hrpa_note', 'hrpa_at',
    'hrops_name', 'hrops_action', 'hrops_note', 'hrops_at',
    'approved_at', 'master_applied_at'
  ],
  Trial_Registry: ['trial_batch_id', 'label', 'created_by', 'created_at', 'status'],
  Audit_Log: ['id', 'timestamp', 'username', 'role', 'action', 'module', 'summary', 'details_json'],
};

const COLLECTION_TO_SHEET = {
  wilayah: 'Master_Wilayah',
  summaries: 'Summary_Wilayah',
  units: 'Master_Unit',
  inventoryTemplates: 'Inventory_Standar',
  inventoryItems: 'Inventory_Detail',
  kelayakanItems: 'Kelayakan_Detail',
  kelayakanWeights: 'Kelayakan_Standar_Bobot',
  penghuni: 'Penghuni',
  visits: 'Monitoring_Kunjungan',
  budgets: 'Budget_Perbaikan',
  mapBlocks: 'Map_Layout',
  repairRequests: 'Repair_Requests',
  trialRegistry: 'Trial_Registry',
};

const TRIAL_SHEETS = [
  'Master_Wilayah', 'Summary_Wilayah', 'Master_Unit', 'Inventory_Detail',
  'Kelayakan_Detail', 'Penghuni', 'Monitoring_Kunjungan', 'Budget_Perbaikan', 'Map_Layout'
];

// ============================================================================
// ENTRYPOINTS (HTTP GET & POST)
// ============================================================================

function doGet(e) {
  try {
    const params = (e && e.parameter) ? e.parameter : {};
    const action = String(params.action || 'ping').trim();

    if (action === 'ping') {
      const ss = getSpreadsheet_();
      return jsonResponse_({
        ok: true,
        service: 'SIM_MESS API',
        version: CONFIG.APP_VERSION,
        spreadsheetName: ss.getName(),
        serverTime: new Date().toISOString(),
        noBridgeKey: true,
      });
    }

    if (action === 'publicUnit') {
      return jsonResponse_(handlePublicUnit_(params.qr || params.unitId || ''));
    }

    if (action === 'publicQrData') {
      return jsonResponse_(handlePublicQrData_(params.qr || params.unitId || ''));
    }

    if (action === 'qrNotificationCount') {
      const session = requireSession_(params.token || '');
      if (!session.ok) return jsonResponse_(session);
      return jsonResponse_(handleQrNotificationCount_(session.user));
    }

    if (action === 'bootstrap') {
      const session = requireSession_(params.token || '');
      if (!session.ok) return jsonResponse_(session);
      return jsonResponse_(handleBootstrap_(session.user));
    }

    if (action === 'auditLogs') {
      const session = requireSession_(params.token || '', ['Admin']);
      if (!session.ok) return jsonResponse_(session);
      return jsonResponse_({ ok: true, logs: readSheetObjects_('Audit_Log').slice(-200).reverse() });
    }

    return jsonResponse_({ ok: false, error: 'Action GET tidak dikenal: ' + action });
  } catch (err) {
    return jsonResponse_({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}

function doPost(e) {
  try {
    const raw = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    const body = JSON.parse(raw);
    const action = String(body.action || '').trim();

    if (action === 'ping') {
      return jsonResponse_({ ok: true, version: CONFIG.APP_VERSION, serverTime: new Date().toISOString() });
    }

    if (action === 'login') {
      return jsonResponse_(handleLogin_(body.username, body.password));
    }

    if (action === 'logout') {
      return jsonResponse_(handleLogout_(body.token));
    }

    if (action === 'publicRepairReport') {
      return jsonResponse_(handlePublicRepairReport_(body));
    }

    if (action === 'publicQrSubmit') {
      return jsonResponse_(handlePublicQrSubmit_(body));
    }

    // Semua action tulis lain wajib session valid (tanpa Bridge Key!)
    const session = requireSession_(body.token || '');
    if (!session.ok) return jsonResponse_(session);

    if (action === 'bootstrap') {
      return jsonResponse_(handleBootstrap_(session.user));
    }

    if (action === 'qrTicketDecision') {
      return jsonResponse_(handleQrTicketDecision_(session.user, body.ticketId, body.decision, body.note));
    }

    if (action === 'changeOwnPassword') {
      return jsonResponse_(handleChangePassword_(session.user, body.oldPassword, body.newPassword));
    }

    if (action === 'batchSync') {
      return jsonResponse_(handleBatchSync_(session.user, body.changes || []));
    }

    if (action === 'deleteAllTrial') {
      if (session.user.role !== 'Admin') {
        return jsonResponse_({ ok: false, error: 'Hanya Admin yang dapat menghapus data TRIAL.' });
      }
      if (String(body.confirmText || '').trim().toUpperCase() !== 'HAPUS TRIAL') {
        return jsonResponse_({ ok: false, error: 'Konfirmasi tidak valid. Ketik HAPUS TRIAL.' });
      }
      return jsonResponse_(handleDeleteAllTrial_(session.user));
    }

    if (action === 'saveUser') {
      if (session.user.role !== 'Admin') {
        return jsonResponse_({ ok: false, error: 'Hanya Admin yang dapat mengelola akun.' });
      }
      return jsonResponse_(handleSaveUser_(session.user, body.user));
    }

    if (action === 'deleteUser') {
      if (session.user.role !== 'Admin') {
        return jsonResponse_({ ok: false, error: 'Hanya Admin yang dapat menghapus akun.' });
      }
      return jsonResponse_(handleDeleteUser_(session.user, body.user_id));
    }

    if (action === 'listUsers') {
      if (session.user.role !== 'Admin') {
        return jsonResponse_({ ok: false, error: 'Hanya Admin yang dapat melihat daftar akun.' });
      }
      return jsonResponse_({ ok: true, users: sanitizeUsers_(readSheetObjects_('Users')) });
    }

    if (action === 'uploadPhoto') {
      return jsonResponse_(handleUploadPhoto_(session.user, body.fileName, body.mimeType, body.base64));
    }

    if (action === 'setupDatabase') {
      if (session.user.role !== 'Admin') {
        return jsonResponse_({ ok: false, error: 'Hanya Admin yang dapat menjalankan setup database.' });
      }
      return jsonResponse_(setupDatabase());
    }

    return jsonResponse_({ ok: false, error: 'Action POST tidak dikenal: ' + action });
  } catch (err) {
    return jsonResponse_({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}

// ============================================================================
// SETUP DATABASE (Jalankan manual 1x dari editor Apps Script)
// ============================================================================

function setupDatabase() {
  const ss = getSpreadsheet_();
  const createdSheets = [];

  Object.keys(SHEET_SCHEMAS).forEach(function (sheetName) {
    const headers = SHEET_SCHEMAS[sheetName];
    let sheet = ss.getSheetByName(sheetName);
    if (!sheet) {
      sheet = ss.insertSheet(sheetName);
      createdSheets.push(sheetName);
    }
    if (sheet.getLastRow() === 0) {
      sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
      sheet.getRange(1, 1, 1, headers.length)
        .setFontWeight('bold')
        .setBackground('#065F46')
        .setFontColor('#FFFFFF');
      sheet.setFrozenRows(1);
    } else {
      // Pastikan kolom header baru ter-append jika ada pembaruan skema
      const existing = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(String);
      const missing = headers.filter(function (h) { return existing.indexOf(h) === -1; });
      if (missing.length > 0) {
        sheet.getRange(1, existing.length + 1, 1, missing.length).setValues([missing]);
      }
    }
  });

  // Buat akun Admin awal bila Users masih kosong
  const users = readSheetObjects_('Users');
  if (users.length === 0) {
    const salt = generateSalt_();
    const passProp = PropertiesService.getScriptProperties().getProperty('INITIAL_ADMIN_PASSWORD');
    const initialPass = String(passProp || '');
    if (initialPass.length < 10) {
      throw new Error('Users masih kosong. Isi Script Property INITIAL_ADMIN_PASSWORD dengan password minimal 10 karakter sebelum membuat Admin awal.');
    }
    const now = new Date().toISOString();
    appendObject_('Users', {
      user_id: 'USR-ADMIN-01',
      username: CONFIG.DEFAULT_ADMIN_USER,
      nama_lengkap: CONFIG.DEFAULT_ADMIN_NAME,
      password_hash: sha256Hex_(salt + ':' + initialPass),
      password_salt: salt,
      role: 'Admin',
      wilayah_akses: 'ALL',
      status_aktif: 'Aktif',
      must_change_password: true,
      created_at: now,
      updated_at: now,
    });
    logAudit_('SYSTEM', 'System', 'SETUP_ADMIN', 'Users', 'Akun admin awal dibuat otomatis', { username: CONFIG.DEFAULT_ADMIN_USER });
  }

  // Tambahkan master 22 wilayah awal hanya jika belum ada. Baris lama tidak dihapus;
  // lakukan backup dan migrasi terpisah sebelum membersihkan data lama.
  ensureDefaultTerritories_();

  Logger.log('Setup selesai. Sheet baru: ' + JSON.stringify(createdSheets));
  return { ok: true, createdSheets: createdSheets, spreadsheetName: ss.getName() };
}

function defaultTerritoryCodes_() {
  return ['K05','K06','K07','K09','K10','K11','K12','K13','K14','K15','K18','K19','K21','K23','K24','K25','K26','K27','K28','K29','K33','K34'];
}

function isValidTerritoryCode_(code) {
  return /^K\d{2}$/.test(String(code || '').trim().toUpperCase());
}

function normalizeRole_(role) {
  const raw = String(role || '').trim();
  const upper = raw.toUpperCase();
  if (upper === 'PA' || upper === 'HRPA') return 'HRPA';
  if (upper === 'HROPS') return 'HROPS';
  if (upper === 'ADMIN') return 'Admin';
  if (upper === 'KTU') return 'KTU';
  if (upper === 'VIEWER') return 'Viewer';
  return raw;
}

function isGlobalTerritoryRole_(role) {
  const r = normalizeRole_(role);
  return r === 'Admin' || r === 'HRPA' || r === 'HROPS';
}

function effectiveWilayahAccess_(role, rawAccess) {
  const r = normalizeRole_(role);
  if (isGlobalTerritoryRole_(r)) return 'ALL';
  const codes = String(rawAccess || '').split(',').map(function (x) { return x.trim().toUpperCase(); })
    .filter(function (x) { return isValidTerritoryCode_(x); });
  return codes.join(',');
}

function ensureDefaultTerritories_() {
  const existing = readSheetObjects_('Master_Wilayah');
  const codes = {};
  existing.forEach(function (row) { codes[String(row.kode_wilayah || '').trim().toUpperCase()] = true; });
  const now = new Date().toISOString();
  defaultTerritoryCodes_().forEach(function (code) {
    if (codes[code]) return;
    appendObject_('Master_Wilayah', {
      id: 'WIL-' + code,
      kode_wilayah: code,
      region: 'Lainnya',
      pic: '',
      status_aktif: 'Aktif',
      catatan: '',
      is_trial: false,
      trial_batch_id: '',
      created_at: now,
      updated_at: now,
    });
  });
}

// ============================================================================
// AUTH & SESSION (SHA-256 + Salt + Sheet Sessions)
// ============================================================================

function handleLogin_(username, password) {
  const uname = String(username || '').trim().toLowerCase();
  const pass = String(password || '');
  if (!uname || !pass) {
    return { ok: false, error: 'Username dan password wajib diisi.' };
  }

  const users = readSheetObjects_('Users');
  if (users.length === 0) {
    setupDatabase();
  }
  const freshUsers = readSheetObjects_('Users');
  const found = freshUsers.find(function (u) {
    return String(u.username || '').trim().toLowerCase() === uname;
  });

  if (!found || String(found.status_aktif || '').toLowerCase() !== 'aktif') {
    return { ok: false, error: 'Akun tidak ditemukan atau sudah dinonaktifkan.' };
  }

  const expected = String(found.password_hash || '');
  const salt = String(found.password_salt || '');
  const computed = sha256Hex_(salt + ':' + pass);
  if (computed !== expected) {
    return { ok: false, error: 'Username atau password salah.' };
  }

  const normalizedRole = normalizeRole_(found.role);
  const effectiveAccess = effectiveWilayahAccess_(normalizedRole, found.wilayah_akses);
  if (normalizedRole === 'KTU' && !effectiveAccess) {
    return { ok: false, error: 'Akun KTU belum memiliki wilayah penugasan yang valid. Hubungi Admin.' };
  }

  const token = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  const now = new Date();
  const exp = new Date(now.getTime() + CONFIG.SESSION_TTL_HOURS * 3600 * 1000);

  appendObject_('Sessions', {
    token: token,
    user_id: found.user_id,
    username: found.username,
    role: normalizedRole,
    wilayah_akses: effectiveAccess,
    expires_at: exp.toISOString(),
    created_at: now.toISOString(),
  });

  logAudit_(found.username, normalizedRole, 'LOGIN', 'Auth', 'Login berhasil', { wilayah_akses: effectiveAccess });

  return {
    ok: true,
    token: token,
    expiresAt: exp.toISOString(),
    user: {
      user_id: found.user_id,
      username: found.username,
      nama_lengkap: found.nama_lengkap,
      role: normalizedRole,
      wilayah_akses: effectiveAccess,
      status_aktif: found.status_aktif,
      must_change_password: String(found.must_change_password) === 'true' || found.must_change_password === true,
    },
  };
}

function handleLogout_(token) {
  if (!token) return { ok: true };
  deleteRowsByKey_('Sessions', 'token', function (v) { return String(v) === String(token); });
  return { ok: true };
}

function requireSession_(token, allowedRoles) {
  if (!token) return { ok: false, code: 'UNAUTHORIZED', error: 'Sesi tidak ditemukan. Silakan login kembali.' };
  const sessions = readSheetObjects_('Sessions');
  const s = sessions.find(function (row) { return String(row.token) === String(token); });
  if (!s) return { ok: false, code: 'UNAUTHORIZED', error: 'Sesi tidak valid atau sudah logout.' };

  if (new Date(s.expires_at).getTime() < Date.now()) {
    deleteRowsByKey_('Sessions', 'token', function (v) { return String(v) === String(token); });
    return { ok: false, code: 'EXPIRED', error: 'Sesi telah kedaluwarsa. Silakan login ulang.' };
  }

  if (allowedRoles && allowedRoles.length > 0 && allowedRoles.indexOf(normalizeRole_(s.role)) === -1) {
    return { ok: false, code: 'FORBIDDEN', error: 'Akses ditolak untuk peran ' + s.role };
  }

  return {
    ok: true,
    user: {
      user_id: s.user_id,
      username: s.username,
      role: normalizeRole_(s.role),
      wilayah_akses: effectiveWilayahAccess_(s.role, s.wilayah_akses),
    },
  };
}

function handleChangePassword_(user, oldPass, newPass) {
  if (!newPass || String(newPass).length < 6) {
    return { ok: false, error: 'Password baru minimal 6 karakter.' };
  }
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const sheet = getSheet_('Users');
    const data = sheet.getDataRange().getValues();
    const headers = data[0].map(String);
    const idxId = headers.indexOf('user_id');
    const idxHash = headers.indexOf('password_hash');
    const idxSalt = headers.indexOf('password_salt');
    const idxMust = headers.indexOf('must_change_password');
    const idxUpd = headers.indexOf('updated_at');

    for (let i = 1; i < data.length; i++) {
      if (String(data[i][idxId]) === String(user.user_id)) {
        const currentSalt = String(data[i][idxSalt]);
        const currentHash = String(data[i][idxHash]);
        if (sha256Hex_(currentSalt + ':' + String(oldPass || '')) !== currentHash) {
          return { ok: false, error: 'Password lama tidak sesuai.' };
        }
        const newSalt = generateSalt_();
        sheet.getRange(i + 1, idxSalt + 1).setValue(newSalt);
        sheet.getRange(i + 1, idxHash + 1).setValue(sha256Hex_(newSalt + ':' + String(newPass)));
        if (idxMust >= 0) sheet.getRange(i + 1, idxMust + 1).setValue(false);
        if (idxUpd >= 0) sheet.getRange(i + 1, idxUpd + 1).setValue(new Date().toISOString());
        logAudit_(user.username, user.role, 'CHANGE_PASSWORD', 'Users', 'Password diperbarui', {});
        return { ok: true };
      }
    }
    return { ok: false, error: 'Akun tidak ditemukan.' };
  } finally {
    lock.releaseLock();
  }
}

// ============================================================================
// BOOTSTRAP READ
// ============================================================================

function isTrialRecord_(row) {
  if (!row || typeof row !== 'object') return false;

  var flag = String(
    row.is_trial === undefined || row.is_trial === null
      ? ''
      : row.is_trial
  ).trim().toLowerCase();

  var batchId = String(
    row.trial_batch_id === undefined || row.trial_batch_id === null
      ? ''
      : row.trial_batch_id
  ).trim();

  return ['true', '1', 'yes', 'ya'].indexOf(flag) !== -1 || batchId !== '';
}

function filterNonTrialForRole_(rows, role) {
  var list = Array.isArray(rows) ? rows : [];

  if (role === 'Admin') return list;

  return list.filter(function (row) {
    return !isTrialRecord_(row);
  });
}
function handleBootstrap_(user) {
  const role = normalizeRole_(user.role);
  const access = effectiveWilayahAccess_(role, user.wilayah_akses);
  const allowed = access.split(',').map(function (x) { return x.trim(); }).filter(Boolean);
  const canSeeAll = isGlobalTerritoryRole_(role);

  function filterByWilayah(arr) {
    return arr.filter(function (row) {
      const code = String(row.kode_wilayah || '').trim().toUpperCase();
      if (!isValidTerritoryCode_(code)) return false;
      return canSeeAll || allowed.indexOf(code) !== -1;
    });
  }

  function filterVisible(arr) {
    return filterNonTrialForRole_(filterByWilayah(arr), role);
  }

  const wilayah = filterVisible(readSheetObjects_('Master_Wilayah'))
    .filter(function (row) { return String(row.status_aktif || 'Aktif').toLowerCase() === 'aktif'; });

  return {
    ok: true,
    serverTime: new Date().toISOString(),
    data: {
      wilayah: wilayah,
      summaries: filterVisible(readSheetObjects_('Summary_Wilayah')),
      units: filterVisible(readSheetObjects_('Master_Unit')),
      inventoryTemplates: (role === 'Admin' || role === 'HROPS') ? filterNonTrialForRole_(readSheetObjects_('Inventory_Standar'), role) : [],
      inventoryItems: filterVisible(readSheetObjects_('Inventory_Detail')),
      kelayakanItems: filterVisible(readSheetObjects_('Kelayakan_Detail')),
      // Konfigurasi bobot dibaca untuk kalkulasi skor operasional; UI pengelolaan tetap khusus Admin/HROPS.
      kelayakanWeights: filterNonTrialForRole_(readSheetObjects_('Kelayakan_Standar_Bobot'), role),
      penghuni: filterVisible(readSheetObjects_('Penghuni')),
      visits: ['Admin', 'HRPA', 'HROPS'].indexOf(role) !== -1 ? filterVisible(readSheetObjects_('Monitoring_Kunjungan')) : [],
      // Budget hanya tersedia untuk Admin dan HROPS; HROPS hanya baca di frontend/backend.
      budgets: (role === 'Admin' || role === 'HROPS') ? filterVisible(readSheetObjects_('Budget_Perbaikan')) : [],
      mapBlocks: filterVisible(readSheetObjects_('Map_Layout')),
      repairRequests: filterVisible(readSheetObjects_('Repair_Requests')).map(function (ticket) {
        return sanitizeRepairTicketForRole_(ticket, role);
      }),
      trialRegistry: role === 'Admin' ? readSheetObjects_('Trial_Registry') : [],
      users: role === 'Admin' ? sanitizeUsers_(readSheetObjects_('Users')) : [],
      auditLogs: role === 'Admin' ? readSheetObjects_('Audit_Log').slice(-150).reverse() : [],
    },
  };
}

// ============================================================================
// BATCH SYNC (NON-AUTOSAVE DRAFT COMMIT)
// ============================================================================

function handleBatchSync_(user, changes) {
  const role = normalizeRole_(user.role);
  if (role === 'Viewer') {
    return { ok: false, error: 'Akun Viewer tidak memiliki izin menyimpan perubahan.' };
  }
  if (!Array.isArray(changes) || changes.length === 0) {
    return { ok: true, results: [], summary: { total: 0, success: 0, failed: 0 } };
  }

  const access = effectiveWilayahAccess_(role, user.wilayah_akses);
  const allowed = access.split(',').map(function (x) { return x.trim(); }).filter(Boolean);
  const canSeeAll = isGlobalTerritoryRole_(role);

  const lock = LockService.getScriptLock();
  lock.waitLock(25000);
  const results = [];
  let successCount = 0;
  let failedCount = 0;

  try {
    changes.forEach(function (ch) {
      const sheetName = COLLECTION_TO_SHEET[ch.collection];
      if (!sheetName) {
        failedCount++;
        results.push({ id: ch.id, collection: ch.collection, op: ch.op, ok: false, error: 'Koleksi tidak valid' });
        return;
      }

      if (ch.collection === 'trialRegistry' && role !== 'Admin') {
        failedCount++;
        results.push({
          id: ch.id,
          collection: ch.collection,
          op: ch.op,
          ok: false,
          error: 'Trial Registry hanya dapat dikelola oleh Admin.'
        });
        return;
      }

      // Semua perubahan tiket QR wajib melewati fungsi workflow khusus agar
      // akun tidak dapat melompati tahapan approval melalui batchSync.
      if (ch.collection === 'repairRequests') {
        failedCount++;
        results.push({
          id: ch.id,
          collection: ch.collection,
          op: ch.op,
          ok: false,
          error: 'Tiket QR hanya dapat diubah melalui proses persetujuan KTU → HRPA → HROPS.'
        });
        return;
      }

      const payload = ch.data || {};
      let kode = String(payload.kode_wilayah || ch.kode_wilayah || '').trim().toUpperCase();
      let existingRecord = null;

      const targetRecordId = String(
        ch.op === 'delete'
          ? (ch.recordId || '')
          : (payload.id || ch.recordId || '')
      ).trim();

      if (
        ch.collection !== 'wilayah' &&
        targetRecordId &&
        (role !== 'Admin' || ch.op === 'delete')
      ) {
        existingRecord = readSheetObjects_(sheetName).find(function (row) {
          return String(row.id || '') === targetRecordId;
        }) || null;
      }

      if (ch.op === 'delete' && existingRecord) {
        kode = String(existingRecord.kode_wilayah || '').trim().toUpperCase();
      }

      if (
        role !== 'Admin' &&
        (isTrialRecord_(payload) || isTrialRecord_(existingRecord))
      ) {
        failedCount++;
        results.push({
          id: ch.id,
          collection: ch.collection,
          op: ch.op,
          ok: false,
          error: 'Data TRIAL hanya dapat diubah atau dihapus oleh Admin.'
        });
        return;
      }

      if (
        ch.collection === 'visits' &&
        ['Admin', 'HRPA', 'HROPS'].indexOf(role) === -1
      ) {
        failedCount++;
        results.push({
          id: ch.id,
          collection: ch.collection,
          op: ch.op,
          ok: false,
          error: 'Riwayat Kunjungan hanya dapat dikelola oleh Admin, HRPA, dan HROPS.'
        });
        return;
      }

      if (['inventoryTemplates', 'kelayakanWeights'].indexOf(ch.collection) !== -1 && role !== 'Admin') {
        failedCount++;
        results.push({ id: ch.id, collection: ch.collection, op: ch.op, ok: false, error: 'Hanya Admin yang dapat mengubah master standar inventaris/kelayakan.' });
        return;
      }
      if (ch.collection === 'summaries' && role !== 'Admin') {
        failedCount++;
        results.push({ id: ch.id, collection: ch.collection, op: ch.op, ok: false, error: 'Hanya Admin yang dapat mengubah rekap ringkasan.' });
        return;
      }
      if (role === 'HROPS' && !['visits', 'repairRequests'].includes(ch.collection)) {
        failedCount++;
        results.push({ id: ch.id, collection: ch.collection, op: ch.op, ok: false, error: 'Role HROPS hanya dapat menulis catatan monitoring/penanganan yang diizinkan.' });
        return;
      }

      if (ch.collection === 'wilayah') {
        if (role !== 'Admin') {
          failedCount++;
          results.push({ id: ch.id, collection: ch.collection, op: ch.op, ok: false, error: 'Hanya Admin yang dapat mengelola Master Wilayah.' });
          return;
        }
        if (ch.op === 'delete') {
          failedCount++;
          results.push({ id: ch.id, collection: ch.collection, op: ch.op, ok: false, error: 'Wilayah tidak boleh dihapus. Ubah status menjadi Nonaktif.' });
          return;
        }
        if (!isValidTerritoryCode_(kode)) {
          failedCount++;
          results.push({ id: ch.id, collection: ch.collection, op: ch.op, ok: false, error: 'Kode wilayah harus mengikuti format K00, misalnya K39.' });
          return;
        }
        const allTerritories = readSheetObjects_('Master_Wilayah');
        const duplicate = allTerritories.find(function (row) {
          return String(row.kode_wilayah || '').trim().toUpperCase() === kode && String(row.id || '') !== String(ch.recordId || payload.id || '');
        });
        if (duplicate) {
          failedCount++;
          results.push({ id: ch.id, collection: ch.collection, op: ch.op, ok: false, error: 'Kode wilayah sudah terdaftar.' });
          return;
        }
      }

      if (ch.collection === 'budgets' && role !== 'Admin') {
        failedCount++;
        results.push({ id: ch.id, collection: ch.collection, op: ch.op, ok: false, error: 'Hanya Admin yang dapat mengubah data Budget. HROPS hanya memiliki akses baca.' });
        return;
      }

      const territoryScopedCollections = ['summaries', 'units', 'inventoryItems', 'kelayakanItems', 'penghuni', 'visits', 'budgets', 'mapBlocks', 'repairRequests'];
      if (territoryScopedCollections.indexOf(ch.collection) !== -1 && !kode) {
        failedCount++;
        results.push({ id: ch.id, collection: ch.collection, op: ch.op, ok: false, error: 'Kode wilayah wajib dicantumkan untuk perubahan data operasional.' });
        return;
      }
      if (kode && !isValidTerritoryCode_(kode)) {
        failedCount++;
        results.push({ id: ch.id, collection: ch.collection, op: ch.op, ok: false, error: 'Kode wilayah tidak valid atau sudah tidak digunakan. Gunakan kode K00.' });
        return;
      }

      if (!canSeeAll && kode && allowed.indexOf(kode) === -1) {
        failedCount++;
        results.push({ id: ch.id, collection: ch.collection, op: ch.op, ok: false, error: 'Tidak punya akses wilayah ' + kode });
        return;
      }

      try {
        if (ch.op === 'upsert') {
          const obj = Object.assign({}, payload, { id: String(payload.id || ch.recordId || Utilities.getUuid()), updated_at: new Date().toISOString() });
          upsertObject_(sheetName, 'id', obj);
          successCount++;
          results.push({ id: ch.id, recordId: obj.id, collection: ch.collection, op: ch.op, ok: true });
        } else if (ch.op === 'delete') {
          deleteRowsByKey_(sheetName, 'id', function (v) { return String(v) === String(ch.recordId); });
          successCount++;
          results.push({ id: ch.id, recordId: ch.recordId, collection: ch.collection, op: ch.op, ok: true });
        } else {
          failedCount++;
          results.push({ id: ch.id, collection: ch.collection, op: ch.op, ok: false, error: 'Operasi tidak dikenal' });
        }
      } catch (innerErr) {
        failedCount++;
        results.push({ id: ch.id, collection: ch.collection, op: ch.op, ok: false, error: String(innerErr.message || innerErr) });
      }
    });

    logAudit_(
      user.username,
      user.role,
      'BATCH_SYNC',
      'DraftCommit',
      'Sinkronisasi batch: ' + successCount + ' berhasil, ' + failedCount + ' gagal',
      { total: changes.length, success: successCount, failed: failedCount }
    );

    return {
      ok: failedCount === 0,
      results: results,
      summary: { total: changes.length, success: successCount, failed: failedCount },
      serverTime: new Date().toISOString(),
    };
  } finally {
    lock.releaseLock();
  }
}

// ============================================================================
// ATOMIC DELETE ALL TRIAL DATA (Admin Only)
// ============================================================================

function handleDeleteAllTrial_(user) {
  const lock = LockService.getScriptLock();
  lock.waitLock(25000);
  const removed = {};
  let totalRemoved = 0;

  try {
    TRIAL_SHEETS.forEach(function (sheetName) {
      const sheet = getSheet_(sheetName);
      if (!sheet || sheet.getLastRow() <= 1) {
        removed[sheetName] = 0;
        return;
      }
      const data = sheet.getDataRange().getValues();
      const headers = data[0].map(String);
      const idxTrial = headers.indexOf('is_trial');
      const idxBatch = headers.indexOf('trial_batch_id');
      if (idxTrial === -1 && idxBatch === -1) {
        removed[sheetName] = 0;
        return;
      }

      const kept = [data[0]];
      let delCount = 0;
      for (let i = 1; i < data.length; i++) {
        const isTrialVal = idxTrial >= 0 ? data[i][idxTrial] : false;
        const batchVal = idxBatch >= 0 ? String(data[i][idxBatch] || '').trim() : '';
        const isTrial = isTrialVal === true || String(isTrialVal).toLowerCase() === 'true' || batchVal !== '';
        if (isTrial) {
          delCount++;
        } else {
          kept.push(data[i]);
        }
      }

      if (delCount > 0) {
        sheet.clearContents();
        sheet.getRange(1, 1, kept.length, kept[0].length).setValues(kept);
      }
      removed[sheetName] = delCount;
      totalRemoved += delCount;
    });

    // Kosongkan Trial_Registry
    const reg = getSheet_('Trial_Registry');
    if (reg && reg.getLastRow() > 1) {
      reg.deleteRows(2, reg.getLastRow() - 1);
    }

    logAudit_(
      user.username,
      user.role,
      'DELETE_ALL_TRIAL',
      'TrialIsolation',
      'Menghapus ' + totalRemoved + ' baris data TRIAL secara atomik',
      removed
    );

    return { ok: true, totalRemoved: totalRemoved, removedBySheet: removed };
  } finally {
    lock.releaseLock();
  }
}

// ============================================================================
// PUBLIC QR ROUTE (Tanpa Login)
// ============================================================================

function handlePublicUnit_(qrOrId) {
  const key = String(qrOrId || '').trim();
  if (!key) return { ok: false, error: 'Kode QR tidak valid.' };
  const units = readSheetObjects_('Master_Unit');
  const unit = units.find(function (u) {
    return String(u.qr_id || '') === key || String(u.id || '') === key || String(u.nomor_rumah || '') === key;
  });
  if (!unit) return { ok: false, error: 'Unit tidak ditemukan untuk QR: ' + key };
  return {
    ok: true,
    unit: {
      id: unit.id,
      kode_wilayah: unit.kode_wilayah,
      nomor_rumah: unit.nomor_rumah,
      tipe_rumah: unit.tipe_rumah,
      kategori_mess: unit.kategori_mess,
      qr_id: unit.qr_id,
    },
  };
}

function handlePublicRepairReport_(body) {
  const unitId = String(body.unit_id || '').trim();
  const kode = String(body.kode_wilayah || '').trim();
  const deskripsi = String(body.deskripsi || '').trim();
  if (!kode || !deskripsi) {
    return { ok: false, error: 'Kode wilayah dan deskripsi kerusakan wajib diisi.' };
  }

  let fotoUrl = '';
  if (body.photoBase64) {
    const up = saveBase64ToDrive_('QR_' + kode + '_' + Date.now() + '.jpg', body.photoMimeType || 'image/jpeg', body.photoBase64);
    if (up.ok) fotoUrl = up.url;
  }

  const now = new Date().toISOString();
  const rec = {
    id: 'RPR-' + Date.now().toString(36).toUpperCase(),
    kode_wilayah: kode,
    unit_id: unitId,
    nomor_rumah: String(body.nomor_rumah || ''),
    pelapor: String(body.pelapor || 'Laporan QR'),
    kategori: String(body.kategori || 'Kerusakan Bangunan'),
    deskripsi: deskripsi,
    prioritas: String(body.prioritas || 'Sedang'),
    foto_url: fotoUrl,
    status: 'Baru',
    source: 'QR_PUBLIC',
    created_at: now,
    updated_at: now,
  };
  appendObject_('Repair_Requests', rec);
  logAudit_('PUBLIC_QR', 'Public', 'QR_REPAIR_REPORT', 'Repair_Requests', 'Laporan kerusakan baru ' + kode + ' ' + rec.nomor_rumah, { id: rec.id });
  return { ok: true, report: rec };
}

// ============================================================================
// MULTI-STEP PUBLIC QR TICKETS + ROLE-BASED APPROVAL
// ============================================================================

function qrNumber_(value) {
  var n = Number(value);
  return isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

function qrNormalizeName_(value) {
  return String(value || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function qrParseJsonArray_(value) {
  try {
    var parsed = JSON.parse(String(value || '[]'));
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    return [];
  }
}

function qrActiveTicketStatus_(status) {
  return ['PENDING_KTU', 'PENDING_HRPA', 'PENDING_HROPS', 'REVISION_KTU'].indexOf(String(status || '').toUpperCase()) !== -1;
}

function qrGetUnit_(qr) {
  var key = String(qr || '').trim();
  if (!key) return null;
  return readSheetObjects_('Master_Unit').find(function (unit) {
    return String(unit.qr_id || '') === key || String(unit.id || '') === key;
  }) || null;
}

function qrReservedQty_(unitId, itemId, itemKind, actionType) {
  var total = 0;
  readSheetObjects_('Repair_Requests').forEach(function (ticket) {
    if (String(ticket.unit_id) !== String(unitId) || !qrActiveTicketStatus_(ticket.workflow_status)) return;
    var lines = qrParseJsonArray_(itemKind === 'INVENTARIS' ? ticket.inventory_items_json : ticket.kelayakan_items_json);
    lines.forEach(function (line) {
      if (String(line.item_id) !== String(itemId)) return;
      // Tiket lama tidak memiliki action_type; perlakukan sebagai Perbaikan.
      var lineAction = String(line.action_type || 'PERBAIKAN').toUpperCase();
      if (actionType === 'PENGADAAN' && lineAction === 'PENGADAAN') {
        total += qrNumber_(line.qty_pengadaan);
      } else if (actionType === 'PERBAIKAN' && lineAction !== 'PENGADAAN') {
        total += qrNumber_(line.qty_baik) + qrNumber_(line.qty_rusak_ringan) + qrNumber_(line.qty_rusak_berat);
      }
    });
  });
  return total;
}

function qrInventoryPhysicalQty_(item) {
  return qrNumber_(item.qty_baik) + qrNumber_(item.qty_service) + qrNumber_(item.qty_rusak) + qrNumber_(item.qty_hilang);
}

function qrInventoryAvailable_(item, unitId) {
  // Hanya unit yang saat ini berkondisi Baik yang dapat diajukan untuk Perbaikan.
  return Math.max(0, qrNumber_(item.qty_baik) - qrReservedQty_(unitId, item.id, 'INVENTARIS', 'PERBAIKAN'));
}

function qrInventoryProcurementAvailable_(item, unitId) {
  var standardQty = qrNumber_(item.qty_standar);
  var shortage = Math.max(qrNumber_(item.qty_belum_ada), standardQty - qrInventoryPhysicalQty_(item));
  return Math.max(0, shortage - qrReservedQty_(unitId, item.id, 'INVENTARIS', 'PENGADAAN'));
}

function qrKelayakanClassifiedQty_(item) {
  return qrNumber_(item.baik) + qrNumber_(item.rusak_ringan) + qrNumber_(item.rusak_sedang) + qrNumber_(item.rusak_berat);
}

function qrKelayakanAvailable_(item, unitId) {
  // Komponen yang dapat dilaporkan untuk perbaikan adalah bagian yang masih Baik.
  return Math.max(0, qrNumber_(item.baik) - qrReservedQty_(unitId, item.id, 'KELAYAKAN', 'PERBAIKAN'));
}

function qrKelayakanProcurementAvailable_(item, unitId) {
  var shortage = Math.max(0, qrNumber_(item.jumlah) - qrKelayakanClassifiedQty_(item));
  return Math.max(0, shortage - qrReservedQty_(unitId, item.id, 'KELAYAKAN', 'PENGADAAN'));
}

function handlePublicQrData_(qr) {
  var unit = qrGetUnit_(qr);
  if (!unit) return { ok: false, error: 'QR tidak terdaftar atau unit rumah tidak ditemukan.' };
  var inventory = readSheetObjects_('Inventory_Detail').filter(function (item) {
    return String(item.unit_id) === String(unit.id);
  }).map(function (item) {
    return {
      id: String(item.id), name: String(item.nama_barang || ''), system_qty: qrNumber_(item.qty_standar),
      good_qty: qrNumber_(item.qty_baik),
      available_qty: qrInventoryAvailable_(item, unit.id),
      procurement_qty: qrInventoryProcurementAvailable_(item, unit.id),
      masa_pakai: String(item.masa_pakai || ''),
      spesifikasi: String(item.spesifikasi || ''), satuan: 'Unit'
    };
  });
  var eligibility = readSheetObjects_('Kelayakan_Detail').filter(function (item) {
    return String(item.unit_id) === String(unit.id);
  }).map(function (item) {
    return {
      id: String(item.id), name: String(item.komponen || ''), system_qty: qrNumber_(item.jumlah),
      good_qty: qrNumber_(item.baik),
      available_qty: qrKelayakanAvailable_(item, unit.id),
      procurement_qty: qrKelayakanProcurementAvailable_(item, unit.id),
      masa_pakai: '', spesifikasi: '', satuan: String(item.satuan || 'Unit')
    };
  });
  return {
    ok: true,
    unit: {
      id: String(unit.id), kode_wilayah: String(unit.kode_wilayah || ''),
      nomor_rumah: String(unit.nomor_rumah || ''), tipe_rumah: String(unit.tipe_rumah || ''),
      kategori_mess: String(unit.kategori_mess || ''), kapasitas: qrNumber_(unit.kapasitas), qr_id: String(unit.qr_id || '')
    },
    inventory: inventory,
    eligibility: eligibility
  };
}

function qrSaveImage_(dataUrl, fileName) {
  if (!dataUrl) return { ok: true, id: '', url: '' };
  if (String(dataUrl).length > 11500000) return { ok: false, error: 'Ukuran foto terlalu besar. Gunakan foto di bawah 8 MB.' };
  var mime = 'image/jpeg';
  var match = String(dataUrl).match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,/);
  if (match) mime = match[1];
  return saveBase64ToDrive_(fileName, mime, dataUrl);
}

function qrNormalizeLines_(rawLines, kind, unitId) {
  var rows = Array.isArray(rawLines) ? rawLines : [];
  var sheetName = kind === 'INVENTARIS' ? 'Inventory_Detail' : 'Kelayakan_Detail';
  var masterRows = readSheetObjects_(sheetName).filter(function (row) { return String(row.unit_id) === String(unitId); });
  var byId = {};
  masterRows.forEach(function (row) { byId[String(row.id)] = row; });
  var groupedRepair = {};
  var groupedProcurement = {};
  var normalized = [];

  rows.forEach(function (raw, index) {
    var id = String(raw.item_id || '').trim();
    var master = byId[id];
    if (!id || !master) throw new Error('Item laporan ' + (index + 1) + ' tidak terdaftar pada unit ini.');
    var actionType = String(raw.action_type || 'PERBAIKAN').toUpperCase();
    if (['PERBAIKAN', 'PENGADAAN'].indexOf(actionType) === -1) throw new Error('Jenis pengajuan tidak valid untuk ' + (index + 1) + '.');
    var good = qrNumber_(raw.qty_baik);
    var light = qrNumber_(raw.qty_rusak_ringan);
    var heavy = qrNumber_(raw.qty_rusak_berat);
    var addQty = qrNumber_(raw.qty_pengadaan);
    var requested = actionType === 'PENGADAAN' ? addQty : good + light + heavy;
    if (requested < 1) return;
    if (!String(raw.keterangan || '').trim()) throw new Error('Keterangan wajib diisi untuk ' + String(kind === 'INVENTARIS' ? master.nama_barang : master.komponen) + '.');
    var priority = String(raw.prioritas || 'Sedang');
    if (['Rendah', 'Sedang', 'Tinggi'].indexOf(priority) === -1) throw new Error('Prioritas laporan tidak valid.');

    // Setiap baris pengajuan wajib melampirkan foto dari kamera langsung.
    var photo = String(raw.photoBase64 || '');
    var captureMethod = String(raw.photoCaptureMethod || '').toUpperCase();
    if (captureMethod !== 'CAMERA' || photo.indexOf('data:image/') !== 0) {
      throw new Error('Foto kamera wajib dilampirkan untuk ' + String(kind === 'INVENTARIS' ? master.nama_barang : master.komponen) + '. Upload file/galeri tidak diterima.');
    }

    // Batas stok/kondisi tersedia hanya dihitung sebagai catatan review HRPA/HROPS.
    // Nilai allowed tidak pernah digunakan untuk menolak pengajuan penghuni.
    var allowed;
    var standardQty = kind === 'INVENTARIS' ? qrNumber_(master.qty_standar) : qrNumber_(master.jumlah);
    var reviewWarnings = [];
    var itemLabel = String(kind === 'INVENTARIS' ? master.nama_barang : master.komponen);
    if (actionType === 'PENGADAAN') {
      if (good + light + heavy > 0) throw new Error('Untuk pengadaan, isi jumlah penambahan saja.');
      allowed = kind === 'INVENTARIS' ? qrInventoryProcurementAvailable_(master, unitId) : qrKelayakanProcurementAvailable_(master, unitId);
      groupedProcurement[id] = (groupedProcurement[id] || 0) + addQty;
      if (groupedProcurement[id] > allowed) {
        reviewWarnings.push('Jumlah pengadaan yang diajukan (' + groupedProcurement[id] + ') melebihi kekurangan standar yang tercatat saat tiket dibuat (' + allowed + '). Periksa kembali kebutuhan dan standar rumah.');
      }
      var physicalQty = kind === 'INVENTARIS' ? qrInventoryPhysicalQty_(master) : qrKelayakanClassifiedQty_(master);
      if (standardQty > 0 && physicalQty + groupedProcurement[id] > standardQty) {
        reviewWarnings.push('Total barang setelah pengadaan diperkirakan melebihi standar rumah (' + standardQty + ').');
      }
    } else {
      if (addQty > 0) throw new Error('Untuk perbaikan, isi kondisi barang saja.');
      allowed = kind === 'INVENTARIS' ? qrInventoryAvailable_(master, unitId) : qrKelayakanAvailable_(master, unitId);
      groupedRepair[id] = (groupedRepair[id] || 0) + requested;
      if (groupedRepair[id] > allowed) {
        reviewWarnings.push('Jumlah kondisi yang dilaporkan (' + groupedRepair[id] + ') melebihi unit berkondisi Baik yang tercatat tersedia saat tiket dibuat (' + allowed + '). HRPA/HROPS perlu memverifikasi jumlah aktual.');
      }
      if (standardQty > 0 && groupedRepair[id] > standardQty) {
        reviewWarnings.push('Jumlah kondisi yang dilaporkan (' + groupedRepair[id] + ') melebihi standar rumah (' + standardQty + ').');
      }
    }

    var line = {
      item_id: id,
      item_name: String(kind === 'INVENTARIS' ? master.nama_barang : master.komponen),
      item_kind: kind,
      action_type: actionType,
      system_qty: kind === 'INVENTARIS' ? qrNumber_(master.qty_standar) : qrNumber_(master.jumlah),
      available_qty: allowed,
      review_warnings: reviewWarnings,
      qty_pengadaan: actionType === 'PENGADAAN' ? addQty : 0,
      qty_baik: actionType === 'PERBAIKAN' ? good : 0,
      qty_rusak_ringan: actionType === 'PERBAIKAN' ? light : 0,
      qty_rusak_berat: actionType === 'PERBAIKAN' ? heavy : 0,
      prioritas: priority,
      keterangan: String(raw.keterangan || '').trim(),
      foto_url: '',
      foto_drive_file_id: '',
      photo_capture_method: 'CAMERA',
      photo_captured_at: String(raw.photoCapturedAt || new Date().toISOString())
    };
    var saved = qrSaveImage_(photo, 'QR_' + kind + '_' + id + '_' + Date.now() + '.jpg');
    if (!saved.ok || !saved.id || !saved.url) throw new Error(saved.error || 'Gagal menyimpan foto lampiran ke Drive.');
    line.foto_url = saved.url;
    line.foto_drive_file_id = saved.id;
    normalized.push(line);
  });
  return normalized;
}

function handlePublicQrSubmit_(body) {
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    var unit = qrGetUnit_(body.qr || body.unit_id || '');
    if (!unit) return { ok: false, error: 'QR tidak terdaftar atau unit rumah tidak ditemukan.' };
    var reporterName = String(body.reporter_name || '').trim();
    var reporterPosition = String(body.reporter_position || '').trim();
    var selfie = String(body.selfieBase64 || '');
    if (!reporterName || !reporterPosition || !selfie) {
      return { ok: false, error: 'Nama, jabatan, dan foto selfie kamera wajib dilengkapi.' };
    }
    if (selfie.indexOf('data:image/') !== 0) return { ok: false, error: 'Foto selfie tidak valid.' };

    var inventoryLines = qrNormalizeLines_(body.inventory_items || [], 'INVENTARIS', unit.id);
    var kelayakanLines = qrNormalizeLines_(body.kelayakan_items || [], 'KELAYAKAN', unit.id);
    if (!inventoryLines.length && !kelayakanLines.length) {
      return { ok: false, error: 'Isi minimal satu laporan Inventaris atau Kelayakan.' };
    }

    var residents = readSheetObjects_('Penghuni').filter(function (resident) {
      return String(resident.unit_id) === String(unit.id) && String(resident.status_huni || 'Aktif').toLowerCase() === 'aktif';
    });
    var matched = residents.find(function (resident) {
      return qrNormalizeName_(resident.nama) === qrNormalizeName_(reporterName);
    }) || null;
    var selfieSaved = qrSaveImage_(selfie, 'QR_SELFIE_' + String(unit.kode_wilayah) + '_' + String(unit.nomor_rumah) + '_' + Date.now() + '.jpg');
    if (!selfieSaved.ok) return { ok: false, error: selfieSaved.error || 'Foto selfie gagal disimpan.' };

    var now = new Date().toISOString();
    var id = 'QR-' + Date.now().toString(36).toUpperCase();
    var allLines = inventoryLines.concat(kelayakanLines);
    var categories = [];
    if (inventoryLines.length) categories.push('Inventaris');
    if (kelayakanLines.length) categories.push('Kelayakan');
    var description = allLines.map(function (line) {
      if (String(line.action_type || 'PERBAIKAN').toUpperCase() === 'PENGADAAN') {
        return line.item_name + ': Pengadaan +' + qrNumber_(line.qty_pengadaan);
      }
      return line.item_name + ': Tetap Baik ' + line.qty_baik + ', Rusak Ringan ' + line.qty_rusak_ringan + ', Rusak Berat ' + line.qty_rusak_berat;
    }).join(' | ');
    var highestPriority = allLines.some(function (line) { return line.prioritas === 'Tinggi'; }) ? 'Tinggi' :
      (allLines.some(function (line) { return line.prioritas === 'Sedang'; }) ? 'Sedang' : 'Rendah');
    var history = [{ step: 'PENGHUNI', action: 'SUBMIT', actor: reporterName, at: now, note: '' }];
    var ticket = {
      id: id,
      kode_wilayah: String(unit.kode_wilayah),
      unit_id: String(unit.id),
      nomor_rumah: String(unit.nomor_rumah),
      pelapor: reporterName,
      kategori: categories.join(' + '),
      deskripsi: description,
      prioritas: highestPriority,
      foto_url: selfieSaved.url,
      status: 'Menunggu KTU',
      source: 'QR_PUBLIC',
      created_at: now,
      updated_at: now,
      workflow_status: 'PENDING_KTU',
      reporter_position: reporterPosition,
      selfie_url: selfieSaved.url,
      selfie_drive_file_id: selfieSaved.id,
      registered_name: matched ? String(matched.nama || '') : '',
      registered_nik: matched ? String(matched.nik || '') : '',
      registered_position: matched ? String(matched.jabatan || '') : '',
      identity_match: matched ? 'COCOK' : (residents.length ? 'TIDAK_COCOK' : 'TIDAK_DITEMUKAN'),
      inventory_items_json: JSON.stringify(inventoryLines),
      kelayakan_items_json: JSON.stringify(kelayakanLines),
      workflow_history_json: JSON.stringify(history),
      revision_note: ''
    };
    appendObject_('Repair_Requests', ticket);
    logAudit_('PUBLIC_QR', 'Penghuni', 'QR_TICKET_SUBMIT', 'Repair_Requests', 'Tiket QR ' + ticket.kode_wilayah + ' ' + ticket.nomor_rumah + ' diajukan ke KTU', { id: id });
    return { ok: true, ticket: { id: id, kode_wilayah: ticket.kode_wilayah, nomor_rumah: ticket.nomor_rumah, workflow_status: ticket.workflow_status, created_at: now } };
  } catch (error) {
    return { ok: false, error: String(error && error.message ? error.message : error) };
  } finally {
    lock.releaseLock();
  }
}

function qrUserName_(user) {
  var users = readSheetObjects_('Users');
  var found = users.find(function (row) { return String(row.user_id) === String(user.user_id); });
  return String(found && found.nama_lengkap || user.username || user.user_id || 'Approver');
}

function qrUserCanAccess_(user, kodeWilayah) {
  var role = normalizeRole_(user.role);
  if (isGlobalTerritoryRole_(role)) return true;
  var allowed = effectiveWilayahAccess_(role, user.wilayah_akses).split(',').map(function (x) { return x.trim().toUpperCase(); });
  return allowed.indexOf(String(kodeWilayah || '').trim().toUpperCase()) !== -1;
}

function qrApplyApprovedLines_(ticket) {
  var inventoryLines = qrParseJsonArray_(ticket.inventory_items_json);
  var kelayakanLines = qrParseJsonArray_(ticket.kelayakan_items_json);
  inventoryLines.forEach(function (line) {
    var row = readSheetObjects_('Inventory_Detail').find(function (x) { return String(x.id) === String(line.item_id) && String(x.unit_id) === String(ticket.unit_id); });
    if (!row) throw new Error('Data inventaris ' + line.item_name + ' tidak ditemukan saat persetujuan.');
    var actionType = String(line.action_type || 'PERBAIKAN').toUpperCase();
    if (actionType === 'PENGADAAN') {
      var addQty = qrNumber_(line.qty_pengadaan);
      var physical = qrInventoryPhysicalQty_(row);
      var shortage = Math.max(qrNumber_(row.qty_belum_ada), qrNumber_(row.qty_standar) - physical);
      if (addQty < 1) throw new Error('Qty pengadaan ' + line.item_name + ' belum valid.');
      // Nilai di atas standar tetap dapat diproses setelah HRPA/HROPS meninjau peringatannya.
      row.qty_baik = qrNumber_(row.qty_baik) + addQty;
      row.qty_belum_ada = Math.max(0, shortage - addQty);
    } else {
      var light = qrNumber_(line.qty_rusak_ringan);
      var heavy = qrNumber_(line.qty_rusak_berat);
      var damaged = light + heavy;
      // Hasil review dapat melebihi stok Baik yang tercatat. Jangan membuat stok negatif;
      // semua jumlah rusak yang disetujui tetap dicatat agar data aktual dapat diperbarui.
      row.qty_baik = Math.max(0, qrNumber_(row.qty_baik) - damaged);
      row.qty_service = qrNumber_(row.qty_service) + light;
      row.qty_rusak = qrNumber_(row.qty_rusak) + heavy;
    }
    var classified = qrNumber_(row.qty_baik) + qrNumber_(row.qty_service) + qrNumber_(row.qty_rusak) + qrNumber_(row.qty_hilang) + qrNumber_(row.qty_belum_ada);
    if (classified >= qrNumber_(row.qty_standar)) row.status_item = qrNumber_(row.qty_rusak) > 0 || qrNumber_(row.qty_service) > 0 ? 'Rusak' : 'Clear';
    row.updated_at = new Date().toISOString();
    upsertObject_('Inventory_Detail', 'id', row);
  });

  kelayakanLines.forEach(function (line) {
    var row = readSheetObjects_('Kelayakan_Detail').find(function (x) { return String(x.id) === String(line.item_id) && String(x.unit_id) === String(ticket.unit_id); });
    if (!row) throw new Error('Data kelayakan ' + line.item_name + ' tidak ditemukan saat persetujuan.');
    var actionType = String(line.action_type || 'PERBAIKAN').toUpperCase();
    if (actionType === 'PENGADAAN') {
      var addQty = qrNumber_(line.qty_pengadaan);
      var shortage = Math.max(0, qrNumber_(row.jumlah) - qrKelayakanClassifiedQty_(row));
      if (addQty < 1) throw new Error('Qty pengadaan kelayakan ' + line.item_name + ' belum valid.');
      // HRPA/HROPS dapat menyetujui penambahan di atas standar setelah meninjau peringatannya.
      row.baik = qrNumber_(row.baik) + addQty;
    } else {
      var light = qrNumber_(line.qty_rusak_ringan);
      var heavy = qrNumber_(line.qty_rusak_berat);
      var damaged = light + heavy;
      // Jangan membuat jumlah Baik negatif. Jumlah rusak yang disetujui tetap dicatat.
      row.baik = Math.max(0, qrNumber_(row.baik) - damaged);
      row.rusak_ringan = qrNumber_(row.rusak_ringan) + light;
      row.rusak_berat = qrNumber_(row.rusak_berat) + heavy;
    }
    row.updated_at = new Date().toISOString();
    upsertObject_('Kelayakan_Detail', 'id', row);
  });
}

function handleQrNotificationCount_(user) {
  var role = normalizeRole_(user.role);
  if (['KTU', 'HRPA', 'HROPS'].indexOf(role) === -1) return { ok: true, count: 0 };
  var count = readSheetObjects_('Repair_Requests').filter(function (ticket) {
    if (ticket.source !== 'QR_PUBLIC' || !qrUserCanAccess_(user, ticket.kode_wilayah)) return false;
    var status = String(ticket.workflow_status || '').toUpperCase();
    if (role === 'KTU') return status === 'PENDING_KTU' || status === 'REVISION_KTU';
    if (role === 'HRPA') return status === 'PENDING_HRPA';
    return status === 'PENDING_HROPS';
  }).length;
  return { ok: true, count: count };
}

function sanitizeRepairTicketForRole_(ticket, role) {
  var out = Object.assign({}, ticket);
  if (normalizeRole_(role) === 'KTU') {
    out.registered_name = '';
    out.registered_nik = '';
    out.registered_position = '';
    out.identity_match = '';
    ['inventory_items_json', 'kelayakan_items_json'].forEach(function (field) {
      var lines = qrParseJsonArray_(out[field]);
      lines.forEach(function (line) { delete line.review_warnings; });
      out[field] = JSON.stringify(lines);
    });
  }
  return out;
}

function handleQrTicketDecision_(actor, ticketId, decision, note) {
  var role = normalizeRole_(actor.role);
  var action = String(decision || '').toUpperCase();
  var comment = String(note || '').trim();
  if (['KTU', 'HRPA', 'HROPS'].indexOf(role) === -1) return { ok: false, error: 'Role akun tidak memiliki kewenangan persetujuan tiket QR.' };
  if ((action === 'REVISION' || action === 'REJECT') && !comment) return { ok: false, error: 'Catatan wajib diisi untuk revisi atau penolakan.' };

  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    var rows = readSheetObjects_('Repair_Requests');
    var ticket = rows.find(function (row) { return String(row.id) === String(ticketId); });
    if (!ticket) return { ok: false, error: 'Tiket tidak ditemukan.' };
    if (ticket.source !== 'QR_PUBLIC' || !ticket.workflow_status) return { ok: false, error: 'Tiket ini bukan tiket QR dengan alur persetujuan baru.' };
    if (!qrUserCanAccess_(actor, ticket.kode_wilayah)) return { ok: false, error: 'Akun Anda tidak memiliki akses ke wilayah tiket ini.' };
    var status = String(ticket.workflow_status).toUpperCase();
    var expected = role === 'KTU' ? ['PENDING_KTU', 'REVISION_KTU'] : (role === 'HRPA' ? ['PENDING_HRPA'] : ['PENDING_HROPS']);
    if (expected.indexOf(status) === -1) return { ok: false, error: 'Tiket belum berada pada tahap persetujuan akun Anda.' };
    if (['SUBMIT', 'REVISION', 'REJECT', 'APPROVE'].indexOf(action) === -1) return { ok: false, error: 'Keputusan tidak valid.' };

    var now = new Date().toISOString();
    var name = qrUserName_(actor);
    var next = status;
    var fieldPrefix = role.toLowerCase();
    if (role === 'KTU') {
      if (action !== 'SUBMIT' && action !== 'REJECT') return { ok: false, error: 'KTU hanya dapat mengajukan ke HRPA atau menolak.' };
      ticket.ktu_name = name; ticket.ktu_action = action; ticket.ktu_note = comment; ticket.ktu_at = now;
      next = action === 'SUBMIT' ? 'PENDING_HRPA' : 'REJECTED';
    } else if (role === 'HRPA') {
      if (['SUBMIT', 'REVISION', 'REJECT'].indexOf(action) === -1) return { ok: false, error: 'Keputusan HRPA tidak valid.' };
      ticket.hrpa_name = name; ticket.hrpa_action = action; ticket.hrpa_note = comment; ticket.hrpa_at = now;
      next = action === 'SUBMIT' ? 'PENDING_HROPS' : (action === 'REVISION' ? 'REVISION_KTU' : 'REJECTED');
    } else {
      if (['APPROVE', 'REVISION', 'REJECT'].indexOf(action) === -1) return { ok: false, error: 'Keputusan HROPS tidak valid.' };
      ticket.hrops_name = name; ticket.hrops_action = action; ticket.hrops_note = comment; ticket.hrops_at = now;
      next = action === 'APPROVE' ? 'APPROVED' : (action === 'REVISION' ? 'REVISION_KTU' : 'REJECTED');
    }

    if (next === 'APPROVED' && !ticket.master_applied_at) {
      qrApplyApprovedLines_(ticket);
      ticket.master_applied_at = now;
      ticket.approved_at = now;
    }
    ticket.workflow_status = next;
    ticket.status = next === 'PENDING_HRPA' ? 'Menunggu HRPA' :
      next === 'PENDING_HROPS' ? 'Menunggu HROPS' :
      next === 'REVISION_KTU' ? 'Revisi KTU' :
      next === 'APPROVED' ? 'Disetujui HROPS' :
      next === 'REJECTED' ? 'Ditolak' : 'Menunggu KTU';
    if (next === 'REVISION_KTU') ticket.revision_note = comment;
    if (next !== 'REVISION_KTU' && next !== 'REJECTED') ticket.revision_note = '';
    ticket.updated_at = now;
    var history = qrParseJsonArray_(ticket.workflow_history_json);
    history.push({ step: role, action: action, actor: name, at: now, note: comment });
    ticket.workflow_history_json = JSON.stringify(history);
    upsertObject_('Repair_Requests', 'id', ticket);
    logAudit_(actor.username, role, 'QR_TICKET_' + action, 'Repair_Requests', 'Tiket ' + ticket.id + ' → ' + next, { ticketId: ticket.id, wilayah: ticket.kode_wilayah });
    return { ok: true, ticket: sanitizeRepairTicketForRole_(ticket, role) };
  } catch (error) {
    return { ok: false, error: String(error && error.message ? error.message : error) };
  } finally {
    lock.releaseLock();
  }
}

// ============================================================================
// ADMIN USER MANAGEMENT
// ============================================================================

function handleSaveUser_(actor, u) {
  if (!u || !u.username || !u.role) {
    return { ok: false, error: 'Username dan role wajib diisi.' };
  }
  const normalizedRole = normalizeRole_(u.role);
  if (['Admin', 'HRPA', 'HROPS', 'KTU'].indexOf(normalizedRole) === -1) {
    return { ok: false, error: 'Role tidak dikenal. Gunakan Admin, HRPA, HROPS, atau KTU.' };
  }
  let assignedAccess = effectiveWilayahAccess_(normalizedRole, u.wilayah_akses);
  if (normalizedRole === 'KTU') {
    if (!assignedAccess) return { ok: false, error: 'KTU wajib memiliki minimal satu wilayah penugasan yang valid.' };
    const activeCodes = readSheetObjects_('Master_Wilayah').filter(function (r) { return String(r.status_aktif || 'Aktif').toLowerCase() === 'aktif'; }).map(function (r) { return String(r.kode_wilayah || '').toUpperCase(); });
    const notFound = assignedAccess.split(',').filter(function (code) { return activeCodes.indexOf(code) === -1; });
    if (notFound.length) return { ok: false, error: 'Wilayah KTU belum terdaftar/aktif: ' + notFound.join(', ')};
  }
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const users = readSheetObjects_('Users');
    const existing = u.user_id
      ? users.find(function (x) { return String(x.user_id) === String(u.user_id); })
      : users.find(function (x) { return String(x.username).toLowerCase() === String(u.username).trim().toLowerCase(); });

    const now = new Date().toISOString();
    let record;
    if (existing) {
      let salt = existing.password_salt;
      let hash = existing.password_hash;
      if (u.new_password && String(u.new_password).trim().length >= 6) {
        salt = generateSalt_();
        hash = sha256Hex_(salt + ':' + String(u.new_password).trim());
      }
      record = {
        user_id: existing.user_id,
        username: String(u.username).trim(),
        nama_lengkap: String(u.nama_lengkap || existing.nama_lengkap),
        password_hash: hash,
        password_salt: salt,
        role: normalizedRole,
        wilayah_akses: assignedAccess,
        status_aktif: String(u.status_aktif || 'Aktif'),
        must_change_password: false,
        created_at: existing.created_at || now,
        updated_at: now,
      };
    } else {
      if (!u.new_password || String(u.new_password).trim().length < 6) {
        return { ok: false, error: 'Password awal minimal 6 karakter untuk user baru.' };
      }
      const salt = generateSalt_();
      record = {
        user_id: 'USR-' + Date.now().toString(36).toUpperCase(),
        username: String(u.username).trim(),
        nama_lengkap: String(u.nama_lengkap || u.username),
        password_hash: sha256Hex_(salt + ':' + String(u.new_password).trim()),
        password_salt: salt,
        role: normalizedRole,
        wilayah_akses: assignedAccess,
        status_aktif: String(u.status_aktif || 'Aktif'),
        must_change_password: true,
        created_at: now,
        updated_at: now,
      };
    }

    upsertObject_('Users', 'user_id', record);
    logAudit_(actor.username, actor.role, existing ? 'UPDATE_USER' : 'CREATE_USER', 'Users', 'Kelola akun ' + record.username, { role: record.role, wilayah: record.wilayah_akses });
    return { ok: true, user: sanitizeUsers_([record])[0] };
  } finally {
    lock.releaseLock();
  }
}

function handleDeleteUser_(actor, userId) {
  if (String(userId) === String(actor.user_id)) {
    return { ok: false, error: 'Tidak dapat menghapus akun sendiri.' };
  }
  deleteRowsByKey_('Users', 'user_id', function (v) { return String(v) === String(userId); });
  logAudit_(actor.username, actor.role, 'DELETE_USER', 'Users', 'Menghapus akun ' + userId, {});
  return { ok: true };
}

function handleUploadPhoto_(actor, fileName, mimeType, base64) {
  const res = saveBase64ToDrive_(fileName || ('IMG_' + Date.now() + '.jpg'), mimeType || 'image/jpeg', base64);
  if (res.ok) {
    logAudit_(actor.username, actor.role, 'UPLOAD_PHOTO', 'Drive', 'Upload foto dokumentasi', { fileName: fileName });
  }
  return res;
}

// ============================================================================
// HELPER UTILITIES
// ============================================================================

function getSpreadsheet_() {
  const propertyId = PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID');
  const spreadsheetId = String(propertyId || CONFIG.SPREADSHEET_ID || '').trim();
  if (spreadsheetId) {
    try {
      return SpreadsheetApp.openById(spreadsheetId);
    } catch (err) {
      Logger.log('Gagal membuka spreadsheet berdasarkan ID; mencoba active spreadsheet: ' + err);
    }
  }
  return SpreadsheetApp.getActiveSpreadsheet();
}

function getSheet_(name) {
  const ss = getSpreadsheet_();
  let sheet = ss.getSheetByName(name);
  if (!sheet && SHEET_SCHEMAS[name]) {
    sheet = ss.insertSheet(name);
    const headers = SHEET_SCHEMAS[name];
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function readSheetObjects_(name) {
  const sheet = getSheet_(name);
  if (!sheet || sheet.getLastRow() <= 1) return [];
  const data = sheet.getDataRange().getValues();
  const headers = data[0].map(String);
  const out = [];
  for (let i = 1; i < data.length; i++) {
    const row = data[i];
    if (row.every(function (c) { return c === '' || c === null || c === undefined; })) continue;
    const obj = {};
    for (let j = 0; j < headers.length; j++) {
      let val = row[j];
      if (val instanceof Date) val = val.toISOString();
      obj[headers[j]] = val;
    }
    out.push(obj);
  }
  return out;
}

function appendObject_(name, obj) {
  const sheet = getSheet_(name);
  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(String);
  const row = headers.map(function (h) {
    return obj[h] !== undefined && obj[h] !== null ? obj[h] : '';
  });
  sheet.appendRow(row);
}

function upsertObject_(name, keyField, obj) {
  const sheet = getSheet_(name);
  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(String);
  const keyIdx = headers.indexOf(keyField);
  const keyVal = String(obj[keyField] || '');
  const rowValues = headers.map(function (h) {
    return obj[h] !== undefined && obj[h] !== null ? obj[h] : '';
  });

  if (keyIdx >= 0 && sheet.getLastRow() > 1) {
    const keys = sheet.getRange(2, keyIdx + 1, sheet.getLastRow() - 1, 1).getValues();
    for (let i = 0; i < keys.length; i++) {
      if (String(keys[i][0]) === keyVal) {
        sheet.getRange(i + 2, 1, 1, headers.length).setValues([rowValues]);
        return;
      }
    }
  }
  sheet.appendRow(rowValues);
}

function deleteRowsByKey_(name, keyField, predicateFn) {
  const sheet = getSheet_(name);
  if (!sheet || sheet.getLastRow() <= 1) return 0;
  const data = sheet.getDataRange().getValues();
  const headers = data[0].map(String);
  const keyIdx = headers.indexOf(keyField);
  if (keyIdx === -1) return 0;
  const kept = [data[0]];
  let removed = 0;
  for (let i = 1; i < data.length; i++) {
    if (predicateFn(data[i][keyIdx])) {
      removed++;
    } else {
      kept.push(data[i]);
    }
  }
  if (removed > 0) {
    sheet.clearContents();
    sheet.getRange(1, 1, kept.length, kept[0].length).setValues(kept);
  }
  return removed;
}

function sanitizeUsers_(users) {
  return users.map(function (u) {
    return {
      user_id: u.user_id,
      username: u.username,
      nama_lengkap: u.nama_lengkap,
      role: u.role,
      wilayah_akses: u.wilayah_akses,
      status_aktif: u.status_aktif,
      must_change_password: u.must_change_password,
      created_at: u.created_at,
      updated_at: u.updated_at,
    };
  });
}

function logAudit_(username, role, action, moduleName, summary, details) {
  try {
    appendObject_('Audit_Log', {
      id: 'LOG-' + Date.now().toString(36).toUpperCase(),
      timestamp: new Date().toISOString(),
      username: username || 'SYSTEM',
      role: role || 'System',
      action: action,
      module: moduleName,
      summary: summary,
      details_json: JSON.stringify(details || {}),
    });
  } catch (e) {
    Logger.log('Audit error: ' + e);
  }
}

function saveBase64ToDrive_(fileName, mimeType, base64) {
  try {
    const folders = DriveApp.getFoldersByName(CONFIG.DRIVE_FOLDER_NAME);
    const folder = folders.hasNext() ? folders.next() : DriveApp.createFolder(CONFIG.DRIVE_FOLDER_NAME);
    const cleanB64 = String(base64).replace(/^data:[^;]+;base64,/, '');
    const blob = Utilities.newBlob(Utilities.base64Decode(cleanB64), mimeType, fileName);
    const file = folder.createFile(blob);
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    return { ok: true, id: file.getId(), url: file.getUrl() };
  } catch (e) {
    return { ok: false, error: String(e.message || e) };
  }
}

function generateSalt_() {
  return Utilities.getUuid().replace(/-/g, '').substring(0, 24);
}

function sha256Hex_(input) {
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(input), Utilities.Charset.UTF_8);
  return bytes.map(function (b) {
    const v = b < 0 ? b + 256 : b;
    return (v < 16 ? '0' : '') + v.toString(16);
  }).join('');
}

function jsonResponse_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
