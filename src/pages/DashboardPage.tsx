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
  Cell,
  Legend
} from 'recharts';

import { useData } from '../context/DataDraftContext';
import { useAuth } from '../context/AuthContext';
import {
  GlassCard,
  KpiCard,
  MiniProgressBar
} from '../components/GlassCard';

import { PageKey } from '../types/housing';
import {
  summarizeInventoryUnit,
  summarizeKelayakanUnit,
  validateKelayakanRow,
} from '../services/analytics';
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

interface DashboardEligibilityMetric {
  kode: string;
  unit: number;
  totalUnits: number;
  eligibility: number | null;
}

interface DashboardOccupancyTypeMetric {
  type: string;
  unitCount: number;
  kapasitas: number;
  penghuni: number;
  occupancyPct: number | null;
  overCapacityUnits: number;
}

interface DashboardOccupancyUnitMetric {
  key: string;
  kodeWilayah: string;
  type: string;
  nomorRumah: string;
  kapasitas: number;
  penghuni: number;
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
  // PERHITUNGAN KELAYAKAN BERDASARKAN KONDISI FISIK RUMAH
  // Menggunakan checklist komponen dan persentase Baik.
  // Tidak lagi bergantung pada master bobot/penilaian lama.
  // ============================================================

  const allEligibilityUnitScores = useMemo(() => {
    return allUnits.flatMap((unit) => {
      const required = KELAYAKAN_COMPONENTS.filter(
        (component) => Number(component.jumlahByType[unit.tipe_rumah] || 0) > 0
      );

      const values = allKelayakanItems.filter(
        (item) => item.unit_id === unit.id
      );

      // Unit hanya masuk hitungan bila seluruh komponen standar terisi tepat satu kali.
      if (!required.length || values.length !== required.length) {
        return [];
      }

      const allComplete = required.every((component) => {
        const matches = values.filter(
          (item) =>
            item.komponen.trim().toLowerCase() ===
            component.komponen.trim().toLowerCase()
        );

        if (matches.length !== 1) return false;

        const item = matches[0];
        const expectedQty = Number(component.jumlahByType[unit.tipe_rumah]);

        return (
          Number(item.jumlah) === expectedQty &&
          validateKelayakanRow(item).isValid
        );
      });

      if (!allComplete) return [];

      const summary = summarizeKelayakanUnit(values);
      if (summary.invalidRows > 0 || summary.totalJumlah <= 0) return [];

      return [{
        unitId: unit.id,
        kodeWilayah: unit.kode_wilayah,
        pctBaik: summary.pctBaik,
      }];
    });
  }, [
    allUnits,
    allKelayakanItems
  ]);

  // Terapkan filter Dashboard hanya pada KPI tingkat kelayakan.
  const eligibilityUnitScores = useMemo(() => {
    if (selectedWilayah === ALL_WILAYAH) return allEligibilityUnitScores;
    return allEligibilityUnitScores.filter(
      (item) => item.kodeWilayah === selectedWilayah
    );
  }, [allEligibilityUnitScores, selectedWilayah]);

  // Rata-rata persentase kondisi Baik dari unit yang checklist-nya lengkap.
  const averageEligibility = useMemo(() => {
    if (!eligibilityUnitScores.length) return null;

    return eligibilityUnitScores.reduce(
      (sum, item) => sum + item.pctBaik,
      0
    ) / eligibilityUnitScores.length;
  }, [eligibilityUnitScores]);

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
  // TINGKAT KELAYAKAN PER WILAYAH
  // Menggunakan persentase kondisi Baik dari unit dengan checklist lengkap.
  // Wilayah tanpa checklist lengkap tetap ditampilkan sebagai belum dinilai.
  // ============================================================

  const eligibilityByWilayah = useMemo((): DashboardEligibilityMetric[] => {
    return wilayah.map((w) => {
      const regionUnits = allUnits.filter(
        (unit) => unit.kode_wilayah === w.kode_wilayah
      );
      const scored = allEligibilityUnitScores.filter(
        (item) => item.kodeWilayah === w.kode_wilayah
      );
      const average = scored.length
        ? scored.reduce((sum, item) => sum + item.pctBaik, 0) / scored.length
        : null;

      return {
        kode: w.kode_wilayah,
        unit: scored.length,
        totalUnits: regionUnits.length,
        eligibility: average === null ? null : Number(average.toFixed(1)),
      };
    }).sort((a, b) => a.kode.localeCompare(b.kode, undefined, { numeric: true }));
  }, [wilayah, allUnits, allEligibilityUnitScores]);


