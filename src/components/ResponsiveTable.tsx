import React, { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { StatusBadge } from './GlassCard';

export interface TableColumn<T> {
  key: string;
  label: string;
  render: (row: T) => React.ReactNode;
  align?: 'left' | 'right' | 'center';
  /** Dipakai pada tampilan Mobile Card */
  mobileRole?: 'title' | 'subtitle' | 'badge' | 'metric' | 'detail' | 'hidden';
  className?: string;
}

interface ResponsiveTableProps<T> {
  data: T[];
  columns: TableColumn<T>[];
  keyExtractor: (row: T) => string;
  isTrialRow?: (row: T) => boolean;
  actions?: (row: T) => React.ReactNode;
  onRowClick?: (row: T) => void;
  emptyMessage?: string;
  pageSize?: number;
}

export function ResponsiveTable<T>({
  data,
  columns,
  keyExtractor,
  isTrialRow,
  actions,
  onRowClick,
  emptyMessage = 'Tidak ada data yang sesuai filter.',
  pageSize = 30,
}: ResponsiveTableProps<T>) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [limit, setLimit] = useState(pageSize);

  const visibleData = data.slice(0, limit);
  const titleCol = columns.find((c) => c.mobileRole === 'title') || columns[0];
  const subtitleCol = columns.find((c) => c.mobileRole === 'subtitle');
  const badgeCol = columns.find((c) => c.mobileRole === 'badge');
  const metricCols = columns.filter(
    (c) => c.mobileRole === 'metric' || (!c.mobileRole && c !== titleCol && c !== subtitleCol && c !== badgeCol)
  );
  const detailCols = columns.filter((c) => c.mobileRole === 'detail');

  if (data.length === 0) {
    return (
      <div className="glass-panel rounded-2xl p-8 text-center text-sm text-slate-500 dark:text-slate-400">
        {emptyMessage}
      </div>
    );
  }

  return (
    <div className="w-full min-w-0">
      {/* === DESKTOP TABLE VIEW (large screens) === */}
      <div className="hidden lg:block glass-panel rounded-2xl overflow-hidden">
        <div className="w-full overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="bg-emerald-600/10 dark:bg-emerald-500/10 border-b border-slate-200/80 dark:border-slate-800/80">
                {columns.map((col) => (
                  <th
                    key={col.key}
                    className={`px-3.5 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 ${
                      col.align === 'right' ? 'text-right' : col.align === 'center' ? 'text-center' : 'text-left'
                    } ${col.className || ''}`}
                  >
                    {col.label}
                  </th>
                ))}
                {actions && (
                  <th className="px-3.5 py-3 text-[11px] font-bold uppercase tracking-wider text-right text-slate-600 dark:text-slate-300">
                    Aksi
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800/60">
              {visibleData.map((row) => {
                const k = keyExtractor(row);
                const trial = isTrialRow?.(row);
                return (
                  <tr
                    key={k}
                    onClick={() => onRowClick?.(row)}
                    className={`transition-colors ${
                      onRowClick ? 'cursor-pointer' : ''
                    } hover:bg-emerald-500/5 dark:hover:bg-emerald-500/10 ${
                      trial ? 'bg-orange-500/[0.04]' : ''
                    }`}
                  >
                    {columns.map((col) => (
                      <td
                        key={col.key}
                        className={`px-3.5 py-2.5 align-middle text-slate-800 dark:text-slate-100 ${
                          col.align === 'right' ? 'text-right' : col.align === 'center' ? 'text-center' : 'text-left'
                        } ${col.className || ''}`}
                      >
                        <div className={`inline-flex items-center gap-1.5 flex-wrap ${col.align === 'right' ? 'justify-end' : ''}`}>
                          {col.key === titleCol.key && trial && <StatusBadge variant="trial">TRIAL</StatusBadge>}
                          {col.render(row)}
                        </div>
                      </td>
                    ))}
                    {actions && (
                      <td
                        className="px-3.5 py-2.5 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1.5">{actions(row)}</div>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* === MOBILE / TABLET CARD VIEW — avoid narrow, cramped tables === */}
      <div className="lg:hidden flex flex-col gap-3 w-full">
        {visibleData.map((row) => {
          const k = keyExtractor(row);
          const trial = isTrialRow?.(row);
          const isOpen = Boolean(expanded[k]);
          return (
            <div
              key={k}
              onClick={() => onRowClick?.(row)}
              className={`glass-panel rounded-2xl p-3.5 w-full flex flex-col gap-2.5 touch-manipulation ${
                onRowClick ? 'cursor-pointer active:scale-[0.99]' : ''
              } ${trial ? 'border-orange-500/40 bg-orange-500/[0.05]' : ''} transition`}
            >
              {/* Card Header */}
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {trial && <StatusBadge variant="trial">TRIAL</StatusBadge>}
                    <div className="font-bold text-sm text-slate-900 dark:text-white break-words">
                      {titleCol.render(row)}
                    </div>
                  </div>
                  {subtitleCol && (
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 break-words">
                      {subtitleCol.render(row)}
                    </div>
                  )}
                </div>
                {badgeCol && <div className="shrink-0">{badgeCol.render(row)}</div>}
              </div>

              {/* 2-Column Metrics Grid */}
              {metricCols.length > 0 && (
                <div className="grid grid-cols-2 gap-x-3 gap-y-2 pt-2 border-t border-slate-200/60 dark:border-slate-800/70">
                  {metricCols.map((mc) => (
                    <div key={mc.key} className="min-w-0">
                      <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">
                        {mc.label}
                      </div>
                      <div className="text-xs font-semibold text-slate-800 dark:text-slate-100 mt-0.5 break-words">
                        {mc.render(row)}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Optional Expandable Detail Rows */}
              {detailCols.length > 0 && (
                <div onClick={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    onClick={() => setExpanded((prev) => ({ ...prev, [k]: !prev[k] }))}
                    className="w-full flex items-center justify-between text-xs font-semibold text-emerald-600 dark:text-emerald-400 py-1.5 border-t border-slate-200/50 dark:border-slate-800/60"
                  >
                    <span>{isOpen ? 'Sembunyikan detail' : 'Lihat detail'}</span>
                    {isOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </button>
                  {isOpen && (
                    <div className="flex flex-col gap-1.5 pt-1 text-xs">
                      {detailCols.map((dc) => (
                        <div key={dc.key} className="flex items-start justify-between gap-3">
                          <span className="text-slate-500 dark:text-slate-400 shrink-0">{dc.label}</span>
                          <span className="text-right font-medium text-slate-800 dark:text-slate-100 break-words">
                            {dc.render(row)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Card Action Buttons */}
              {actions && (
                <div
                  className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-200/60 dark:border-slate-800/70"
                  onClick={(e) => e.stopPropagation()}
                >
                  {actions(row)}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Pagination Load More */}
      {data.length > limit && (
        <div className="flex justify-center mt-4">
          <button
            type="button"
            onClick={() => setLimit((prev) => prev + pageSize)}
            className="btn-ghost text-xs"
          >
            Tampilkan lebih banyak ({limit} dari {data.length})
          </button>
        </div>
      )}
    </div>
  );
}
