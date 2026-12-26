import React, { useState } from 'react';
import {
  LayoutDashboard,
  Building2,
  PackageCheck,
  ShieldCheck,
  Users,
  ClipboardList,
  MapPin,
  FileSpreadsheet,
  Settings,
  Sun,
  Moon,
  Menu,
  X,
  CloudUpload,
  LogOut,
  Wifi,
  WifiOff,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import { PageKey } from '../types/housing';
import { APP_CONFIG, ROLE_LABELS } from '../config/appConfig';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataDraftContext';
import { DraftSyncModal } from './DraftSyncModal';

export const NAV_ITEMS: Array<{ key: PageKey; label: string; short: string; icon: React.ReactNode }> = [
  { key: 'dashboard', label: 'Dashboard', short: 'Home', icon: <LayoutDashboard className="w-4 h-4" /> },
  { key: 'perumahan', label: 'Unit Wilayah Housing', short: 'Housing', icon: <Building2 className="w-4 h-4" /> },
  { key: 'monitoring', label: 'Monitoring & Budget', short: 'Monitor', icon: <ClipboardList className="w-4 h-4" /> },
  { key: 'peta', label: 'Builder 2D / 3D', short: 'Builder', icon: <MapPin className="w-4 h-4" /> },
  { key: 'excel', label: 'Import / Export Global', short: 'Excel', icon: <FileSpreadsheet className="w-4 h-4" /> },
  { key: 'pengaturan', label: 'Pengaturan', short: 'Set', icon: <Settings className="w-4 h-4" /> },
];

export const Layout: React.FC<{
  activePage: PageKey;
  onNavigate: (p: PageKey) => void;
  children: React.ReactNode;
}> = ({ activePage, onNavigate, children }) => {
  const { theme, toggleTheme } = useTheme();
  const { user, isCloudMode, logout } = useAuth();
  const { pendingCount, cloudStatus, refreshFromCloud, showTrial, setShowTrial, totalTrialCount } = useData();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [draftModalOpen, setDraftModalOpen] = useState(false);

  const mobilePrimary: PageKey[] = ['dashboard', 'perumahan', 'monitoring', 'peta'];
  const activeItem = NAV_ITEMS.find((n) => n.key === activePage) || NAV_ITEMS[0];

  const handleNav = (k: PageKey) => {
    onNavigate(k);
    setDrawerOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-[100dvh] w-full flex flex-col lg:flex-row">
      {/* === DESKTOP SIDEBAR === */}
      <aside className="hidden lg:flex flex-col w-64 shrink-0 sticky top-0 h-[100dvh] glass-panel border-r border-slate-200/70 dark:border-slate-800/70 p-4 gap-4 z-30">
        <div className="flex items-center gap-2.5 px-1">
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center text-white shadow-emeraldGlow shrink-0">
            <Building2 className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-extrabold tracking-tight text-slate-900 dark:text-white leading-tight">
              HR
            </div>
            <div className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold">
              Management Housing Analytic
            </div>
          </div>
        </div>

        <nav className="flex-1 flex flex-col gap-1 overflow-y-auto pr-0.5">
          {NAV_ITEMS.map((item) => {
            const active = activePage === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => handleNav(item.key)}
                className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-medium transition-all ${
                  active
                    ? 'bg-gradient-to-r from-emerald-600 to-teal-500 text-white shadow-emeraldGlow font-semibold'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-emerald-500/10 hover:text-emerald-700 dark:hover:text-emerald-300'
                }`}
              >
                {item.icon}
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* User card */}
        <div className="rounded-2xl bg-slate-100/80 dark:bg-slate-900/70 p-3 border border-slate-200/70 dark:border-slate-800/80 flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-xs font-bold text-slate-900 dark:text-white truncate">{user?.nama_lengkap}</div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {ROLE_LABELS[user?.role || 'Viewer']} · {user?.wilayah_akses || 'ALL'}
              </div>
            </div>
            <button
              type="button"
              onClick={logout}
              title="Keluar"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-rose-500 hover:bg-rose-500/10 shrink-0"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
          <div className="flex items-center justify-between text-[11px] pt-1.5 border-t border-slate-200/70 dark:border-slate-800">
            <span className={`inline-flex items-center gap-1 font-semibold ${
              cloudStatus === 'connected' ? 'text-emerald-600 dark:text-emerald-400'
              : cloudStatus === 'syncing' ? 'text-sky-500'
              : cloudStatus === 'error' ? 'text-rose-500'
              : 'text-orange-500'
            }`}>
              {cloudStatus === 'syncing' ? <Loader2 className="w-3 h-3 animate-spin" /> : cloudStatus === 'connected' ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
              {cloudStatus === 'connected' ? 'Cloud Aktif' : cloudStatus === 'syncing' ? 'Sinkronisasi...' : cloudStatus === 'error' ? 'Perlu Cek Cloud' : 'Mode Lokal'}
            </span>
            {isCloudMode && (
              <button type="button" onClick={refreshFromCloud} className="text-slate-500 hover:text-emerald-500" title="Muat ulang">
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </aside>

      {/* === MAIN CONTENT COLUMN === */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Topbar */}
        <header className="sticky top-0 z-20 glass-panel border-b border-slate-200/70 dark:border-slate-800/70 px-3.5 sm:px-6 py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="lg:hidden w-8 h-8 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center text-white shrink-0">
              <Building2 className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-lg font-extrabold tracking-tight text-slate-900 dark:text-white truncate">
                {activeItem.label}
              </h1>
              <div className="text-[10px] sm:text-xs text-slate-500 dark:text-slate-400 truncate">
                Management Housing Analytic
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Trial toggle pill */}
            {totalTrialCount > 0 && (
              <button
                type="button"
                onClick={() => setShowTrial(!showTrial)}
                className={`hidden sm:inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-bold border transition ${
                  showTrial
                    ? 'bg-orange-500/15 border-orange-500/40 text-orange-700 dark:text-orange-300'
                    : 'bg-slate-200/70 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-500'
                }`}
                title="Tampilkan atau sembunyikan data TRIAL"
              >
                <span className={`w-2 h-2 rounded-full ${showTrial ? 'bg-orange-500' : 'bg-slate-400'}`} />
                TRIAL: {showTrial ? 'ON' : 'OFF'} ({totalTrialCount})
              </button>
            )}

            {/* Status Cloud chip on mobile */}
            <span
              className={`lg:hidden inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold border ${
                cloudStatus === 'connected'
                  ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                  : 'bg-orange-500/15 border-orange-500/35 text-orange-700 dark:text-orange-300'
              }`}
            >
              {cloudStatus === 'connected' ? 'Cloud' : 'Lokal'}
            </span>

            {/* Draft Sync Button Topbar */}
            {pendingCount > 0 && (
              <button
                type="button"
                onClick={() => setDraftModalOpen(true)}
                className="btn-orange text-xs px-3 py-1.5 sm:px-3.5 sm:py-2"
              >
                <CloudUpload className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">SIMPAN & SINKRONKAN</span>
                <span className="px-1.5 py-0.5 rounded-full bg-white/25 text-[10px] font-extrabold">
                  {pendingCount}
                </span>
              </button>
            )}

            {/* Theme toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              className="w-9 h-9 rounded-xl glass-panel flex items-center justify-center text-slate-700 dark:text-amber-300 hover:border-emerald-500/40 transition"
              aria-label="Ganti Tema"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        {/* Page Body */}
        <main className={`flex-1 min-w-0 p-3.5 sm:p-5 lg:p-6 ${pendingCount > 0 ? 'pb-40 lg:pb-24' : 'pb-24 lg:pb-10'}`}>
          <div className="max-w-[1440px] mx-auto w-full min-w-0 animate-fade-up">
            {children}
          </div>
        </main>
      </div>

      {/* === FLOATING DRAFT BAR (Non-Autosave Indicator) === */}
      {pendingCount > 0 && (
        <div className="fixed left-3 right-3 lg:left-[17.5rem] lg:right-6 bottom-[72px] lg:bottom-4 z-30 pointer-events-none">
          <div className="pointer-events-auto max-w-2xl mx-auto glass-panel-strong rounded-2xl px-4 py-2.5 border border-orange-500/45 shadow-2xl flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-extrabold text-orange-600 dark:text-orange-400">
                {pendingCount} perubahan belum disinkronkan
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                Mode non-autosave · tersimpan aman di draf lokal
              </div>
            </div>
            <button
              type="button"
              onClick={() => setDraftModalOpen(true)}
              className="btn-primary text-xs px-3.5 py-2 shrink-0"
            >
              <CloudUpload className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">SIMPAN & SINKRONKAN</span>
              <span className="sm:hidden">Sinkron</span>
            </button>
          </div>
        </div>
      )}

      {/* === MOBILE BOTTOM NAVIGATION === */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-30 glass-panel-strong border-t border-slate-200/80 dark:border-slate-800/80 px-2 pt-1.5 safe-bottom">
        <div className="grid grid-cols-5 gap-1">
          {mobilePrimary.map((k) => {
            const it = NAV_ITEMS.find((x) => x.key === k)!;
            const active = activePage === k;
            return (
              <button
                key={k}
                type="button"
                onClick={() => handleNav(k)}
                className={`flex flex-col items-center justify-center py-1.5 rounded-xl text-[10px] font-semibold transition ${
                  active
                    ? 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/12'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {it.icon}
                <span className="mt-0.5">{it.short}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className={`flex flex-col items-center justify-center py-1.5 rounded-xl text-[10px] font-semibold transition ${
              !mobilePrimary.includes(activePage)
                ? 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/12'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <Menu className="w-4 h-4" />
            <span className="mt-0.5">Menu</span>
          </button>
        </div>
      </nav>

      {/* === MOBILE FULL MENU DRAWER === */}
      {drawerOpen && (
        <div
          className="lg:hidden fixed inset-0 z-[60] bg-slate-950/60 backdrop-blur-sm flex items-end"
          onClick={() => setDrawerOpen(false)}
        >
          <div
            className="animate-sheet-up w-full glass-panel-strong rounded-t-3xl p-4 pb-6 safe-bottom max-h-[85dvh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-3 pb-2 border-b border-slate-200/70 dark:border-slate-800">
              <div>
                <div className="text-sm font-extrabold text-slate-900 dark:text-white">Menu Navigasi</div>
                <div className="text-xs text-slate-500">{user?.nama_lengkap} · {ROLE_LABELS[user?.role || 'Viewer']}</div>
              </div>
              <button onClick={() => setDrawerOpen(false)} className="w-9 h-9 rounded-xl bg-slate-200/70 dark:bg-slate-800 flex items-center justify-center">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {NAV_ITEMS.map((item) => {
                const active = activePage === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => handleNav(item.key)}
                    className={`flex items-center gap-2.5 px-3 py-3 rounded-xl text-xs font-semibold border transition ${
                      active
                        ? 'bg-emerald-600 text-white border-emerald-500'
                        : 'bg-white/60 dark:bg-slate-900/60 border-slate-200/70 dark:border-slate-800 text-slate-800 dark:text-slate-100'
                    }`}
                  >
                    {item.icon}
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
            <div className="mt-4 pt-3 border-t border-slate-200/70 dark:border-slate-800 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setShowTrial(!showTrial)}
                className="btn-ghost text-xs flex-1"
              >
                Data TRIAL: {showTrial ? 'Tampil' : 'Sembunyi'}
              </button>
              <button type="button" onClick={logout} className="btn-danger text-xs">
                <LogOut className="w-4 h-4" /> Keluar
              </button>
            </div>
          </div>
        </div>
      )}

      <DraftSyncModal open={draftModalOpen} onClose={() => setDraftModalOpen(false)} />
    </div>
  );
};
