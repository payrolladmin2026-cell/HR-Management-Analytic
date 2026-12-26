import { HouseType, InventoryTemplateItem } from '../types/housing';

type RawTpl = [number, string, string, string, number, number, 'Must Have' | 'Need To Have' | 'Nice To Have'];

const GH_RAW: RawTpl[] = [
  [1, 'AC', '5 Tahun', '1 PK', 4, 8.0, 'Must Have'],
  [2, 'Ceiling Fan', '5 Tahun', '1', 1, 4.0, 'Must Have'],
  [3, 'Dispenser', '3 Tahun', '1', 1, 4.0, 'Need To Have'],
  [4, 'Kompor Gas', '5 Tahun', '2 tungku', 1, 4.0, 'Must Have'],
  [5, 'Tabung Gas', '-', '12 Kg', 1, 4.0, 'Must Have'],
  [6, 'Selang Gas + Regulator', '3 Tahun', '1', 1, 4.0, 'Must Have'],
  [7, 'Sofa / Kursi Tamu Set', '5 Tahun', 'Sofa (3 2 1)', 1, 4.0, 'Need To Have'],
  [8, 'Meja Rias', '5 Tahun', '1', 4, 4.0, 'Nice To Have'],
  [9, 'Parabola Complete', '3 Tahun', '1', 1, 2.0, 'Nice To Have'],
  [10, 'Rak TV', '3 Tahun', '1', 1, 2.0, 'Nice To Have'],
  [11, 'Blender', '3 Tahun', '1', 1, 4.0, 'Nice To Have'],
  [12, 'Rice Cooker', '3 Tahun', '1', 1, 4.0, 'Need To Have'],
  [13, 'Setrika', '3 Tahun', '1', 1, 2.0, 'Nice To Have'],
  [14, 'Meja Setrika', '3 Tahun', '1', 1, 1.0, 'Nice To Have'],
  [15, 'TV', '5 Tahun', 'LCD 32"', 1, 4.0, 'Need To Have'],
  [16, 'Lemari Es', '5 Tahun', '2 Pintu', 1, 4.0, 'Must Have'],
  [17, 'Lemari Makan', '3 Tahun', '3 Pintu Aluminium Kaca', 1, 4.0, 'Need To Have'],
  [18, 'Lemari Pakaian', '3 Tahun', '2 Pintu', 4, 2.0, 'Must Have'],
  [19, 'Meja Makan Set (6 Kursi)', '5 Tahun', '6 Kursi', 1, 4.0, 'Need To Have'],
  [20, 'Gorden', '3 Tahun', 'Set', 14, 2.0, 'Need To Have'],
  [21, 'Spring Bed Set', '3 Tahun', '100 x 200', 8, 4.0, 'Must Have'],
  [22, 'Bantal', 'Conditional', '1', 8, 1.0, 'Need To Have'],
  [23, 'Guling', 'Conditional', '1', 8, 1.0, 'Need To Have'],
  [24, 'Cermin Wastafel', '5 Tahun', '49 x 60', 2, 1.0, 'Nice To Have'],
  [25, 'Mesin Cuci 2 Tabung', '5 Tahun', '1', 1, 4.0, 'Need To Have'],
  [26, 'Jemuran Handuk (dalam)', '3 Tahun', '1', 4, 1.0, 'Nice To Have'],
  [27, 'Bed Cover Set', 'Conditional', '100 x 200', 8, 2.0, 'Nice To Have'],
  [28, 'Selimut', 'Conditional', '1', 8, 2.0, 'Need To Have'],
  [29, 'Piring Makan + Sendok Garpu', 'Conditional', 'Lusin (12 pcs)', 12, 1.0, 'Need To Have'],
  [30, 'Piring Sayur', 'Conditional', 'Lusin (12 pcs)', 12, 1.0, 'Nice To Have'],
  [31, 'Mangkok Sayur + Sendok', 'Conditional', 'Lusin (12 pcs)', 12, 1.0, 'Nice To Have'],
  [32, 'Kuali / Wajan + Sendok', 'Conditional', 'Set', 1, 1.0, 'Need To Have'],
  [33, 'Panci Susun 3 (6-7-8 inch)', 'Conditional', 'Set', 1, 0.5, 'Nice To Have'],
  [34, 'Cangkir Teh/Kopi + Sendok', 'Conditional', 'Lusin (12 pcs)', 12, 1.0, 'Nice To Have'],
  [35, 'Gelas Minum', 'Conditional', 'Lusin (12 pcs)', 12, 1.0, 'Need To Have'],
  [36, 'Tempat Nasi + Sendok', 'Conditional', 'Set', 1, 0.5, 'Nice To Have'],
  [37, 'Tempat Garam Gula', 'Conditional', 'Set', 1, 0.5, 'Nice To Have'],
  [38, 'Tudung Saji', 'Conditional', 'pcs', 1, 1.0, 'Nice To Have'],
  [39, 'Gantungan Baju (KT/KM/PM/PD)', 'Conditional', 'pcs (4KT, 3KM, 1PM, 1PD)', 9, 0.5, 'Nice To Have'],
  [40, 'Gayung Air', 'Conditional', 'pcs', 3, 4.0, 'Must Have'],
];