  // ============================================================
  // PERBANDINGAN PENGHUNI AKTIF DENGAN KAPASITAS RUMAH
  // Hitung per unit terlebih dahulu agar unit yang kelebihan penghuni
  // tetap terdeteksi meskipun total per tipe rumah tampak seimbang.
  // ============================================================

  const occupancyByUnit = useMemo((): DashboardOccupancyUnitMetric[] => {
    const residentsByUnit = new Map<string, number>();

    residents.forEach((resident) => {
      const unitId = String(resident.unit_id || '').trim();
      if (!unitId) return;
      residentsByUnit.set(unitId, (residentsByUnit.get(unitId) || 0) + 1);
    });

    return units.map((unit) => ({
      key: unit.id,
      kodeWilayah: unit.kode_wilayah,
      type: unit.tipe_rumah,
      nomorRumah: unit.nomor_rumah,
      kapasitas: Math.max(0, Number(unit.kapasitas) || 0),
      penghuni: residentsByUnit.get(unit.id) || 0,
    })).sort((a, b) =>
      a.type.localeCompare(b.type) ||
      a.kodeWilayah.localeCompare(b.kodeWilayah, undefined, { numeric: true }) ||
      a.nomorRumah.localeCompare(b.nomorRumah, undefined, { numeric: true })
    );
  }, [units, residents]);

  const occupancyByType = useMemo((): DashboardOccupancyTypeMetric[] => {
    return HOUSE_TYPES.map((type) => {
      const typeUnits = occupancyByUnit.filter((unit) => unit.type === type);
      const kapasitas = typeUnits.reduce((sum, unit) => sum + unit.kapasitas, 0);
      const penghuni = typeUnits.reduce((sum, unit) => sum + unit.penghuni, 0);

      return {
        type,
        unitCount: typeUnits.length,
        kapasitas,
        penghuni,
        occupancyPct: kapasitas > 0 ? Number((penghuni / kapasitas * 100).toFixed(1)) : null,
        overCapacityUnits: typeUnits.filter((unit) => unit.kapasitas > 0 && unit.penghuni > unit.kapasitas).length,
      };
    }).filter((item) => item.unitCount > 0);
  }, [occupancyByUnit]);

