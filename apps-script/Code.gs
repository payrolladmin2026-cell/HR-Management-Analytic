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
  APP_VERSION: '1.0.0',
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
    'keterangan', 'tanggal_cek', 'is_trial', 'trial_batch_id', 'updated_at'
  ],
  Penghuni: [
    'id', 'kode_wilayah', 'unit_id', 'nomor_rumah', 'tipe_rumah',
    'nik', 'nama', 'jabatan', 'golongan', 'status_nikah', 'jenis_karyawan',
    'status_huni', 'butuh_rumah', 'tanggal_masuk', 'tanggal_keluar',
    'catatan', 'is_trial', 'trial_batch_id', 'updated_at'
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
    'source', 'created_at', 'updated_at'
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

    // Semua action tulis lain wajib session valid (tanpa Bridge Key!)
    const session = requireSession_(body.token || '');
    if (!session.ok) return jsonResponse_(session);

    if (action === 'bootstrap') {
      return jsonResponse_(handleBootstrap_(session.user));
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
      repairRequests: filterVisible(readSheetObjects_('Repair_Requests')),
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