const CM_RAW: RawTpl[] = [
  [1, 'AC', '5 Tahun', '1 PK', 1, 5.0, 'Must Have'],
  [2, 'Ceiling Fan', '5 Tahun', '1', 3, 5.0, 'Must Have'],
  [3, 'Dispenser', '3 Tahun', '1', 1, 5.0, 'Need To Have'],
  [4, 'Kompor Gas', '5 Tahun', '2 tungku', 1, 5.0, 'Must Have'],
  [5, 'Tabung Gas', '-', '12 Kg', 1, 5.0, 'Must Have'],
  [6, 'Selang Gas + Regulator', '3 Tahun', '1', 1, 5.0, 'Must Have'],
  [7, 'Sofa / Kursi Tamu Set', '5 Tahun', 'Sofa (3 2 1)', 1, 5.0, 'Need To Have'],
  [8, 'Meja Rias', '5 Tahun', '1', 1, 5.0, 'Nice To Have'],
  [9, 'Parabola Complete', '3 Tahun', '1', 1, 5.0, 'Nice To Have'],
  [10, 'Rak TV', '3 Tahun', '1', 1, 2.0, 'Nice To Have'],
  [11, 'Rice Cooker', '3 Tahun', '1', 1, 1.0, 'Need To Have'],
  [12, 'Setrika', '3 Tahun', '1', 1, 1.0, 'Nice To Have'],
  [13, 'Meja Setrika', '3 Tahun', '1', 1, 1.0, 'Nice To Have'],
  [14, 'TV', '5 Tahun', 'LCD 32"', 1, 5.0, 'Need To Have'],
  [15, 'Lemari Es', '5 Tahun', '2 Pintu', 1, 5.0, 'Must Have'],
  [16, 'Lemari Makan', '3 Tahun', '3 Pintu Aluminium Kaca', 1, 5.0, 'Need To Have'],
  [17, 'Lemari Pakaian', '3 Tahun', '3 Pintu', 1, 5.0, 'Must Have'],
  [18, 'Lemari Pakaian', '3 Tahun', '2 Pintu', 2, 5.0, 'Must Have'],
  [19, 'Meja Makan Set (4 Kursi)', '5 Tahun', '4 Kursi', 1, 5.0, 'Need To Have'],
  [20, 'Gorden', '3 Tahun', 'Set', 12, 3.0, 'Need To Have'],
  [21, 'Spring Bed Set', '3 Tahun', '180 x 200', 1, 5.0, 'Must Have'],
  [22, 'Spring Bed Set', '3 Tahun', '100 x 200', 2, 5.0, 'Must Have'],
  [23, 'Bantal', 'Conditional', '1', 4, 1.0, 'Need To Have'],
  [24, 'Guling', 'Conditional', '1', 4, 1.0, 'Need To Have'],
  [25, 'Cermin Wastafel', '5 Tahun', '49 x 60', 1, 1.0, 'Nice To Have'],
  [26, 'Jemuran Handuk (dalam)', '3 Tahun', '1', 1, 1.0, 'Nice To Have'],
  [27, 'Sprei', 'Conditional', 'Set', 3, 3.0, 'Must Have'],
];

