import React from 'react';

export const GlassCard: React.FC<{
  children: React.ReactNode;
  className?: string;
  hover?: boolean;
  onClick?: () => void;
}> = ({ children, className = '', hover = false, onClick }) => (
  <div
    onClick={onClick}
    className={`glass-panel rounded-2xl p-4 sm:p-5 ${hover ? 'glass-card-hover cursor-pointer' : ''} ${className}`}
  >
    {children}
  </div>
);

export const StatusBadge: React.FC<{
  children: React.ReactNode;
  variant?: 'emerald' | 'orange' | 'amber' | 'rose' | 'sky' | 'slate' | 'trial';
  className?: string;
}> = ({ children, variant = 'slate', className = '' }) => {
  const styles: Record<string, string> = {
    emerald: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
    orange: 'bg-orange-500/15 text-orange-700 dark:text-orange-300 border-orange-500/35',
    amber: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/35',
    rose: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/35',
    sky: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30',
    slate: 'bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-400/30',
    trial: 'bg-orange-500 text-white border-orange-400 shadow-sm tracking-wide',
  };
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap ${styles[variant]} ${className}`}>
      {children}
    </span>
  );
};

export const KpiCard: React.FC<{
  title: string;
  value: string | number;
  subtitle?: string;
  delta?: string;
  deltaPositive?: boolean;
  icon: React.ReactNode;
  accent?: 'emerald' | 'orange' | 'amber' | 'rose' | 'sky';
  progressPct?: number;
}> = ({ title, value, subtitle, delta, deltaPositive, icon, accent = 'emerald', progressPct }) => {
  const accentMap: Record<string, { bg: string; text: string; bar: string }> = {
    emerald: { bg: 'bg-emerald-500/15', text: 'text-emerald-600 dark:text-emerald-400', bar: 'bg-emerald-500' },
    orange: { bg: 'bg-orange-500/15', text: 'text-orange-600 dark:text-orange-400', bar: 'bg-orange-500' },
    amber: { bg: 'bg-amber-500/15', text: 'text-amber-600 dark:text-amber-400', bar: 'bg-amber-500' },
    rose: { bg: 'bg-rose-500/15', text: 'text-rose-600 dark:text-rose-400', bar: 'bg-rose-500' },
    sky: { bg: 'bg-sky-500/15', text: 'text-sky-600 dark:text-sky-400', bar: 'bg-sky-500' },
  };
  const a = accentMap[accent];
  return (
    <div className="glass-panel glass-card-hover rounded-2xl p-4 flex flex-col gap-2.5 min-w-0">
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 leading-tight">
          {title}
        </span>
        <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${a.bg} ${a.text}`}>
          {icon}
        </div>
      </div>
      <div className="flex items-baseline justify-between gap-2 flex-wrap">
        <span className="text-2xl sm:text-[26px] font-extrabold tracking-tight text-slate-900 dark:text-white leading-none">
          {value}
        </span>
        {delta && (
          <span
            className={`text-xs font-bold ${
              deltaPositive === undefined
                ? 'text-slate-500 dark:text-slate-400'
                : deltaPositive
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {delta}
          </span>
        )}
      </div>
      {typeof progressPct === 'number' && (
        <div className="w-full h-1.5 rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-500 ${a.bar}`}
            style={{ width: `${Math.max(0, Math.min(100, progressPct))}%` }}
          />
        </div>
      )}
      {subtitle && (
        <p className="text-xs text-slate-500 dark:text-slate-400 leading-snug">{subtitle}</p>
      )}
    </div>
  );
};

export const MiniProgressBar: React.FC<{ value: number; className?: string }> = ({ value, className = '' }) => {
  const clamped = Math.max(0, Math.min(100, value));
  const color = clamped >= 90 ? 'bg-emerald-500' : clamped >= 75 ? 'bg-amber-500' : 'bg-rose-500';
  return (
    <div className={`w-full h-2 rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden ${className}`}>
      <div className={`h-full rounded-full transition-all duration-300 ${color}`} style={{ width: `${clamped}%` }} />
    </div>
  );
};

export const EmptyState: React.FC<{
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}> = ({ icon, title, description, action }) => (
  <div className="glass-panel rounded-2xl p-8 flex flex-col items-center justify-center text-center gap-3">
    <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center">
      {icon}
    </div>
    <h3 className="text-base font-bold text-slate-800 dark:text-slate-100">{title}</h3>
    <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md">{description}</p>
    {action && <div className="mt-1">{action}</div>}
  </div>
);
