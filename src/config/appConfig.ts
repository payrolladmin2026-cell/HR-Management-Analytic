export const APP_CONFIG = {
  APP_NAME: 'HR · Management Housing Analytic',
  APP_SHORT: 'HR',
  APP_TAGLINE: 'Management Housing Analytic',
  VERSION: '2.0.0',
  // Langsung ke Web App Google Apps Script — TANPA BRIDGE KEY
  DEFAULT_GAS_URL:
    (import.meta.env.VITE_GAS_WEBAPP_URL as string | undefined)?.trim() ||
    'https://script.google.com/macros/s/AKfycbwc17XkHoqmkg0G8LaRxTzCPK6_C-YH49a8EYfB1cpxRLbkyWiU2WW3rkAXYwYI9BFz/exec',
  WILAYAH_CODES: [
    'K05', 'K06', 'K07', 'K09', 'K10', 'K11', 'K12', 'K13', 'K14', 'K15',
    'K18', 'K19', 'K21', 'K23', 'K24', 'K25', 'K26', 'K27', 'K28', 'K29',
    'K33', 'K34',
  ] as const,
  HOUSE_TYPES: ['GH', 'CM', 'C', 'D', 'D+', 'E'] as const,
  MESS_CATEGORIES: [
    'Guest House', 'Mess CM / Manager', 'Mess Staff / Couple',
    'Mess Mandor', 'Mess Karyawan', 'Mess Single',
  ] as const,
  ROLES: ['Admin', 'HRPA', 'HROPS', 'KTU'] as const,
  STORAGE_KEYS: {
    THEME: 'hma_theme_v1',
    GAS_URL: 'hma_gas_url_v1',
    SESSION: 'hma_session_v2',
    CACHE_DB: 'hma_cache_db_v2',
    DRAFT_QUEUE: 'hma_draft_queue_v2',
    SHOW_TRIAL: 'hma_show_trial_v1',
  },
};

export const ROLE_LABELS: Record<string, string> = {
  Admin: 'Administrator',
  HROPS: 'HROps',
  HRPA: 'HRPA',
  KTU: 'KTU Wilayah',
  Viewer: 'Viewer (Legacy / Baca Saja)',
};