const C_D_RAW: RawTpl[] = [
  [1, 'Ceiling Fan', '5 Tahun', '1', 3, 5.0, 'Must Have'],
  [2, 'Kompor Gas', '5 Tahun', '2 tungku', 1, 5.0, 'Must Have'],
  [3, 'Tabung Gas', '-', '12 Kg', 1, 5.0, 'Must Have'],
  [4, 'Selang Gas + Regulator', '3 Tahun', '1', 1, 5.0, 'Must Have'],
  [5, 'Sofa / Kursi Tamu Set', '5 Tahun', 'Sofa (3 2 1)', 1, 10.0, 'Need To Have'],
  [6, 'Lemari Makan', '3 Tahun', '2 Pintu Aluminium Kaca', 1, 10.0, 'Need To Have'],
  [7, 'Lemari Pakaian', '3 Tahun', '3 Pintu', 1, 10.0, 'Must Have'],
  [8, 'Lemari Pakaian', '3 Tahun', '2 Pintu', 2, 10.0, 'Must Have'],
  [9, 'Meja Makan Set (4 Kursi)', '5 Tahun', '4 Kursi', 1, 10.0, 'Must Have'],
  [10, 'Spring Bed Set', '3 Tahun', '180 x 200', 1, 10.0, 'Must Have'],
  [11, 'Spring Bed Set', '3 Tahun', '100 x 200', 2, 10.0, 'Must Have'],
  [12, 'Gorden', 'Conditional', 'Set', 12, 5.0, 'Need To Have'],
  [13, 'Sprei', 'Conditional', 'Set', 3, 5.0, 'Must Have'],
];

const D_PLUS_RAW: RawTpl[] = [
  [1, 'Ceiling Fan', '5 Tahun', '1', 2, 10.0, 'Must Have'],
  [2, 'Kompor Gas', '5 Tahun', '2 tungku', 1, 10.0, 'Must Have'],
  [3, 'Tabung Gas', '-', '12 Kg', 1, 10.0, 'Must Have'],
  [4, 'Selang Gas + Regulator', '3 Tahun', '1', 1, 10.0, 'Must Have'],
  [5, 'Sofa / Kursi Tamu Set', '5 Tahun', 'Sofa (3 2 1)', 1, 5.0, 'Need To Have'],
  [6, 'Lemari Makan', '3 Tahun', '2 Pintu Aluminium Kaca', 1, 5.0, 'Need To Have'],
  [7, 'Lemari Pakaian', '3 Tahun', '3 Pintu', 1, 5.0, 'Must Have'],
  [8, 'Lemari Pakaian', '3 Tahun', '2 Pintu', 1, 10.0, 'Must Have'],
  [9, 'Meja Makan Set (4 Kursi)', '5 Tahun', '4 Kursi', 1, 5.0, 'Must Have'],
  [10, 'Spring Bed Set', '3 Tahun', '180 x 200', 1, 10.0, 'Must Have'],
  [11, 'Spring Bed Set', '3 Tahun', '100 x 200', 1, 10.0, 'Must Have'],
  [12, 'Sprei', 'Conditional', 'Set', 2, 10.0, 'Must Have'],
];

function mapTpl(tipe: HouseType, raw: RawTpl[]): InventoryTemplateItem[] {
  return raw.map(([no, nama, masa, spec, qty, bobot, wajib]) => ({
    id: `TPL-${tipe}-${no}`,
    tipe_rumah: tipe,
    no_urut: no,
    nama_barang: nama,
    masa_pakai: masa,
    spesifikasi: spec,
    qty_standar: qty,
    bobot,
    status_wajib: wajib,
  }));
}

export const STANDARD_INVENTORY_TEMPLATES: InventoryTemplateItem[] = [
  ...mapTpl('GH', GH_RAW),
  ...mapTpl('CM', CM_RAW),
  ...mapTpl('C', C_D_RAW),
  ...mapTpl('D', C_D_RAW),
  ...mapTpl('D+', D_PLUS_RAW),
];

