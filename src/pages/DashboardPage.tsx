import React, { useMemo, useState } from 'react';
import {
  Building2,
  PackageCheck,
  ShieldCheck,
  Users,
  ArrowRight,
  MapPin,
  AlertCircle,
  Filter
} from 'lucide-react';

import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell
} from 'recharts';

import { useData } from '../context/DataDraftContext';
import { useAuth } from '../context/AuthContext';
import {
  GlassCard,
  KpiCard,
  MiniProgressBar
} from '../components/GlassCard';

import { PageKey } from '../types/housing';
import { summarizeInventoryUnit } from '../services/analytics';
import { KELAYAKAN_COMPONENTS } from '../data/templates';

const ALL_WILAYAH = 'ALL';

const HOUSE_TYPES = ['GH', 'CM', 'C', 'D', 'D+', 'E'];

const TYPE_COLORS = [
  '#059669',
  '#0d9488',
  '#0ea5e9',
  '#d97706',
  '#8b5cf6',
  '#64748b'
];

interface DashboardWilayahMetric {
  kode: string;
  unit: number;
  totalUnits: number;
  inventory: number;
}

export const DashboardPage: React.FC<{
  onNavigate: (p: PageKey) => void;
  onSelectWilayah?: (kode: string) => void;
}> = ({
  onNavigate,
  onSelectWilayah
}) => {

  const {
    db,
    showTrial,
    totalTrialCount
  } = useData();

  const {
    canAccessWilayah
  } = useAuth();


  // ============================================================
  // FILTER WILAYAH
  // ============================================================

  const [selectedWilayah, setSelectedWilayah] = useState<string>(
    ALL_WILAYAH
  );


  // ============================================================
  // MASTER WILAYAH
  // Selalu mengikuti Master Wilayah.
  // Urutan berdasarkan kode wilayah.
  // ============================================================

  const wilayah = useMemo(() => {
    return db.wilayah
      .filter((w) =>
        w.status_aktif === 'Aktif' &&
        canAccessWilayah(w.kode_wilayah)
      )
      .sort((a, b) =>
        a.kode_wilayah.localeCompare(
          b.kode_wilayah,
          undefined,
          { numeric: true }
        )
      );
  }, [
    db.wilayah,
    canAccessWilayah
  ]);


  // ============================================================
  // DATA SELURUH WILAYAH YANG DAPAT DIAKSES
  // Data ini menjadi sumber grafik semua wilayah.
  // ============================================================

  const allUnits = useMemo(() => {
    return db.units.filter((u) =>
      (showTrial || !u.is_trial) &&
      canAccessWilayah(u.kode_wilayah)
    );
  }, [
    db.units,
    showTrial,
    canAccessWilayah
  ]);

  const allResidents = useMemo(() => {
    return db.penghuni.filter((p) =>
      (showTrial || !p.is_trial) &&
      canAccessWilayah(p.kode_wilayah) &&
      p.status_huni === 'Aktif'
    );
  }, [
    db.penghuni,
    showTrial,
    canAccessWilayah
  ]);

  const allInventoryItems = useMemo(() => {
    return db.inventoryItems.filter((i) =>
      (showTrial || !i.is_trial) &&
      canAccessWilayah(i.kode_wilayah)
    );
  }, [
    db.inventoryItems,
    showTrial,
    canAccessWilayah
  ]);

  const allKelayakanItems = useMemo(() => {
    return db.kelayakanItems.filter((i) =>
      (showTrial || !i.is_trial) &&
      canAccessWilayah(i.kode_wilayah)
    );
  }, [
    db.kelayakanItems,
    showTrial,
    canAccessWilayah
  ]);


  // ============================================================
  // DATA BERDASARKAN FILTER DASHBOARD
  // ============================================================

  const units = useMemo(() => {
    if (selectedWilayah === ALL_WILAYAH) {
      return allUnits;
    }

    return allUnits.filter(
      (u) => u.kode_wilayah === selectedWilayah
    );
  }, [
    allUnits,
    selectedWilayah
  ]);

  const residents = useMemo(() => {
    if (selectedWilayah === ALL_WILAYAH) {
      return allResidents;
    }

    return allResidents.filter(
      (p) => p.kode_wilayah === selectedWilayah
    );
  }, [
    allResidents,
    selectedWilayah
  ]);

  const inventoryItems = useMemo(() => {
    if (selectedWilayah === ALL_WILAYAH) {
      return allInventoryItems;
    }

    return allInventoryItems.filter(
      (i) => i.kode_wilayah === selectedWilayah
    );
  }, [
    allInventoryItems,
    selectedWilayah
  ]);

  const kelayakanItems = useMemo(() => {
    if (selectedWilayah === ALL_WILAYAH) {
      return allKelayakanItems;
    }

    return allKelayakanItems.filter(
      (i) => i.kode_wilayah === selectedWilayah
    );
  }, [
    allKelayakanItems,
    selectedWilayah
  ]);


  // ============================================================
  // METRIK UNIT SELURUH WILAYAH
  // Dipakai sebagai dasar grafik per wilayah.
  // ============================================================

  const allUnitMetrics = useMemo(() => {
    return allUnits.map((unit) => {

      const items = allInventoryItems.filter(
        (i) => i.unit_id === unit.id
      );

      const masterWeight = db.inventoryTemplates
        .filter(
          (t) => t.tipe_rumah === unit.tipe_rumah
        )
        .reduce(
          (sum, t) => sum + Number(t.bobot || 0),
          0
        );

      const inventory = summarizeInventoryUnit(
        items,
        masterWeight
      );

      const kel = allKelayakanItems.filter(
        (k) => k.unit_id === unit.id
      );

      return {
        unit,
        inventory,
        kelCount: kel.length
      };
    });
  }, [
    allUnits,
    allInventoryItems,
    db.inventoryTemplates,
    allKelayakanItems
  ]);


  // ============================================================
  // METRIK UNIT SESUAI FILTER
  // ============================================================

  const unitMetrics = useMemo(() => {
    if (selectedWilayah === ALL_WILAYAH) {
      return allUnitMetrics;
    }

    return allUnitMetrics.filter(
      (m) => m.unit.kode_wilayah === selectedWilayah
    );
  }, [
    allUnitMetrics,
    selectedWilayah
  ]);


  // ============================================================
  // RATA-RATA KELENGKAPAN INVENTARIS
  // ============================================================

  const inventoryScoredUnits = useMemo(() => {
    return unitMetrics.filter(
      (item) => item.inventory.totalBobot > 0
    );
  }, [
    unitMetrics
  ]);

  const averageInventory = useMemo(() => {
    if (!inventoryScoredUnits.length) {
      return 0;
    }

    return inventoryScoredUnits.reduce(
      (sum, item) => sum + item.inventory.pctTercapai,
      0
    ) / inventoryScoredUnits.length;
  }, [
    inventoryScoredUnits
  ]);


  // ============================================================
  // PERHITUNGAN KELAYAKAN
  // ============================================================

  const eligibilityScores = useMemo(() => {

    return units.flatMap((unit) => {

      const weights = db.kelayakanWeights.filter(
        (w) => w.tipe_rumah === unit.tipe_rumah
      );

      const totalWeight = weights.reduce(
        (sum, w) => sum + Number(w.bobot || 0),
        0
      );

      const required = KELAYAKAN_COMPONENTS.filter(
        (c) => c.jumlahByType[unit.tipe_rumah] > 0
      );

      if (
        !weights.length ||
        Math.abs(totalWeight - 100) > 0.01 ||
        weights.length !== required.length
      ) {
        return [];
      }

      const values = kelayakanItems.filter(
        (k) => k.unit_id === unit.id
      );

      const allConfigured = required.every(
        (component) =>
          weights.some(
            (w) =>
              w.komponen.toLowerCase() ===
              component.komponen.toLowerCase()
          )
      ) && weights.every((w) => {

        const item = values.find(
          (k) =>
            k.komponen.toLowerCase() ===
            w.komponen.toLowerCase()
        );

        return Boolean(
          item &&
          item.jumlah > 0 &&
          item.baik +
            item.rusak_ringan +
            (item.rusak_sedang || 0) +
            item.rusak_berat === item.jumlah
        );
      });

      if (
        !allConfigured ||
        values.length < required.length
      ) {
        return [];
      }

      const score = weights.reduce((sub, w) => {

        const item = values.find(
          (k) =>
            k.komponen.toLowerCase() ===
            w.komponen.toLowerCase()
        );

        if (!item || !item.jumlah) {
          return sub;
        }

        return sub + (
          Number(w.bobot) / 100
        ) * (
          (
            item.baik * Number(w.skor_baik) +
            item.rusak_ringan * Number(w.skor_rusak_ringan) +
            (item.rusak_sedang || 0) *
              Number(w.skor_rusak_sedang || 0) +
            item.rusak_berat * Number(w.skor_rusak_berat)
          ) / item.jumlah
        );

      }, 0);

      return [Math.min(100, score)];
    });

  }, [
    units,
    db.kelayakanWeights,
    kelayakanItems
  ]);

  const averageEligibility = useMemo(() => {
    if (!eligibilityScores.length) {
      return null;
    }

    return eligibilityScores.reduce(
      (sum, score) => sum + score,
      0
    ) / eligibilityScores.length;
  }, [
    eligibilityScores
  ]);


  // ============================================================
  // DISTRIBUSI TIPE RUMAH
  // Mengikuti filter wilayah Dashboard.
  // ============================================================

  const byType = useMemo(() => {
    return HOUSE_TYPES.map((houseType) => ({
      type: houseType,
      total: units.filter(
        (u) => u.tipe_rumah === houseType
      ).length
    }));
  }, [
    units
  ]);


  // ============================================================
  // KELENGKAPAN INVENTARIS PER WILAYAH
  //
  // PENTING:
  // Tidak mengikuti filter Dashboard.
  // Seluruh wilayah aktif dari Master Wilayah tetap ditampilkan.
  // Wilayah tanpa inventaris ditampilkan dengan nilai 0%.
  // Urutan mengikuti kode wilayah.
  // ============================================================

  const inventoryByWilayah = useMemo((): DashboardWilayahMetric[] => {

    return wilayah.map((w) => {

      const regionUnits = allUnitMetrics.filter(
        (m) =>
          m.unit.kode_wilayah === w.kode_wilayah
      );

      const scoredUnits = regionUnits.filter(
        (m) => m.inventory.totalBobot > 0
      );

      const average = scoredUnits.length
        ? scoredUnits.reduce(
            (sum, item) =>
              sum + item.inventory.pctTercapai,
            0
          ) / scoredUnits.length
        : 0;

      return {
        kode: w.kode_wilayah,
        unit: scoredUnits.length,
        totalUnits: regionUnits.length,
        inventory: Number(average.toFixed(1))
      };

    }).sort((a, b) =>
      a.kode.localeCompare(
        b.kode,
        undefined,
        { numeric: true }
      )
    );

  }, [
    wilayah,
    allUnitMetrics
  ]);


  // ============================================================
  // WILAYAH YANG PERLU PERHATIAN
  // Mengikuti filter Dashboard.
  // ============================================================

  const attentionWilayah = useMemo(() => {

    return inventoryByWilayah
      .filter((item) => {
        const matchesFilter =
          selectedWilayah === ALL_WILAYAH ||
          item.kode === selectedWilayah;

        return matchesFilter && item.unit > 0;
      })
      .sort((a, b) =>
        a.inventory - b.inventory
      )
      .slice(0, 6);

  }, [
    inventoryByWilayah,
    selectedWilayah
  ]);


  // ============================================================
  // STATISTIK DASHBOARD
  // Mengikuti filter wilayah.
  // ============================================================

  const stats = useMemo(() => {

    const inventoryReady = unitMetrics.filter(
      (m) => m.inventory.totalItems > 0
    ).length;

    return {
      units: units.length,

      vacant: units.filter(
        (u) => u.status_unit === 'Kosong'
      ).length,

      repair: units.filter(
        (u) => u.status_unit === 'Perbaikan'
      ).length,

      inventoryReady,

      inventoryEmpty: Math.max(
        0,
        units.length - inventoryReady
      ),

      residentUnits: new Set(
        residents.map((r) => r.unit_id)
      ).size,

      wilayahCount:
        selectedWilayah === ALL_WILAYAH
          ? wilayah.length
          : units.length > 0
            ? 1
            : 0
    };

  }, [
    units,
    unitMetrics,
    residents,
    wilayah,
    selectedWilayah
  ]);


  // ============================================================
  // LABEL FILTER
  // ============================================================

  const filterDescription =
    selectedWilayah === ALL_WILAYAH
      ? 'seluruh wilayah yang dapat diakses akun Anda'
      : `wilayah ${selectedWilayah}`;


  // ============================================================
  // TAMPILAN
  // ============================================================

  return (
    <div className="flex flex-col gap-4 sm:gap-5">


      {/* ====================================================== */}
      {/* PERINGATAN DATA TRIAL */}
      {/* ====================================================== */}

      {totalTrialCount > 0 && showTrial && (
        <div className="flex items-center gap-2 rounded-2xl border border-orange-500/35 bg-orange-500/10 px-4 py-3 text-xs text-orange-800 dark:text-orange-200">

          <AlertCircle className="h-4 w-4 shrink-0" />

          Dashboard memuat {totalTrialCount} record TRIAL.
          Gunakan kontrol TRIAL untuk menampilkan data produksi saja.

        </div>
      )}


      {/* ====================================================== */}
      {/* HEADER DAN FILTER WILAYAH */}
      {/* ====================================================== */}

      <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">

        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-emerald-600 dark:text-emerald-400">
            Housing Overview
          </p>

          <h2 className="mt-1 text-xl font-extrabold text-slate-900 dark:text-white sm:text-2xl">
            Ringkasan Unit Wilayah Housing
          </h2>

          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Kondisi aktual perumahan berdasarkan wilayah yang dipilih.
          </p>
        </div>


        <div className="flex flex-wrap items-end gap-2">

          {/* FILTER WILAYAH */}
          <div className="min-w-[190px] flex-1 sm:flex-none">

            <label
              htmlFor="dashboard-wilayah-filter"
              className="mb-1.5 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500"
            >
              <Filter className="h-3.5 w-3.5" />
              Filter Wilayah
            </label>

            <select
              id="dashboard-wilayah-filter"
              value={selectedWilayah}
              onChange={(e) =>
                setSelectedWilayah(e.target.value)
              }
              className="input-glass !py-2.5 text-xs font-semibold"
            >
              <option value={ALL_WILAYAH}>
                Semua Wilayah
              </option>

              {wilayah.map((w) => (
                <option
                  key={w.id}
                  value={w.kode_wilayah}
                >
                  {w.kode_wilayah}
                  {w.region ? ` · ${w.region}` : ''}
                </option>
              ))}
            </select>

          </div>


          <button
            type="button"
            onClick={() => onNavigate('perumahan')}
            className="btn-primary self-end text-xs"
          >
            Buka Unit Wilayah Housing
            <ArrowRight className="h-4 w-4" />
          </button>

        </div>

      </div>


      {/* ====================================================== */}
      {/* KPI CARDS */}
      {/* ====================================================== */}

      {/* FILTER WILAYAH DASHBOARD */}
<GlassCard className="!p-3 sm:!p-4">
  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">

    <div>
      <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
        <MapPin className="h-4 w-4 text-emerald-600" />
        Filter Wilayah
      </div>

      <p className="mt-1 text-xs text-slate-500">
        Pilih wilayah untuk melihat ringkasan data perumahan.
      </p>
    </div>

    <select
      value={selectedWilayah}
      onChange={(e) => setSelectedWilayah(e.target.value)}
      className="input-glass !w-full sm:!w-64"
    >
      <option value={ALL_WILAYAH}>Semua Wilayah</option>

      {wilayah.map((w) => (
        <option key={w.id} value={w.kode_wilayah}>
          {w.kode_wilayah}
        </option>
      ))}
    </select>

  </div>
</GlassCard>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">

        <KpiCard
          title="Total Unit Perumahan"
          value={stats.units.toLocaleString('id-ID')}
          subtitle={
            selectedWilayah === ALL_WILAYAH
              ? `${stats.wilayahCount} wilayah aktif`
              : `Data wilayah ${selectedWilayah}`
          }
          icon={<Building2 className="h-5 w-5" />}
          accent="emerald"
        />


        <KpiCard
          title="Kelengkapan Inventaris"
          value={`${averageInventory.toFixed(1)}%`}
          subtitle={`${inventoryScoredUnits.length} unit memiliki standar inventaris yang tersedia`}
          progressPct={averageInventory}
          icon={<PackageCheck className="h-5 w-5" />}
          accent={
            averageInventory >= 80
              ? 'emerald'
              : 'amber'
          }
        />


        <KpiCard
          title="Tingkat Kelayakan"
          value={
            averageEligibility === null
              ? 'Belum diatur'
              : `${averageEligibility.toFixed(1)}%`
          }
          subtitle={
            averageEligibility === null
              ? 'Belum ada unit dengan penilaian berbobot lengkap'
              : `${eligibilityScores.length} unit telah dinilai`
          }
          progressPct={averageEligibility ?? 0}
          icon={<ShieldCheck className="h-5 w-5" />}
          accent="sky"
        />


        <KpiCard
          title="Penghuni Aktif"
          value={residents.length.toLocaleString('id-ID')}
          subtitle={`${stats.residentUnits} unit memiliki penghuni`}
          icon={<Users className="h-5 w-5" />}
          accent="sky"
        />

      </div>


      {/* ====================================================== */}
      {/* CHART DISTRIBUSI DAN INVENTARIS PER WILAYAH */}
      {/* ====================================================== */}

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">


        {/* DISTRIBUSI TIPE RUMAH */}
        <GlassCard className="min-w-0 lg:col-span-5">

          <div className="mb-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Distribusi Tipe Rumah
            </h3>

            <p className="text-xs text-slate-500">
              Jumlah unit berdasarkan tipe rumah · {filterDescription}.
            </p>
          </div>


          <div className="h-[250px] w-full">

            <ResponsiveContainer width="100%" height="100%">

              <PieChart>

                <Pie
                  data={byType.filter((x) => x.total > 0)}
                  dataKey="total"
                  nameKey="type"
                  innerRadius={58}
                  outerRadius={92}
                  paddingAngle={3}
                >
                  {byType.map((entry, index) => (
                    <Cell
                      key={entry.type}
                      fill={TYPE_COLORS[index]}
                    />
                  ))}
                </Pie>

                <Tooltip
                  formatter={(value) => [
                    `${value} unit`,
                    'Jumlah'
                  ]}
                />

              </PieChart>

            </ResponsiveContainer>

          </div>


          <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">

            {byType.map((item, index) => (
              <div
                key={item.type}
                className="rounded-lg bg-slate-100/80 p-2 text-center dark:bg-slate-800/70"
              >
                <div
                  className="text-[10px] font-bold"
                  style={{ color: TYPE_COLORS[index] }}
                >
                  {item.type}
                </div>

                <div className="text-sm font-extrabold text-slate-900 dark:text-white">
                  {item.total}
                </div>
              </div>
            ))}

          </div>

        </GlassCard>


        {/* KELENGKAPAN INVENTARIS SELURUH WILAYAH */}
        <GlassCard className="min-w-0 lg:col-span-7">

          <div className="mb-3">

            <div className="flex flex-wrap items-center justify-between gap-2">

              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Kelengkapan Inventaris per Wilayah
                </h3>

                <p className="text-xs text-slate-500">
                  Rata-rata kelengkapan inventaris berdasarkan Master Wilayah.
                </p>
              </div>

              <span className="rounded-lg bg-emerald-500/10 px-2.5 py-1 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                {inventoryByWilayah.length} Wilayah
              </span>

            </div>

            <p className="mt-1 text-[10px] text-slate-400">
              Grafik selalu menampilkan seluruh wilayah aktif yang dapat diakses,
              terlepas dari filter Dashboard.
            </p>

          </div>


          {inventoryByWilayah.length > 0 ? (

            <div className="h-[520px] w-full">

              <ResponsiveContainer width="100%" height="100%">

                <BarChart
                  data={inventoryByWilayah}
                  layout="vertical"
                  margin={{
                    top: 4,
                    right: 20,
                    left: 6,
                    bottom: 4
                  }}
                >

                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="rgba(148,163,184,0.2)"
                  />

                  <XAxis
                    type="number"
                    domain={[0, 100]}
                    tick={{ fontSize: 10 }}
                    tickFormatter={(value) => `${value}%`}
                  />

                  <YAxis
                    type="category"
                    dataKey="kode"
                    width={48}
                    tick={{
                      fontSize: 10,
                      fontWeight: 600
                    }}
                  />

                  <Tooltip
                    formatter={(value) => [
                      `${value}%`,
                      'Kelengkapan Inventaris'
                    ]}
                    labelFormatter={(label) => `Wilayah ${label}`}
                  />

                  <Bar
                    dataKey="inventory"
                    name="Kelengkapan"
                    fill="#0d9b78"
                    radius={[0, 6, 6, 0]}
                    maxBarSize={18}
                  />

                </BarChart>

              </ResponsiveContainer>

            </div>

          ) : (

            <div className="flex h-[280px] items-center justify-center text-center text-xs text-slate-500">
              Master wilayah belum tersedia untuk akun ini.
            </div>

          )}

        </GlassCard>

      </div>


      {/* ====================================================== */}
      {/* STATISTIK TAMBAHAN */}
      {/* ====================================================== */}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">

        <GlassCard>
          <div className="text-xs text-slate-500">
            Unit Kosong
          </div>

          <div className="mt-1 text-2xl font-extrabold text-slate-900 dark:text-white">
            {stats.vacant}
          </div>
        </GlassCard>


        <GlassCard>
          <div className="text-xs text-slate-500">
            Unit Dalam Perbaikan
          </div>

          <div className="mt-1 text-2xl font-extrabold text-rose-600">
            {stats.repair}
          </div>
        </GlassCard>


        <GlassCard>
          <div className="text-xs text-slate-500">
            Unit Belum Memiliki Checklist Inventaris
          </div>

          <div className="mt-1 text-2xl font-extrabold text-amber-600">
            {stats.inventoryEmpty}
          </div>
        </GlassCard>

      </div>


      {/* ====================================================== */}
      {/* WILAYAH YANG PERLU PERHATIAN */}
      {/* ====================================================== */}

      <GlassCard>

        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">

          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Wilayah yang Perlu Perhatian
            </h3>

            <p className="text-xs text-slate-500">
              Wilayah dengan kelengkapan inventaris paling rendah
              dari unit yang sudah memiliki standar inventaris.
            </p>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('perumahan')}
            className="btn-ghost text-xs"
          >
            Buka semua wilayah
            <ArrowRight className="h-3.5 w-3.5" />
          </button>

        </div>


        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">

          {attentionWilayah.map((item) => (

            <button
              key={item.kode}
              type="button"
              onClick={() => {
                onSelectWilayah?.(item.kode);
                onNavigate('perumahan');
              }}
              className="rounded-xl border border-slate-200 p-3 text-left transition hover:border-emerald-400 dark:border-slate-800"
            >

              <div className="flex items-center justify-between">

                <span className="flex items-center gap-2 text-sm font-extrabold">
                  <MapPin className="h-4 w-4 text-emerald-500" />
                  {item.kode}
                </span>

                <span className="text-xs font-bold">
                  {item.inventory.toFixed(1)}%
                </span>

              </div>

              <div className="mt-2">
                <MiniProgressBar value={item.inventory} />
              </div>

              <div className="mt-1 text-[10px] text-slate-500">
                {item.unit} unit memiliki standar inventaris
              </div>

            </button>

          ))}


          {attentionWilayah.length === 0 && (
            <p className="py-4 text-xs text-slate-500">
              Belum ada wilayah dengan unit yang memiliki standar inventaris
              pada filter yang dipilih.
            </p>
          )}

        </div>

      </GlassCard>

    </div>
  );
};