
import React, { useState } from 'react';
import {
  Building2,
  Lock,
  User,
  Loader2,
  Eye,
  EyeOff,
  Sun,
  Moon,
  Wifi,
  ShieldCheck
} from 'lucide-react';

import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { testGasConnection } from '../services/gasApi';

export const LoginPage: React.FC = () => {
  const { loginCloud } = useAuth();
  const { theme, toggleTheme } = useTheme();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [connStatus, setConnStatus] = useState('');
  const [checking, setChecking] = useState(false);
  const [connectionState, setConnectionState] = useState<
    'idle' | 'success' | 'error'
  >('idle');

  const isDark = theme === 'dark';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const res = await loginCloud(username.trim(), password);
      if (!res.ok) setError(res.error || 'Login gagal.');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Terjadi kesalahan saat menghubungkan ke server.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleTest = async () => {
    setChecking(true);
    setConnectionState('idle');
    setConnStatus('Memeriksa koneksi Apps Script...');

    try {
      const res = await testGasConnection();

      if (res.ok) {
        setConnectionState('success');
        setConnStatus(
          `Terhubung · ${String(
            res.spreadsheetName || 'Housing Analytic'
          )}`
        );
      } else {
        setConnectionState('error');
        setConnStatus(
          `Belum siap · ${res.error || 'Periksa konfigurasi Apps Script.'}`
        );
      }
    } catch (err) {
      setConnectionState('error');
      setConnStatus(
        `Koneksi gagal · ${
          err instanceof Error ? err.message : 'Terjadi kesalahan.'
        }`
      );
    } finally {
      setChecking(false);
    }
  };

  return (
    <main className="relative flex min-h-[100dvh] w-full items-center justify-center overflow-hidden bg-[#0b1723] px-4 py-8">

      {/* Pixel art architectural background */}
      <div className="pointer-events-none fixed inset-0" aria-hidden="true">
        <div className="absolute inset-0 bg-gradient-to-b from-[#102338] via-[#122536] to-[#09151e]" />

        {/* Subtle pixel grid */}
        <div
          className="absolute inset-0 opacity-[0.12]"
          style={{
            backgroundImage:
              'linear-gradient(rgba(165,198,180,0.25) 1px, transparent 1px), linear-gradient(90deg, rgba(165,198,180,0.25) 1px, transparent 1px)',
            backgroundSize: '32px 32px'
          }}
        />

        <svg
          viewBox="0 0 1440 900"
          preserveAspectRatio="xMidYMid slice"
          className="absolute inset-0 h-full w-full opacity-45"
          shapeRendering="crispEdges"
        >
          {/* Pixel stars */}
          <g fill="#c7ddcb">
            <rect x="125" y="130" width="4" height="4" />
            <rect x="280" y="210" width="3" height="3" />
            <rect x="430" y="105" width="4" height="4" />
            <rect x="870" y="165" width="3" height="3" />
            <rect x="1080" y="100" width="4" height="4" />
            <rect x="1280" y="220" width="3" height="3" />
          </g>

          {/* Pixel moon */}
          <g fill="#b7cbb1">
            <rect x="1150" y="110" width="45" height="8" />
            <rect x="1135" y="118" width="75" height="55" />
            <rect x="1150" y="173" width="45" height="8" />
            <rect x="1195" y="125" width="15" height="12" fill="#718e85" />
            <rect x="1195" y="155" width="15" height="12" fill="#718e85" />
          </g>

          {/* Distant residential skyline */}
          <g fill="#142d3a">
            <rect x="0" y="565" width="170" height="180" />
            <rect x="180" y="510" width="190" height="235" />
            <rect x="390" y="590" width="150" height="155" />
            <rect x="915" y="590" width="145" height="155" />
            <rect x="1080" y="505" width="180" height="240" />
            <rect x="1275" y="560" width="165" height="185" />
          </g>

          {/* Distant pixel windows */}
          <g fill="#a88b63" opacity="0.8">
            <rect x="35" y="595" width="12" height="15" />
            <rect x="88" y="595" width="12" height="15" />
            <rect x="215" y="545" width="14" height="16" />
            <rect x="270" y="545" width="14" height="16" />
            <rect x="215" y="605" width="14" height="16" />
            <rect x="1115" y="545" width="14" height="16" />
            <rect x="1175" y="545" width="14" height="16" />
            <rect x="1310" y="595" width="12" height="15" />
          </g>

          {/* Landscape */}
          <rect x="0" y="720" width="1440" height="180" fill="#1b3b34" />
          <rect x="0" y="775" width="1440" height="125" fill="#132d2b" />

          {/* Pixel trees */}
          <g fill="#28513e">
            <rect x="75" y="670" width="65" height="55" />
            <rect x="90" y="640" width="35" height="35" />
            <rect x="1320" y="670" width="65" height="55" />
            <rect x="1335" y="640" width="35" height="35" />
          </g>

          <g fill="#536e50">
            <rect x="100" y="715" width="12" height="42" />
            <rect x="1345" y="715" width="12" height="42" />
          </g>

          {/* Ground details */}
          <g fill="#668064" opacity="0.6">
            <rect x="220" y="810" width="10" height="10" />
            <rect x="385" y="845" width="8" height="8" />
            <rect x="1050" y="815" width="10" height="10" />
            <rect x="1200" y="850" width="8" height="8" />
          </g>
        </svg>

        {/* Soft cinematic overlay */}
        <div className="absolute inset-0 bg-gradient-to-t from-[#07121b]/80 via-[#0b1723]/35 to-[#0b1723]/55" />
        <div className="absolute inset-0 bg-[#0b1723]/15" />
      </div>

      {/* Theme switch */}
      <button
        type="button"
        onClick={toggleTheme}
        className="fixed right-5 top-5 z-20 flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-white/10 text-amber-200 shadow-lg backdrop-blur-xl transition hover:bg-white/20"
        aria-label="Ganti Tema"
      >
        {isDark ? (
          <Sun className="h-4 w-4" />
        ) : (
          <Moon className="h-4 w-4" />
        )}
      </button>

      {/* Login card */}
      <section className="relative z-10 w-full max-w-[390px]">

        <div
          className={`overflow-hidden rounded-[26px] border shadow-[0_30px_90px_rgba(0,0,0,0.30)] backdrop-blur-2xl ${
            isDark
              ? 'border-white/15 bg-[#142332]/90'
              : 'border-white/70 bg-[#fbfcfa]/95'
          }`}
        >
          {/* Premium HR HUB orbital branding */}
          <div className="px-6 pt-6 text-center sm:px-8 sm:pt-7">
            <div className="relative mx-auto mb-1 h-[178px] w-full max-w-[330px]" aria-label="HR HUB">
              {/* Fine orbital rings */}
              <svg
                viewBox="0 0 330 178"
                className="absolute inset-0 h-full w-full overflow-visible"
                fill="none"
                aria-hidden="true"
              >
                <defs>
                  <linearGradient id="hrOrbitGradient" x1="30" y1="15" x2="300" y2="165" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stopColor="#8DB8FF" stopOpacity="0.12" />
                    <stop offset="48%" stopColor="#A9C7FA" stopOpacity="0.78" />
                    <stop offset="100%" stopColor="#80D9C4" stopOpacity="0.18" />
                  </linearGradient>
                  <radialGradient id="hrCoreGlow">
                    <stop offset="0%" stopColor="#6F9AE8" stopOpacity="0.24" />
                    <stop offset="100%" stopColor="#6F9AE8" stopOpacity="0" />
                  </radialGradient>
                </defs>

                <circle cx="165" cy="88" r="83" fill="url(#hrCoreGlow)" />
                <ellipse
                  cx="165"
                  cy="88"
                  rx="145"
                  ry="48"
                  stroke="url(#hrOrbitGradient)"
                  strokeWidth="1"
                  transform="rotate(-18 165 88)"
                />
                <ellipse
                  cx="165"
                  cy="88"
                  rx="124"
                  ry="67"
                  stroke="url(#hrOrbitGradient)"
                  strokeWidth="0.9"
                  opacity="0.76"
                  transform="rotate(24 165 88)"
                />
                <ellipse
                  cx="165"
                  cy="88"
                  rx="68"
                  ry="68"
                  stroke={isDark ? '#B9D1FA' : '#6D8FC9'}
                  strokeWidth="0.8"
                  opacity={isDark ? '0.24' : '0.30'}
                />
                <circle cx="22" cy="70" r="2" fill="#A9C7FA" opacity="0.8" />
                <circle cx="303" cy="105" r="2" fill="#83D7C0" opacity="0.8" />
                <circle cx="254" cy="18" r="1.8" fill="#A9C7FA" opacity="0.7" />
              </svg>

              {/* Central HR HUB emblem */}
              <div className="absolute left-1/2 top-1/2 z-10 flex h-[92px] w-[92px] -translate-x-1/2 -translate-y-1/2 rotate-[-7deg] flex-col items-center justify-center overflow-hidden rounded-[27px] border border-[#B7D0FF]/60 bg-gradient-to-br from-[#78A6F5] via-[#4E7FE0] to-[#315DB8] shadow-[0_16px_38px_rgba(53,100,190,0.34)] transition duration-500 hover:rotate-0 hover:scale-[1.03]">
                <div className="absolute inset-[5px] rounded-[22px] border border-white/20" />
                <div className="absolute -right-5 -top-5 h-14 w-14 rounded-full bg-white/15 blur-xl" />
                <span className="relative text-[29px] font-black leading-none tracking-tight text-white drop-shadow-sm">
                  HR
                </span>
                <span className="relative mt-1 text-[7px] font-bold tracking-[0.42em] text-blue-50/95">
                  HUB
                </span>
              </div>

              {/* Floating module: dashboard */}
              <div className={`absolute left-[25px] top-[13px] z-20 flex h-[34px] w-[34px] items-center justify-center rounded-xl border shadow-[0_7px_20px_rgba(0,0,0,0.12)] backdrop-blur-xl ${
                isDark
                  ? 'border-white/25 bg-[#F5F8FF]/95 text-[#527AC8]'
                  : 'border-white/80 bg-white/95 text-[#527AC8]'
              }`} aria-hidden="true">
                <svg viewBox="0 0 24 24" className="h-[16px] w-[16px]" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <rect x="4" y="4" width="6" height="6" rx="1" />
                  <rect x="14" y="4" width="6" height="6" rx="1" />
                  <rect x="4" y="14" width="6" height="6" rx="1" />
                  <rect x="14" y="14" width="6" height="6" rx="1" />
                </svg>
              </div>

              {/* Floating module: housing */}
              <div className={`absolute right-[25px] top-[17px] z-20 flex h-[34px] w-[34px] items-center justify-center rounded-xl border shadow-[0_7px_20px_rgba(0,0,0,0.12)] backdrop-blur-xl ${
                isDark
                  ? 'border-white/25 bg-[#F5F8FF]/95 text-[#527AC8]'
                  : 'border-white/80 bg-white/95 text-[#527AC8]'
              }`} aria-hidden="true">
                <Building2 className="h-[16px] w-[16px]" />
              </div>

              {/* Floating module: security and approvals */}
              <div className={`absolute bottom-[8px] left-[34px] z-20 flex h-[34px] w-[34px] items-center justify-center rounded-xl border shadow-[0_7px_20px_rgba(0,0,0,0.12)] backdrop-blur-xl ${
                isDark
                  ? 'border-white/25 bg-[#F2FBF6]/95 text-[#268B70]'
                  : 'border-white/80 bg-white/95 text-[#268B70]'
              }`} aria-hidden="true">
                <ShieldCheck className="h-[16px] w-[16px]" />
              </div>

              {/* Floating module: residents */}
              <div className={`absolute bottom-[8px] right-[32px] z-20 flex h-[34px] w-[34px] items-center justify-center rounded-xl border shadow-[0_7px_20px_rgba(0,0,0,0.12)] backdrop-blur-xl ${
                isDark
                  ? 'border-white/25 bg-[#FFF8EB]/95 text-[#B88943]'
                  : 'border-white/80 bg-white/95 text-[#B88943]'
              }`} aria-hidden="true">
                <User className="h-[16px] w-[16px]" />
              </div>
            </div>

            <p
              className={`mt-0.5 text-[12px] font-medium tracking-wide ${
                isDark ? 'text-slate-200' : 'text-slate-600'
              }`}
            >
              Management <span className="font-bold">Housing</span> Analytic
            </p>
            <p className={`mt-1 text-[8px] font-semibold uppercase tracking-[0.2em] ${
              isDark ? 'text-slate-500' : 'text-slate-400'
            }`}>
              Integrated Housing Management System
            </p>
          </div>

          {/* Divider */}
          <div className="mx-7 mt-6 h-px bg-gradient-to-r from-transparent via-slate-400/30 to-transparent sm:mx-9" />

          {/* Login form */}
          <div className="px-7 pb-7 pt-6 sm:px-9 sm:pb-8">
            <div className="mb-5">
              <p className="text-[9px] font-bold uppercase tracking-[0.2em] text-emerald-600">
                Secure Workspace
              </p>

              <h2
                className={`mt-1.5 text-[21px] font-bold tracking-tight ${
                  isDark ? 'text-white' : 'text-[#172b3b]'
                }`}
              >
                Selamat datang
              </h2>

              <p
                className={`mt-1 text-[11px] leading-5 ${
                  isDark ? 'text-slate-400' : 'text-slate-500'
                }`}
              >
                Silakan masuk menggunakan akun resmi Anda.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="flex flex-col gap-4">

              {/* Username */}
              <div>
                <label
                  htmlFor="login-username"
                  className={`mb-1.5 block text-[11px] font-semibold ${
                    isDark ? 'text-slate-300' : 'text-slate-600'
                  }`}
                >
                  Username
                </label>

                <div className="relative">
                  <User className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />

                  <input
                    id="login-username"
                    type="text"
                    className={`h-12 w-full rounded-xl border pl-10 pr-4 text-[13px] outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/10 ${
                      isDark
                        ? 'border-white/10 bg-[#0c1925] text-white placeholder:text-slate-500'
                        : 'border-slate-200 bg-white text-slate-800 placeholder:text-slate-400'
                    }`}
                    placeholder="Masukkan username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    autoComplete="username"
                    required
                  />
                </div>
              </div>

              {/* Password */}
              <div>
                <label
                  htmlFor="login-password"
                  className={`mb-1.5 block text-[11px] font-semibold ${
                    isDark ? 'text-slate-300' : 'text-slate-600'
                  }`}
                >
                  Password
                </label>

                <div className="relative">
                  <Lock className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />

                  <input
                    id="login-password"
                    type={showPw ? 'text' : 'password'}
                    className={`h-12 w-full rounded-xl border pl-10 pr-11 text-[13px] outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/10 ${
                      isDark
                        ? 'border-white/10 bg-[#0c1925] text-white placeholder:text-slate-500'
                        : 'border-slate-200 bg-white text-slate-800 placeholder:text-slate-400'
                    }`}
                    placeholder="Masukkan password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="current-password"
                    required
                  />

                  <button
                    type="button"
                    onClick={() => setShowPw((s) => !s)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 transition hover:text-emerald-500"
                    aria-label={
                      showPw ? 'Sembunyikan password' : 'Tampilkan password'
                    }
                  >
                    {showPw ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              {/* Error */}
              {error && (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-500/25 bg-rose-500/10 p-3 text-xs leading-5 text-rose-600 dark:text-rose-300"
                >
                  {error}
                </div>
              )}

              {/* Submit */}
              <button
                type="submit"
                disabled={loading}
                className="mt-1 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#147b62] to-[#159b7c] text-[13px] font-bold text-white shadow-lg shadow-emerald-950/15 transition hover:-translate-y-0.5 hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {loading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <ShieldCheck className="h-4 w-4" />
                )}
                {loading ? 'Memverifikasi...' : 'Masuk'}
              </button>
            </form>

            {/* Connection test */}
            <div
              className={`mt-5 border-t pt-4 ${
                isDark ? 'border-white/10' : 'border-slate-200'
              }`}
            >
              <button
                type="button"
                onClick={handleTest}
                disabled={checking}
                className={`flex w-full items-center justify-center gap-2 text-[11px] font-semibold transition hover:text-emerald-500 disabled:opacity-50 ${
                  isDark ? 'text-emerald-300' : 'text-emerald-700'
                }`}
              >
                {checking ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Wifi className="h-3.5 w-3.5" />
                )}
                {checking ? 'Memeriksa koneksi...' : 'Test Koneksi Apps Script'}
              </button>

              {connStatus && (
                <p
                  className={`mt-2 break-words text-center text-[10px] ${
                    connectionState === 'success'
                      ? 'text-emerald-500'
                      : connectionState === 'error'
                        ? 'text-rose-500'
                        : 'text-slate-400'
                  }`}
                >
                  {connStatus}
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <p className="mt-5 text-center text-[9px] font-medium tracking-[0.16em] text-white/55">
          HR · HOUSING ANALYTIC
        </p>
      </section>
    </main>
  );
};