export interface KelayakanTemplateComp {
  komponen: string;
  satuan: string;
  jumlahByType: Record<HouseType, number>;
}

/**
 * 20 Komponen Standar Kelayakan Bangunan (19 untuk Tipe E tanpa Kaca Ventilasi WC)
 */
export const KELAYAKAN_COMPONENTS: KelayakanTemplateComp[] = [
  { komponen: 'Pintu Utama', satuan: 'Unit', jumlahByType: { GH: 2, CM: 2, C: 2, D: 2, 'D+': 2, E: 2 } },
  { komponen: 'Pintu Kamar', satuan: 'Unit', jumlahByType: { GH: 5, CM: 4, C: 2, D: 2, 'D+': 2, E: 2 } },
  { komponen: 'Pintu Kamar Mandi', satuan: 'Unit', jumlahByType: { GH: 3, CM: 3, C: 2, D: 1, 'D+': 1, E: 1 } },
  { komponen: 'Jendela', satuan: 'Unit', jumlahByType: { GH: 17, CM: 14, C: 10, D: 6, 'D+': 6, E: 6 } },
  { komponen: 'Lantai Cor', satuan: 'Area', jumlahByType: { GH: 5, CM: 9, C: 3, D: 7, 'D+': 7, E: 6 } },
  { komponen: 'Lantai Keramik', satuan: 'Area', jumlahByType: { GH: 9, CM: 7, C: 7, D: 1, 'D+': 1, E: 0 } },
  { komponen: 'Dinding', satuan: 'Area', jumlahByType: { GH: 20, CM: 18, C: 10, D: 8, 'D+': 8, E: 8 } },
  { komponen: 'Plafon', satuan: 'Area', jumlahByType: { GH: 12, CM: 10, C: 10, D: 6, 'D+': 6, E: 6 } },
  { komponen: 'Atap', satuan: 'Area', jumlahByType: { GH: 1, CM: 1, C: 1, D: 1, 'D+': 1, E: 1 } },
  { komponen: 'Meja Dapur', satuan: 'Unit', jumlahByType: { GH: 1, CM: 1, C: 1, D: 1, 'D+': 1, E: 1 } },
  { komponen: 'Keramik Kamar Mandi', satuan: 'Area', jumlahByType: { GH: 3, CM: 3, C: 3, D: 2, 'D+': 2, E: 2 } },
  { komponen: 'Bak Air', satuan: 'Unit', jumlahByType: { GH: 3, CM: 3, C: 2, D: 1, 'D+': 1, E: 1 } },
  { komponen: 'Pipa Air Bersih', satuan: 'Set', jumlahByType: { GH: 1, CM: 1, C: 1, D: 1, 'D+': 1, E: 1 } },
  { komponen: 'Kran Air Bersih', satuan: 'Unit', jumlahByType: { GH: 8, CM: 6, C: 4, D: 2, 'D+': 2, E: 2 } },
  { komponen: 'Septick Tank', satuan: 'Unit', jumlahByType: { GH: 2, CM: 1, C: 1, D: 1, 'D+': 1, E: 1 } },
  { komponen: 'Parit', satuan: 'Area', jumlahByType: { GH: 1, CM: 1, C: 1, D: 1, 'D+': 1, E: 1 } },
  { komponen: 'Meteran Listrik', satuan: 'Unit', jumlahByType: { GH: 1, CM: 1, C: 1, D: 1, 'D+': 1, E: 1 } },
  { komponen: 'Panel Listrik', satuan: 'Unit', jumlahByType: { GH: 10, CM: 10, C: 8, D: 6, 'D+': 6, E: 6 } },
  { komponen: 'Kloset', satuan: 'Unit', jumlahByType: { GH: 3, CM: 3, C: 2, D: 1, 'D+': 1, E: 1 } },
  { komponen: 'Kaca Ventilasi WC', satuan: 'Unit', jumlahByType: { GH: 3, CM: 3, C: 2, D: 1, 'D+': 1, E: 0 } },
];