  const occupancySummary = useMemo(() => {
    const totalCapacity = occupancyByUnit.reduce((sum, unit) => sum + unit.kapasitas, 0);
    const totalResidents = occupancyByUnit.reduce((sum, unit) => sum + unit.penghuni, 0);
    const overCapacityUnits = occupancyByUnit.filter(
      (unit) => unit.kapasitas > 0 && unit.penghuni > unit.kapasitas
    );
    const capacityNotConfigured = occupancyByUnit.filter(
      (unit) => unit.kapasitas <= 0
    );

    return {
      totalCapacity,
      totalResidents,
      occupancyPct: totalCapacity > 0 ? totalResidents / totalCapacity * 100 : null,
      overCapacityUnits,
      capacityNotConfigured,
    };
  }, [occupancyByUnit]);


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
              ? 'Belum dinilai'
              : `${averageEligibility.toFixed(1)}%`
          }
          subtitle={
            averageEligibility === null
              ? 'Belum ada unit dengan checklist kondisi lengkap'
              : `${eligibilityUnitScores.length} dari ${units.length} unit dinilai lengkap`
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
      {/* TIGA GRAFIK UTAMA DASHBOARD */}
      {/* ====================================================== */}

      <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-12 lg:items-stretch">

        <div className="grid min-w-0 grid-cols-1 gap-4 lg:col-span-4">
        {/* DISTRIBUSI TIPE RUMAH */}
        <GlassCard className="min-w-0">
          <div className="mb-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Distribusi Tipe Rumah
            </h3>
            <p className="text-xs text-slate-500">
              Jumlah unit berdasarkan tipe rumah · {filterDescription}.
            </p>
          </div>

          <div className="h-[230px] w-full sm:h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={byType.filter((x) => x.total > 0)}
                  dataKey="total"
                  nameKey="type"
                  innerRadius={58}
                  outerRadius={92}
                  paddingAngle={3}
                  stroke="none"
                >
                  {byType.map((entry, index) => (
                    <Cell key={entry.type} fill={TYPE_COLORS[index]} />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(value) => [`${value} unit`, 'Jumlah']}
                  contentStyle={{ borderRadius: 12, border: '1px solid rgba(148,163,184,.25)', fontSize: 12 }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>

          <div className="grid grid-cols-3 gap-2 sm:grid-cols-6 lg:grid-cols-3 2xl:grid-cols-6">
            {byType.map((item, index) => (
              <div
                key={item.type}
                className="rounded-lg bg-slate-100/80 p-2 text-center dark:bg-slate-800/70"
              >
                <div className="text-[10px] font-bold" style={{ color: TYPE_COLORS[index] }}>
                  {item.type}
                </div>
                <div className="text-sm font-extrabold text-slate-900 dark:text-white">
                  {item.total}
                </div>
              </div>
            ))}
          </div>
        </GlassCard>

        {/* PERBANDINGAN PENGHUNI DAN KAPASITAS PER TIPE RUMAH */}
        <GlassCard className="min-w-0">
          <div className="mb-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Penghuni vs Kapasitas Rumah
            </h3>
            <p className="text-xs text-slate-500">
              Perbandingan jumlah penghuni aktif dengan kapasitas seluruh unit per tipe rumah.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-xl bg-slate-100/80 p-2 dark:bg-slate-800/70">
              <div className="text-[9px] font-semibold text-slate-500">Penghuni aktif</div>
              <div className="mt-1 text-base font-extrabold text-slate-900 dark:text-white">
                {occupancySummary.totalResidents.toLocaleString('id-ID')}
              </div>
              <div className="text-[9px] text-slate-500">orang</div>
            </div>
            <div className="rounded-xl bg-slate-100/80 p-2 dark:bg-slate-800/70">
              <div className="text-[9px] font-semibold text-slate-500">Kapasitas</div>
              <div className="mt-1 text-base font-extrabold text-slate-900 dark:text-white">
                {occupancySummary.totalCapacity.toLocaleString('id-ID')}
              </div>
              <div className="text-[9px] text-slate-500">orang</div>
            </div>
            <div className="rounded-xl bg-slate-100/80 p-2 dark:bg-slate-800/70">
              <div className="text-[9px] font-semibold text-slate-500">Tingkat hunian</div>
              <div className={`mt-1 text-base font-extrabold ${
                occupancySummary.occupancyPct === null
                  ? 'text-slate-500'
                  : occupancySummary.occupancyPct > 100
                    ? 'text-rose-600'
                    : 'text-emerald-600'
              }`}>
                {occupancySummary.occupancyPct === null
                  ? '—'
                  : `${occupancySummary.occupancyPct.toFixed(1)}%`}
              </div>
              <div className="text-[9px] text-slate-500">dari kapasitas</div>
            </div>
          </div>

          {occupancyByType.length > 0 ? (
            <div className="mt-3 h-[230px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={occupancyByType}
                  margin={{ top: 6, right: 4, left: -16, bottom: 2 }}
                  barCategoryGap="24%"
                >
                  <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                  <XAxis dataKey="type" tick={{ fontSize: 10, fontWeight: 600 }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 9 }} axisLine={false} tickLine={false} width={32} />
                  <Tooltip
                    formatter={(value, name) => [`${Number(value ?? 0).toLocaleString('id-ID')} orang`, name]}
                    labelFormatter={(label, payload) => {
                      const item = payload?.[0]?.payload as DashboardOccupancyTypeMetric | undefined;
                      const ratio = item?.occupancyPct === null || item?.occupancyPct === undefined
                        ? 'kapasitas belum diatur'
                        : `${item.occupancyPct.toFixed(1)}% terisi`;
                      return `Tipe ${label} · ${item?.unitCount ?? 0} unit · ${ratio}`;
                    }}
                    contentStyle={{ borderRadius: 12, border: '1px solid rgba(148,163,184,.25)', fontSize: 11 }}
                  />
                  <Legend verticalAlign="top" height={24} wrapperStyle={{ fontSize: 9 }} />
                  <Bar dataKey="kapasitas" name="Kapasitas maksimal" fill="#64748b" radius={[4, 4, 0, 0]} maxBarSize={24} />
                  <Bar dataKey="penghuni" name="Penghuni aktif" fill="#0d9b78" radius={[4, 4, 0, 0]} maxBarSize={24} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="mt-3 flex h-[180px] items-center justify-center text-center text-xs text-slate-500">
              Belum ada unit rumah pada filter wilayah ini.
            </div>
          )}

          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
            {occupancyByType.map((item) => (
              <div key={item.type} className="rounded-lg border border-slate-200/70 p-2 dark:border-slate-700">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[10px] font-bold text-slate-500">{item.type}</span>
                  <span className="text-[9px] text-slate-400">{item.unitCount} unit</span>
                </div>
                <div className="mt-1 text-xs font-extrabold text-slate-900 dark:text-white">
                  {item.penghuni} / {item.kapasitas} orang
                </div>
                <div className={`mt-0.5 text-[9px] font-semibold ${
                  item.occupancyPct !== null && item.occupancyPct > 100
                    ? 'text-rose-600'
                    : 'text-emerald-600'
                }`}>
                  {item.occupancyPct === null ? 'Kapasitas belum diatur' : `${item.occupancyPct.toFixed(1)}% terisi`}
                </div>
              </div>
            ))}
          </div>

          {occupancySummary.overCapacityUnits.length > 0 && (
            <div className="mt-3 rounded-xl border border-rose-500/25 bg-rose-500/5 p-3">
              <div className="text-[10px] font-bold text-rose-600 dark:text-rose-300">
                {occupancySummary.overCapacityUnits.length} unit melebihi kapasitas
              </div>
              <div className="mt-1 flex flex-wrap gap-1.5">
                {occupancySummary.overCapacityUnits.slice(0, 5).map((unit) => (
                  <span key={unit.key} className="rounded-md bg-rose-500/10 px-2 py-1 text-[9px] font-semibold text-rose-700 dark:text-rose-200">
                    {unit.kodeWilayah} · {unit.nomorRumah} ({unit.penghuni}/{unit.kapasitas})
                  </span>
                ))}
                {occupancySummary.overCapacityUnits.length > 5 && (
                  <span className="px-1 py-1 text-[9px] text-rose-600">
                    +{occupancySummary.overCapacityUnits.length - 5} unit lainnya
                  </span>
                )}
              </div>
            </div>
          )}

          {occupancySummary.capacityNotConfigured.length > 0 && (
            <p className="mt-2 text-[9px] text-amber-600 dark:text-amber-300">
              {occupancySummary.capacityNotConfigured.length} unit belum memiliki kapasitas yang diatur.
            </p>
          )}

          <p className="mt-2 text-[9px] leading-relaxed text-slate-400">
            Tingkat hunian = total penghuni aktif ÷ total kapasitas × 100%. Nilai dapat lebih dari 100% jika ada kelebihan penghuni.
          </p>
        </GlassCard>
        </div>

        <div className="grid min-w-0 grid-cols-1 gap-4 lg:col-span-8 lg:grid-rows-2">

          {/* KELENGKAPAN INVENTARIS PER WILAYAH - BATANG VERTIKAL */}
          <GlassCard className="min-w-0 lg:h-full lg:min-h-0 lg:flex lg:flex-col">
            <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Kelengkapan Inventaris per Wilayah
                </h3>
                <p className="text-xs text-slate-500">
                  Rata-rata kelengkapan inventaris dari unit yang memiliki standar.
                </p>
                <p className="mt-1 text-[10px] text-slate-400">
                  Klik batang untuk memfilter Dashboard ke wilayah tersebut.
                </p>
              </div>
              <span className="shrink-0 rounded-lg bg-emerald-500/10 px-2.5 py-1 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                {inventoryByWilayah.length} Wilayah
              </span>
            </div>

            {inventoryByWilayah.length > 0 ? (
              <div className="overflow-x-auto pb-1 lg:min-h-0 lg:flex-1">
                <div className="h-[270px] min-w-[650px] sm:h-[300px] sm:min-w-0 lg:h-full lg:min-h-[270px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={inventoryByWilayah}
                      margin={{ top: 18, right: 12, left: 0, bottom: 10 }}
                      barCategoryGap="28%"
                      onClick={(state: any) => {
                        const code = state?.activePayload?.[0]?.payload?.kode;
                        if (typeof code === 'string') {
                          setSelectedWilayah((current) => current === code ? ALL_WILAYAH : code);
                        }
                      }}
                    >
                      <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                      <XAxis dataKey="kode" tick={{ fontSize: 10, fontWeight: 600 }} interval={0} axisLine={false} tickLine={false} />
                      <YAxis type="number" domain={[0, 100]} tick={{ fontSize: 10 }} tickFormatter={(value) => `${value}%`} axisLine={false} tickLine={false} width={42} />
                      <Tooltip
                        formatter={(value) => [`${Number(value ?? 0).toFixed(1)}%`, 'Kelengkapan Inventaris']}
                        labelFormatter={(label) => `Wilayah ${label}`}
                        contentStyle={{ borderRadius: 12, border: '1px solid rgba(148,163,184,.25)', fontSize: 12 }}
                      />
                      <Bar dataKey="inventory" name="Kelengkapan Inventaris" radius={[6, 6, 0, 0]} maxBarSize={24} cursor="pointer">
                        {inventoryByWilayah.map((item) => (
                          <Cell
                            key={item.kode}
                            fill={selectedWilayah === item.kode ? '#f59e0b' : '#0d9b78'}
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            ) : (
              <div className="flex h-[220px] items-center justify-center text-center text-xs text-slate-500">
                Master wilayah belum tersedia untuk akun ini.
              </div>
            )}
          </GlassCard>

          {/* TINGKAT KELAYAKAN PER WILAYAH - BATANG VERTIKAL */}
          <GlassCard className="min-w-0 lg:h-full lg:min-h-0 lg:flex lg:flex-col">
            <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Tingkat Kelayakan per Wilayah
                </h3>
                <p className="text-xs text-slate-500">
                  Rata-rata persentase kondisi Baik dari checklist rumah yang lengkap.
                </p>
                <p className="mt-1 text-[10px] text-slate-400">
                  Checklist belum lengkap tidak dianggap 0%; wilayah tersebut ditandai belum dinilai. Klik batang untuk memfilter Dashboard.
                </p>
              </div>
              <span className="shrink-0 rounded-lg bg-sky-500/10 px-2.5 py-1 text-[10px] font-bold text-sky-700 dark:text-sky-300">
                {eligibilityByWilayah.length} Wilayah
              </span>
            </div>

            {eligibilityByWilayah.length > 0 ? (
              <div className="overflow-x-auto pb-1 lg:min-h-0 lg:flex-1">
                <div className="h-[270px] min-w-[650px] sm:h-[300px] sm:min-w-0 lg:h-full lg:min-h-[270px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={eligibilityByWilayah}
                      margin={{ top: 18, right: 12, left: 0, bottom: 10 }}
                      barCategoryGap="28%"
                      onClick={(state: any) => {
                        const code = state?.activePayload?.[0]?.payload?.kode;
                        if (typeof code === 'string') {
                          setSelectedWilayah((current) => current === code ? ALL_WILAYAH : code);
                        }
                      }}
                    >
                      <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                      <XAxis dataKey="kode" tick={{ fontSize: 10, fontWeight: 600 }} interval={0} axisLine={false} tickLine={false} />
                      <YAxis type="number" domain={[0, 100]} tick={{ fontSize: 10 }} tickFormatter={(value) => `${value}%`} axisLine={false} tickLine={false} width={42} />
                      <Tooltip
                        formatter={(value, _name, item) => value === null || value === undefined
                          ? ['Belum dinilai', 'Tingkat Kelayakan']
                          : [`${Number(value).toFixed(1)}%`, 'Kondisi Baik']}
                        labelFormatter={(label, payload) => {
                          const item = payload?.[0]?.payload as DashboardEligibilityMetric | undefined;
                          return `Wilayah ${label} · ${item?.unit ?? 0}/${item?.totalUnits ?? 0} unit dinilai lengkap`;
                        }}
                        contentStyle={{ borderRadius: 12, border: '1px solid rgba(148,163,184,.25)', fontSize: 12 }}
                      />
                      <Bar dataKey="eligibility" name="Tingkat Kelayakan" radius={[6, 6, 0, 0]} maxBarSize={24} cursor="pointer">
                        {eligibilityByWilayah.map((item) => (
                          <Cell
                            key={item.kode}
                            fill={selectedWilayah === item.kode ? '#f59e0b' : '#0ea5e9'}
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            ) : (
              <div className="flex h-[220px] items-center justify-center text-center text-xs text-slate-500">
                Master wilayah belum tersedia untuk akun ini.
              </div>
            )}

            <div className="mt-2 flex flex-wrap gap-2 text-[10px] text-slate-500">
              {eligibilityByWilayah.filter((item) => item.unit === 0).length > 0 && (
                <span className="rounded-full bg-slate-100 px-2.5 py-1 dark:bg-slate-800">
                  {eligibilityByWilayah.filter((item) => item.unit === 0).length} wilayah belum memiliki checklist lengkap
                </span>
              )}
              <span className="rounded-full bg-sky-500/10 px-2.5 py-1 text-sky-700 dark:text-sky-300">
                {allEligibilityUnitScores.length} unit sudah dinilai lengkap
              </span>
            </div>
          </GlassCard>

        </div>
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