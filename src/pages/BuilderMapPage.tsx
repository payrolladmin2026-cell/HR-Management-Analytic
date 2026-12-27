import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState
} from 'react';

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

import {
  Box,
  Grid3X3,
  RotateCw,
  Undo2,
  Plus,
  Trash2,
  ZoomIn,
  ZoomOut,
  Home,
  ShieldAlert,
  Move3D,
  Maximize2,
  Minimize2,
  Building2,
  X,
  Users,
  PackageCheck,
  MapPin,
  CheckCircle2
} from 'lucide-react';

import { useData } from '../context/DataDraftContext';
import { useAuth } from '../context/AuthContext';
import {
  GlassCard,
  StatusBadge
} from '../components/GlassCard';
import { Modal } from '../components/Modal';
import { buildUid } from '../services/analytics';

import {
  MapBlockRecord,
  UnitRecord,
  HouseType
} from '../types/housing';


// ============================================================
// WARNA ATAP BERDASARKAN TIPE RUMAH
// ============================================================

const ROOF_COLORS: Record<HouseType, number> = {
  GH: 0x059669,
  CM: 0x0d9488,
  C: 0x0ea5e9,
  D: 0xd97706,
  'D+': 0x8b5cf6,
  E: 0x64748b
};

const ROOF_COLOR_HEX: Record<HouseType, string> = {
  GH: '#059669',
  CM: '#0d9488',
  C: '#0ea5e9',
  D: '#d97706',
  'D+': '#8b5cf6',
  E: '#64748b'
};


// ============================================================
// UKURAN RUMAH BERDASARKAN TIPE
// GH TERBESAR -> E TERKECIL
// ============================================================

interface HouseDimension {
  width: number;
  depth: number;
  height: number;
  roofHeight: number;
}

const HOUSE_DIMENSIONS: Record<HouseType, HouseDimension> = {
  GH: {
    width: 1.85,
    depth: 1.55,
    height: 0.95,
    roofHeight: 0.58
  },
  CM: {
    width: 1.65,
    depth: 1.4,
    height: 0.88,
    roofHeight: 0.52
  },
  C: {
    width: 1.45,
    depth: 1.25,
    height: 0.82,
    roofHeight: 0.46
  },
  D: {
    width: 1.3,
    depth: 1.12,
    height: 0.75,
    roofHeight: 0.42
  },
  'D+': {
    width: 1.17,
    depth: 1.02,
    height: 0.69,
    roofHeight: 0.39
  },
  E: {
    width: 1.05,
    depth: 0.92,
    height: 0.64,
    roofHeight: 0.35
  }
};

const HOUSE_TYPES: HouseType[] = [
  'GH',
  'CM',
  'C',
  'D',
  'D+',
  'E'
];


// ============================================================
// TIPE RUNTIME THREE.JS
// ============================================================

interface SceneRuntime {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera | THREE.OrthographicCamera;
  controls: OrbitControls;
  groups: Map<string, THREE.Group>;
  ground: THREE.Mesh;
  raycaster: THREE.Raycaster;
  pointer: THREE.Vector2;
  viewMode: '3d' | '2d';
  previewGroup: THREE.Group | null;
}

interface BuilderCameraSnapshot {
  viewMode: '3d' | '2d';
  position: [number, number, number];
  target: [number, number, number];
  zoom: number;
  orthoTop?: number;
}


// ============================================================
// LABEL JUMLAH PENGHUNI DI ATAS RUMAH (MODE VIEW)
// ============================================================

function createOccupancyBadge(activeResidents: number, capacity: number): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 144;

  const context = canvas.getContext('2d');
  if (!context) {
    return new THREE.Sprite(new THREE.SpriteMaterial({ color: 0x64748b }));
  }

  const overCapacity = capacity > 0 && activeResidents > capacity;
  const full = capacity > 0 && activeResidents >= capacity && !overCapacity;
  const partial = activeResidents > 0 && !full && !overCapacity;

  const fill = overCapacity
    ? '#fee2e2'
    : full
      ? '#dcfce7'
      : partial
        ? '#fef3c7'
        : '#e2e8f0';
  const stroke = overCapacity
    ? '#dc2626'
    : full
      ? '#059669'
      : partial
        ? '#d97706'
        : '#64748b';
  const foreground = overCapacity
    ? '#991b1b'
    : full
      ? '#065f46'
      : partial
        ? '#92400e'
        : '#334155';

  const radius = 34;
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.beginPath();
  context.moveTo(radius, 8);
  context.lineTo(canvas.width - radius, 8);
  context.quadraticCurveTo(canvas.width - 8, 8, canvas.width - 8, radius);
  context.lineTo(canvas.width - 8, canvas.height - radius);
  context.quadraticCurveTo(canvas.width - 8, canvas.height - 8, canvas.width - radius, canvas.height - 8);
  context.lineTo(radius, canvas.height - 8);
  context.quadraticCurveTo(8, canvas.height - 8, 8, canvas.height - radius);
  context.lineTo(8, radius);
  context.quadraticCurveTo(8, 8, radius, 8);
  context.closePath();
  context.fillStyle = fill;
  context.fill();
  context.lineWidth = 8;
  context.strokeStyle = stroke;
  context.stroke();

  context.fillStyle = foreground;
  context.font = 'bold 66px Arial, sans-serif';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(`${activeResidents}/${Math.max(0, capacity)}`, canvas.width / 2, canvas.height / 2 + 2);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;

  const material = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    toneMapped: false
  });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(1.38, 0.52, 1);
  sprite.renderOrder = 50;
  // Badge tidak boleh menghalangi raycast pemilihan rumah.
  sprite.raycast = () => undefined;
  return sprite;
}


// ============================================================
// SNAP POSISI GRID
// ============================================================

function snapCoordinate(value: number) {
  return Math.round(value * 2) / 2;
}


// ============================================================
// MEMBUAT MODEL OBJEK
// ============================================================

function createBlockGroup(
  block: MapBlockRecord,
  ghost = false
): THREE.Group {

  const group = new THREE.Group();

  group.position.set(
    block.pos_x,
    0,
    block.pos_z
  );

  group.rotation.y =
    (block.rotasi * Math.PI) / 180;

  group.userData.blockId = block.id;

  const standardMaterial = (
    color: number,
    roughness = 0.8
  ) => new THREE.MeshStandardMaterial({
    color,
    roughness
  });


  // ==========================================================
  // JALAN
  // ==========================================================

  if (block.jenis_objek === 'jalan') {

    const road = new THREE.Mesh(
      new THREE.BoxGeometry(2.2, 0.05, 1.25),
      standardMaterial(0x66717c, 0.95)
    );

    road.position.y = 0.025;

    group.add(road);

  }


  // ==========================================================
  // POHON
  // ==========================================================

  else if (block.jenis_objek === 'pohon') {

    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(
        0.08,
        0.11,
        0.55,
        7
      ),
      standardMaterial(0x79563e)
    );

    trunk.position.y = 0.28;

    const crown = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.42),
      standardMaterial(0x367b58, 0.9)
    );

    crown.position.y = 0.78;

    group.add(trunk, crown);

  }


  // ==========================================================
  // POS SATPAM
  // ==========================================================

  else if (block.jenis_objek === 'pos_satpam') {

    const body = new THREE.Mesh(
      new THREE.BoxGeometry(0.8, 0.65, 0.8),
      standardMaterial(0xe5b27a)
    );

    body.position.y = 0.34;

    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(0.72, 0.34, 4),
      standardMaterial(0x334155)
    );

    roof.position.y = 0.83;
    roof.rotation.y = Math.PI / 4;

    group.add(body, roof);

  }


  // ==========================================================
  // KANTOR DAN FASILITAS
  // ==========================================================

  else if (
    block.jenis_objek === 'kantor' ||
    block.jenis_objek === 'fasum'
  ) {

    const body = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 0.95, 1.2),
      standardMaterial(
        block.jenis_objek === 'kantor'
          ? 0x8ca6bd
          : 0xc7b78f
      )
    );

    body.position.y = 0.48;

    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(1.62, 0.15, 1.32),
      standardMaterial(0x344b5c)
    );

    roof.position.y = 1.0;

    group.add(body, roof);

  }


  // ==========================================================
  // RUMAH
  // ==========================================================

  else {

    const houseType: HouseType =
      block.tipe_rumah || 'E';

    const dimension = HOUSE_DIMENSIONS[houseType];

    const width = dimension.width;
    const depth = dimension.depth;
    const bodyHeight = dimension.height;
    const roofHeight = dimension.roofHeight;

    const body = new THREE.Mesh(
      new THREE.BoxGeometry(
        width,
        bodyHeight,
        depth
      ),
      new THREE.MeshStandardMaterial({
        color: 0xe6e3d7,
        roughness: 0.72
      })
    );

    body.position.y = bodyHeight / 2;

    // Warna atap mengikuti tipe rumah.
    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(
        Math.max(width, depth) * 0.78,
        roofHeight,
        4
      ),
      new THREE.MeshStandardMaterial({
        color: ROOF_COLORS[houseType],
        roughness: 0.8
      })
    );

    roof.position.y =
      bodyHeight + roofHeight / 2 - 0.04;

    roof.rotation.y = Math.PI / 4;


    // Pintu
    const door = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.42, 0.035),
      standardMaterial(0x76523e)
    );

    door.position.set(
      0,
      0.22,
      depth / 2 + 0.02
    );


    // Jendela
    const windowMaterial = new THREE.MeshStandardMaterial({
      color: 0x83b6bd,
      roughness: 0.35,
      metalness: 0.1
    });

    const win1 = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.23, 0.035),
      windowMaterial
    );

    win1.position.set(
      -width * 0.28,
      bodyHeight * 0.62,
      depth / 2 + 0.02
    );

    const win2 = win1.clone();

    win2.position.x = width * 0.28;

    group.add(
      body,
      roof,
      door,
      win1,
      win2
    );

  }


  // ==========================================================
  // MATERIAL DAN SHADOW
  // ==========================================================

  group.traverse((object) => {

    const mesh = object as THREE.Mesh;

    if (!mesh.isMesh) return;

    object.userData.blockId = block.id;

    mesh.castShadow = true;
    mesh.receiveShadow = true;

    if (ghost) {

      const materials = Array.isArray(mesh.material)
        ? mesh.material
        : [mesh.material];

      materials.forEach((material) => {

        material.transparent = true;
        material.opacity = 0.35;
        material.depthWrite = false;
        material.needsUpdate = true;

      });

    }

  });

  if (ghost) {
    group.renderOrder = 10;
    group.userData.isPreview = true;
  }

  return group;
}


// ============================================================
// KOMPONEN UTAMA
// ============================================================

export const BuilderMapPage: React.FC = () => {

  const {
    db,
    showTrial,
    queueUpsert,
    queueDelete
  } = useData();

  const {
    canEdit,
    canAccessWilayah,
    user
  } = useAuth();

  const canEditBuilder =
    canEdit && user?.role !== 'HROPS';


  // ==========================================================
  // STATE
  // ==========================================================

  const [wilayah, setWilayah] = useState('');

  const [viewMode, setViewMode] =
    useState<'3d' | '2d'>('3d');

  const [editMode, setEditMode] = useState(false);

  const [moveMode, setMoveMode] = useState(false);

  const [selected, setSelected] =
    useState<MapBlockRecord | null>(null);

  // Objek yang sedang berada dalam mode preview.
  const [placementBlock, setPlacementBlock] =
    useState<MapBlockRecord | null>(null);

  // Riwayat tindakan layout untuk Undo.
  const [undoStack, setUndoStack] = useState<
    Array<{
      label: string;
      snapshot: MapBlockRecord[];
    }>
  >([]);

  const [webglError, setWebglError] = useState(false);
  const [isMapFullscreen, setIsMapFullscreen] = useState(false);


  // ==========================================================
  // REF THREE.JS
  // ==========================================================

  const mountRef =
    useRef<HTMLDivElement | null>(null);

  const builderFullscreenRef =
    useRef<HTMLDivElement | null>(null);

  const runtimeRef =
    useRef<SceneRuntime | null>(null);

  // Menjaga sudut kamera, target, dan zoom saat scene dirender ulang
  // setelah objek dipindahkan atau data Builder berubah.
  const cameraSnapshotRef = useRef<BuilderCameraSnapshot | null>(null);

  const dragRef = useRef<{
    id: string;
    pointerId: number;
    moved: boolean;
  } | null>(null);

  const pointerStartRef = useRef<{
    x: number;
    y: number;
    blockId: string | null;
  } | null>(null);

  const selectedRef =
    useRef<MapBlockRecord | null>(selected);

  const editModeRef = useRef(editMode);

  const moveModeRef = useRef(moveMode);

  const placementRef =
    useRef<MapBlockRecord | null>(placementBlock);

  selectedRef.current = selected;
  editModeRef.current = editMode;
  moveModeRef.current = moveMode;
  placementRef.current = placementBlock;

  // ==========================================================
// FULL SCREEN BUILDER
// ==========================================================

const toggleBuilderFullscreen = async () => {
  const element = builderFullscreenRef.current;

  if (!element) return;

  try {
    if (document.fullscreenElement === element) {
      await document.exitFullscreen();
    } else if (!document.fullscreenElement) {
      await element.requestFullscreen();
    } else {
      await document.exitFullscreen();
      await element.requestFullscreen();
    }
  } catch (error) {
    console.error('Fullscreen error:', error);
    window.alert(
      'Mode Full Screen tidak dapat diaktifkan pada browser ini.'
    );
  }
};


// Deteksi saat pengguna keluar dari Full Screen,
// termasuk menggunakan tombol Escape.
useEffect(() => {
  const handleFullscreenChange = () => {
    setIsMapFullscreen(
      document.fullscreenElement === builderFullscreenRef.current
    );
  };

  document.addEventListener(
    'fullscreenchange',
    handleFullscreenChange
  );

  return () => {
    document.removeEventListener(
      'fullscreenchange',
      handleFullscreenChange
    );
  };
}, []);


  // ==========================================================
  // MASTER WILAYAH
  // ==========================================================

  const accessibleWilayah = useMemo(
    () =>
      db.wilayah
        .filter(
          (w) =>
            w.status_aktif === 'Aktif' &&
            canAccessWilayah(w.kode_wilayah)
        )
        .sort((a, b) =>
          a.kode_wilayah.localeCompare(
            b.kode_wilayah,
            undefined,
            { numeric: true }
          )
        ),
    [
      db.wilayah,
      canAccessWilayah
    ]
  );


  useEffect(() => {

    if (
      !wilayah &&
      accessibleWilayah.length
    ) {

      setWilayah(
        accessibleWilayah[0].kode_wilayah
      );

    }

    else if (
      wilayah &&
      !accessibleWilayah.some(
        (w) => w.kode_wilayah === wilayah
      )
    ) {

      setWilayah(
        accessibleWilayah[0]?.kode_wilayah || ''
      );

    }

  }, [
    accessibleWilayah,
    wilayah
  ]);


  // Bersihkan riwayat jika berpindah wilayah.
  // Mencegah Undo wilayah sebelumnya diterapkan ke wilayah lain.
  useEffect(() => {
    setUndoStack([]);
  }, [wilayah]);


  // ==========================================================
  // DATA BUILDER
  // ==========================================================

  const blocks = useMemo(
    () =>
      db.mapBlocks.filter(
        (b) =>
          b.kode_wilayah === wilayah &&
          (showTrial || !b.is_trial)
      ),
    [
      db.mapBlocks,
      wilayah,
      showTrial
    ]
  );


  // ==========================================================
  // SIMPAN RIWAYAT LAYOUT SEBELUM PERUBAHAN
  // Maksimal 30 tindakan terakhir.
  // ==========================================================

  const pushUndo = useCallback((label: string) => {

    setUndoStack((prev) => [
      ...prev.slice(-29),
      {
        label,
        snapshot: blocks.map((block) => ({ ...block }))
      }
    ]);

  }, [blocks]);


  // ==========================================================
  // UNDO TINDAKAN TERAKHIR
  // ==========================================================

  const undoLastAction = useCallback(() => {

    const last = undoStack[undoStack.length - 1];

    if (!last) return;

    const currentMap = new Map<string, MapBlockRecord>();
    const targetMap = new Map<string, MapBlockRecord>();

    blocks.forEach((block) => {
      currentMap.set(block.id, block);
    });

    last.snapshot.forEach((block) => {
      targetMap.set(block.id, block);
    });


    // Hapus objek yang tidak ada pada snapshot sebelumnya.
    blocks.forEach((current) => {

      if (!targetMap.has(current.id)) {

        queueDelete(
          'mapBlocks',
          current.id,
          `Undo ${current.label}`,
          'Mengembalikan layout sebelumnya',
          current.kode_wilayah
        );

      }

    });


    // Pulihkan objek yang terhapus atau berubah.
    last.snapshot.forEach((previous) => {

      const current = currentMap.get(previous.id);

      if (
        !current ||
        JSON.stringify(current) !== JSON.stringify(previous)
      ) {

        queueUpsert(
          'mapBlocks',
          previous,
          `Undo ${previous.label}`,
          'Memulihkan posisi dan konfigurasi layout sebelumnya'
        );

      }

    });


    setUndoStack((prev) => prev.slice(0, -1));

    setSelected(null);
    setPlacementBlock(null);
    setMoveMode(false);

  }, [
    undoStack,
    blocks,
    queueDelete,
    queueUpsert
  ]);


  // ==========================================================
  // DATA UNIT RUMAH
  // ==========================================================

  const realUnits = useMemo(
    () =>
      db.units.filter(
        (u) =>
          u.kode_wilayah === wilayah &&
          (showTrial || !u.is_trial)
      ),
    [
      db.units,
      wilayah,
      showTrial
    ]
  );


  // ==========================================================
  // UNIT TERHUBUNG
  // ==========================================================

  const linkedUnitIds = useMemo(
    () =>
      new Set(
        blocks
          .map((b) => b.unit_id || b.objek_id)
          .filter(Boolean)
      ),
    [blocks]
  );


  const unplacedUnitsByType = useMemo(() => {

    const result = {} as Record<HouseType, UnitRecord[]>;

    HOUSE_TYPES.forEach((houseType) => {

      result[houseType] = realUnits.filter(
        (unit) =>
          unit.tipe_rumah === houseType &&
          !linkedUnitIds.has(unit.id)
      );

    });

    return result;

  }, [
    realUnits,
    linkedUnitIds
  ]);


  // ==========================================================
  // DETAIL RUMAH TERPILIH
  // Data penghuni dan inventaris hanya tampil pada mode View.
  // ==========================================================

  const selectedUnit = useMemo(() => {

    const linkedUnitId = selected?.unit_id || selected?.objek_id;
    if (!linkedUnitId) return null;

    return db.units.find(
      (u) => u.id === linkedUnitId
    ) || null;

  }, [
    selected,
    db.units
  ]);


  const selectedResidents = useMemo(
    () =>
      selectedUnit
        ? db.penghuni.filter(
            (p) =>
              p.unit_id === selectedUnit.id &&
              p.status_huni === 'Aktif' &&
              (showTrial || !p.is_trial)
          )
        : [],
    [
      selectedUnit,
      db.penghuni,
      showTrial
    ]
  );


  const selectedInventory = useMemo(
    () =>
      selectedUnit
        ? db.inventoryItems
            .filter(
              (item) =>
                item.unit_id === selectedUnit.id &&
                (showTrial || !item.is_trial)
            )
            .sort((a, b) =>
              a.nama_barang.localeCompare(b.nama_barang)
            )
        : [],
    [
      selectedUnit,
      db.inventoryItems,
      showTrial
    ]
  );

  const activeResidentsByUnit = useMemo(() => {
    const counts = new Map<string, number>();
    db.penghuni.forEach((resident) => {
      if (resident.status_huni !== 'Aktif' || (!showTrial && resident.is_trial)) return;
      counts.set(resident.unit_id, (counts.get(resident.unit_id) || 0) + 1);
    });
    return counts;
  }, [db.penghuni, showTrial]);


  // ==========================================================
  // FIT ALL CAMERA
  // ==========================================================

  const fitAll = useCallback(() => {

    const runtime = runtimeRef.current;

    if (!runtime) return;

    if (!blocks.length) {

      runtime.controls.target.set(0, 0, 0);

      runtime.camera.position.set(12, 12, 12);

      runtime.controls.update();

      return;
    }

    const xs = blocks.map((b) => b.pos_x);
    const zs = blocks.map((b) => b.pos_z);

    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);

    const minZ = Math.min(...zs);
    const maxZ = Math.max(...zs);

    const cx = (minX + maxX) / 2;
    const cz = (minZ + maxZ) / 2;

    const span =
      Math.max(maxX - minX, maxZ - minZ, 8) + 6;

    runtime.controls.target.set(cx, 0, cz);

    if (
      runtime.camera instanceof THREE.OrthographicCamera
    ) {

      const aspect = mountRef.current
        ? mountRef.current.clientWidth /
          Math.max(1, mountRef.current.clientHeight)
        : 1.5;

      const size = span / 2;

      runtime.camera.left = -size * aspect;
      runtime.camera.right = size * aspect;
      runtime.camera.top = size;
      runtime.camera.bottom = -size;
      runtime.camera.zoom = 1;

      runtime.camera.updateProjectionMatrix();

      runtime.camera.position.set(cx, 38, cz);

    } else {

      runtime.camera.position.set(
        cx + span * 0.75,
        span * 0.85,
        cz + span * 0.9
      );

    }

    runtime.controls.update();

  }, [blocks]);


  // ==========================================================
  // THREE.JS SCENE
  // ==========================================================

  useEffect(() => {

    if (!mountRef.current) return;

    const container = mountRef.current;

    setWebglError(false);

    let renderer: THREE.WebGLRenderer;

    try {

      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true
      });

    } catch {

      setWebglError(true);

      return;

    }

    renderer.setPixelRatio(
      Math.min(window.devicePixelRatio || 1, 2)
    );

    renderer.setSize(
      container.clientWidth || 320,
      container.clientHeight || 420
    );

    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    container.replaceChildren(renderer.domElement);


    // ========================================================
    // SCENE
    // ========================================================

    const scene = new THREE.Scene();

    scene.background = new THREE.Color(
      viewMode === '3d'
        ? 0xe8efed
        : 0xf0f3ef
    );

    const ambient = new THREE.HemisphereLight(
      0xffffff,
      0x82958b,
      1.55
    );

    scene.add(ambient);

    const sun = new THREE.DirectionalLight(
      0xfff5e5,
      2.0
    );

    sun.position.set(12, 20, 10);
    sun.castShadow = true;

    scene.add(sun);


    // ========================================================
    // GROUND
    // ========================================================

    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(120, 120),
      new THREE.MeshStandardMaterial({
        color: 0xdfe8dc,
        roughness: 1
      })
    );

    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    ground.name = 'GROUND_PLANE';

    scene.add(ground);

    const grid = new THREE.GridHelper(
      80,
      80,
      0x99aaa0,
      0xc6d1cb
    );

    grid.position.y = 0.012;

    scene.add(grid);


    // ========================================================
    // CAMERA
    // ========================================================

    const width = container.clientWidth || 320;
    const height = container.clientHeight || 420;

    let camera:
      | THREE.PerspectiveCamera
      | THREE.OrthographicCamera;

    if (viewMode === '2d') {

      const frustum = 15;

      camera = new THREE.OrthographicCamera(
        -frustum * (width / height),
        frustum * (width / height),
        frustum,
        -frustum,
        0.1,
        250
      );

      camera.up.set(0, 0, -1);
      camera.position.set(0, 40, 0);
      camera.lookAt(0, 0, 0);

    } else {

      camera = new THREE.PerspectiveCamera(
        42,
        width / height,
        0.1,
        350
      );

      camera.position.set(13, 12, 15);
      camera.lookAt(0, 0, 0);

    }


    // ========================================================
    // ORBIT CONTROLS
    // ========================================================

    const controls = new OrbitControls(
      camera,
      renderer.domElement
    );

    controls.enableDamping = true;
    controls.dampingFactor = 0.075;
    controls.enablePan = true;
    controls.screenSpacePanning = true;

    controls.minDistance = 4;
    controls.maxDistance = 100;

    controls.minZoom = 0.35;
    controls.maxZoom = 5;

    controls.target.set(0, 0, 0);

    if (viewMode === '2d') {

      controls.enableRotate = false;

      controls.mouseButtons.LEFT = THREE.MOUSE.PAN;
      controls.mouseButtons.MIDDLE = THREE.MOUSE.DOLLY;
      controls.mouseButtons.RIGHT = THREE.MOUSE.PAN;

      controls.touches.ONE = THREE.TOUCH.PAN;
      controls.touches.TWO = THREE.TOUCH.DOLLY_PAN;

    } else {

      controls.enableRotate = true;
      controls.rotateSpeed = 0.75;
      controls.panSpeed = 0.8;
      controls.zoomSpeed = 0.9;

      controls.mouseButtons.LEFT = THREE.MOUSE.PAN;
      controls.mouseButtons.MIDDLE = THREE.MOUSE.DOLLY;
      controls.mouseButtons.RIGHT = THREE.MOUSE.ROTATE;

      controls.touches.ONE = THREE.TOUCH.ROTATE;
      controls.touches.TWO = THREE.TOUCH.DOLLY_PAN;

    }

    // Jika scene dibuat ulang karena data layout berubah, pulihkan persis
    // posisi kamera, titik fokus, dan zoom sebelumnya selama mode sama.
    const savedCamera = cameraSnapshotRef.current;
    if (savedCamera && savedCamera.viewMode === viewMode) {
      camera.position.fromArray(savedCamera.position);
      controls.target.fromArray(savedCamera.target);
      if (camera instanceof THREE.OrthographicCamera) {
        const verticalFrustum = savedCamera.orthoTop ?? camera.top;
        camera.top = verticalFrustum;
        camera.bottom = -verticalFrustum;
        camera.left = -verticalFrustum * (width / height);
        camera.right = verticalFrustum * (width / height);
        camera.zoom = savedCamera.zoom;
      }
      camera.lookAt(controls.target);
      camera.updateProjectionMatrix();
      controls.update();
    }


    // ========================================================
    // BUAT OBJEK PERMANEN
    // ========================================================

    const groupMap = new Map<string, THREE.Group>();

    blocks.forEach((block) => {

      const group = createBlockGroup(block);

      // Badge penghuni hanya muncul pada mode View, tidak pada Edit/Build.
      if (!editMode && block.jenis_objek === 'rumah' && (block.unit_id || block.objek_id)) {
        const linkedUnitId = block.unit_id || block.objek_id;
        const unit = realUnits.find((item) => item.id === linkedUnitId);
        if (unit) {
          const dimension = HOUSE_DIMENSIONS[unit.tipe_rumah || block.tipe_rumah || 'E'];
          const activeCount = activeResidentsByUnit.get(unit.id) || 0;
          const badge = createOccupancyBadge(activeCount, Number(unit.kapasitas || 0));
          badge.position.set(0, dimension.height + dimension.roofHeight + 0.36, 0);
          group.add(badge);
        }
      }

      scene.add(group);

      groupMap.set(block.id, group);

    });


    // ========================================================
    // PREVIEW OBJEK TRANSPARAN
    // ========================================================

    let previewGroup: THREE.Group | null = null;

    if (placementBlock) {

      previewGroup = createBlockGroup(
        placementBlock,
        true
      );

      scene.add(previewGroup);

    }


    const runtime: SceneRuntime = {
      renderer,
      scene,
      camera,
      controls,
      groups: groupMap,
      ground,
      raycaster: new THREE.Raycaster(),
      pointer: new THREE.Vector2(),
      viewMode,
      previewGroup
    };

    runtimeRef.current = runtime;


    // ========================================================
    // ANIMATION
    // ========================================================

    let animation = 0;

    const animate = () => {

      animation = requestAnimationFrame(animate);

      controls.update();

      renderer.render(scene, camera);

    };

    animate();


    // ========================================================
    // RESIZE
    // ========================================================

    const resizeObserver = new ResizeObserver(() => {

      const w = container.clientWidth;
      const h = container.clientHeight;

      if (!w || !h) return;

      renderer.setSize(w, h);

      if (camera instanceof THREE.PerspectiveCamera) {

        camera.aspect = w / h;

      } else {

        // Pertahankan ukuran tampilan/zoom yang sedang dipakai.
        // Hanya sesuaikan lebar berdasarkan rasio layar baru.
        const verticalFrustum = Math.max(0.01, camera.top);
        camera.left = -verticalFrustum * (w / h);
        camera.right = verticalFrustum * (w / h);
        camera.top = verticalFrustum;
        camera.bottom = -verticalFrustum;

      }

      camera.updateProjectionMatrix();

    });

    resizeObserver.observe(container);


    // ========================================================
    // RAYCAST PICK OBJECT
    // ========================================================

    const pickBlockId = (event: PointerEvent) => {

      const rect =
        renderer.domElement.getBoundingClientRect();

      runtime.pointer.set(
        ((event.clientX - rect.left) / rect.width) * 2 - 1,
        -((event.clientY - rect.top) / rect.height) * 2 + 1
      );

      runtime.raycaster.setFromCamera(
        runtime.pointer,
        camera
      );

      const intersects =
        runtime.raycaster.intersectObjects(
          Array.from(groupMap.values()).flatMap(
            (g) => g.children
          ),
          true
        );

      for (const hit of intersects) {

        let node: THREE.Object3D | null = hit.object;

        while (
          node &&
          !node.userData.blockId
        ) {
          node = node.parent;
        }

        if (node?.userData.blockId) {
          return String(node.userData.blockId);
        }

      }

      return null;

    };


    // ========================================================
    // GROUND COORDINATE
    // ========================================================

    const groundPoint = (event: PointerEvent) => {

      const rect =
        renderer.domElement.getBoundingClientRect();

      runtime.pointer.set(
        ((event.clientX - rect.left) / rect.width) * 2 - 1,
        -((event.clientY - rect.top) / rect.height) * 2 + 1
      );

      runtime.raycaster.setFromCamera(
        runtime.pointer,
        camera
      );

      const hit = runtime.raycaster.intersectObject(
        ground,
        false
      )[0];

      return hit?.point || null;

    };


    // ========================================================
    // KEYBOARD SHORTCUT
    // ========================================================

    const onKeyDown = (event: KeyboardEvent) => {

      const target = event.target as HTMLElement | null;

      if (
        target &&
        ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)
      ) {
        return;
      }

      if (event.key === 'Escape') {

        if (editModeRef.current) {

          setPlacementBlock(null);
          dragRef.current = null;
          controls.enabled = true;

        }

        return;

      }

      const key = event.key.toLowerCase();

      if (
        key === 'r' &&
        editModeRef.current
      ) {

        if (placementRef.current) {

          setPlacementBlock((current) =>
            current
              ? {
                  ...current,
                  rotasi: (current.rotasi + 90) % 360
                }
              : null
          );

        } else if (selectedRef.current) {

          const current = blocks.find(
            (b) => b.id === selectedRef.current?.id
          );

          if (current) {

            const updated = {
              ...current,
              rotasi: (current.rotasi + 90) % 360
            };

            pushUndo(`Rotasi ${current.label}`);

            queueUpsert(
              'mapBlocks',
              updated,
              `Rotasi ${updated.label}`,
              `Sudut ${updated.rotasi}°`
            );

            setSelected(updated);

          }

        }

        return;

      }


      // WASD CAMERA MOVEMENT
      if (!['w', 'a', 's', 'd'].includes(key)) {
        return;
      }

      const speed = event.shiftKey ? 1.2 : 0.45;

      const forward = new THREE.Vector3();

      if (camera instanceof THREE.OrthographicCamera) {

        forward.set(0, 0, -1);

      } else {

        camera.getWorldDirection(forward);
        forward.y = 0;
        forward.normalize();

      }

      const right =
        new THREE.Vector3(1, 0, 0);

      if (camera instanceof THREE.PerspectiveCamera) {

        right.crossVectors(
          forward,
          camera.up
        ).normalize();

      }

      if (key === 'w') {
        camera.position.addScaledVector(forward, speed);
        controls.target.addScaledVector(forward, speed);
      }

      if (key === 's') {
        camera.position.addScaledVector(forward, -speed);
        controls.target.addScaledVector(forward, -speed);
      }

      if (key === 'a') {
        camera.position.addScaledVector(right, -speed);
        controls.target.addScaledVector(right, -speed);
      }

      if (key === 'd') {
        camera.position.addScaledVector(right, speed);
        controls.target.addScaledVector(right, speed);
      }

    };

    container.addEventListener('keydown', onKeyDown);


    // ========================================================
    // POINTER DOWN
    // ========================================================

    const onPointerDown = (event: PointerEvent) => {

      const activePlacement = placementRef.current;


      // ------------------------------------------------------
      // MODE PENEMPATAN OBJEK
      // Klik canvas untuk meletakkan objek preview.
      // ------------------------------------------------------

      if (
        editModeRef.current &&
        activePlacement
      ) {

        const point = groundPoint(event);

        if (!point) return;

        event.preventDefault();
        event.stopImmediatePropagation();

        const updated: MapBlockRecord = {
          ...activePlacement,
          pos_x: snapCoordinate(point.x),
          pos_z: snapCoordinate(point.z)
        };

        pushUndo(`Tempatkan ${updated.label}`);

        queueUpsert(
          'mapBlocks',
          updated,
          `Tempatkan ${updated.label}`,
          `Koordinat ${updated.pos_x}, ${updated.pos_z}`
        );

        setSelected(updated);
        setPlacementBlock(null);

        pointerStartRef.current = null;

        return;

      }


      // ------------------------------------------------------
      // PILIH OBJEK
      // ------------------------------------------------------

      const blockId = pickBlockId(event);

      pointerStartRef.current = {
        x: event.clientX,
        y: event.clientY,
        blockId
      };


      // ------------------------------------------------------
      // MOVE OBJECT
      // ------------------------------------------------------

      if (
        editModeRef.current &&
        moveModeRef.current &&
        blockId
      ) {

        event.preventDefault();
        event.stopImmediatePropagation();

        const group = groupMap.get(blockId);

        if (group) {

          dragRef.current = {
            id: blockId,
            pointerId: event.pointerId,
            moved: false
          };

          controls.enabled = false;

          renderer.domElement.setPointerCapture(
            event.pointerId
          );

        }

      }

    };


    // ========================================================
    // POINTER MOVE
    // ========================================================

    const onPointerMove = (event: PointerEvent) => {

      // Preview mengikuti posisi kursor.
      if (
        editModeRef.current &&
        placementRef.current &&
        !dragRef.current
      ) {

        const point = groundPoint(event);

        if (point && runtime.previewGroup) {

          runtime.previewGroup.position.set(
            snapCoordinate(point.x),
            0,
            snapCoordinate(point.z)
          );

        }

      }


      // Move Object.
      if (
        !dragRef.current ||
        dragRef.current.pointerId !== event.pointerId
      ) {
        return;
      }

      const point = groundPoint(event);

      if (!point) return;

      const group = groupMap.get(
        dragRef.current.id
      );

      if (!group) return;

      group.position.set(
        snapCoordinate(point.x),
        group.position.y,
        snapCoordinate(point.z)
      );

      dragRef.current.moved = true;

    };


    // ========================================================
    // POINTER UP
    // ========================================================

    const onPointerUp = (event: PointerEvent) => {

      const drag = dragRef.current;


      // Simpan hasil perpindahan objek.
      if (
        drag &&
        drag.pointerId === event.pointerId
      ) {

        const group = groupMap.get(drag.id);

        const block = blocks.find(
          (b) => b.id === drag.id
        );

        if (
          group &&
          block &&
          drag.moved
        ) {

          const updated: MapBlockRecord = {
            ...block,
            pos_x: group.position.x,
            pos_z: group.position.z
          };

          pushUndo(`Pindah ${updated.label}`);

          queueUpsert(
            'mapBlocks',
            updated,
            `Pindah ${updated.label}`,
            `Koordinat ${updated.pos_x}, ${updated.pos_z}`
          );

          setSelected(updated);

        }

        dragRef.current = null;
        controls.enabled = true;

      }


      // Pemilihan objek tanpa drag.
      const start = pointerStartRef.current;

      if (start && !drag?.moved) {

        const moved = Math.hypot(
          event.clientX - start.x,
          event.clientY - start.y
        );

        if (moved < 5) {

          if (start.blockId) {

            const record = blocks.find(
              (b) => b.id === start.blockId
            );

            if (record) {
              setSelected(record);
            }

          } else if (editModeRef.current && !placementRef.current) {

            setSelected(null);

          }

        }

      }

      pointerStartRef.current = null;

    };


    // ========================================================
    // EVENT LISTENERS
    // ========================================================

    renderer.domElement.addEventListener(
      'pointerdown',
      onPointerDown,
      true
    );

    renderer.domElement.addEventListener(
      'pointermove',
      onPointerMove
    );

    renderer.domElement.addEventListener(
      'pointerup',
      onPointerUp
    );

    renderer.domElement.addEventListener(
      'pointercancel',
      onPointerUp
    );


    // ========================================================
    // CLEANUP
    // ========================================================

    return () => {

      cancelAnimationFrame(animation);

      resizeObserver.disconnect();

      container.removeEventListener(
        'keydown',
        onKeyDown
      );

      renderer.domElement.removeEventListener(
        'pointerdown',
        onPointerDown,
        true
      );

      renderer.domElement.removeEventListener(
        'pointermove',
        onPointerMove
      );

      renderer.domElement.removeEventListener(
        'pointerup',
        onPointerUp
      );

      renderer.domElement.removeEventListener(
        'pointercancel',
        onPointerUp
      );

      // Simpan sudut/target/zoom sebelum scene lama dibongkar.
      cameraSnapshotRef.current = {
        viewMode,
        position: camera.position.toArray() as [number, number, number],
        target: controls.target.toArray() as [number, number, number],
        zoom: camera.zoom,
        orthoTop: camera instanceof THREE.OrthographicCamera ? camera.top : undefined
      };

      controls.dispose();

      scene.traverse((object) => {

        const mesh = object as THREE.Mesh;

        if (mesh.geometry) {
          mesh.geometry.dispose();
        }

        if (Array.isArray(mesh.material)) {

          mesh.material.forEach((material) => {
            const materialWithMap = material as THREE.Material & { map?: THREE.Texture | null };
            materialWithMap.map?.dispose();
            material.dispose();
          });

        } else if (mesh.material) {

          const materialWithMap = mesh.material as THREE.Material & { map?: THREE.Texture | null };
          materialWithMap.map?.dispose();
          mesh.material.dispose();

        }

      });

      renderer.dispose();

      runtimeRef.current = null;

      container.replaceChildren();

    };

  }, [
    wilayah,
    viewMode,
    blocks,
    placementBlock,
    pushUndo,
    queueUpsert,
    editMode,
    realUnits,
    activeResidentsByUnit
  ]);


  // ============================================================
  // PUTAR OBJEK TERPILIH
  // ============================================================

  const rotateSelected = () => {

    // Jika sedang preview, rotasi hanya mengubah preview.
    if (placementBlock) {

      setPlacementBlock({
        ...placementBlock,
        rotasi: (placementBlock.rotasi + 90) % 360
      });

      return;

    }

    if (!selected) return;

    const updated = {
      ...selected,
      rotasi: (selected.rotasi + 90) % 360
    };

    pushUndo(`Rotasi ${selected.label}`);

    queueUpsert(
      'mapBlocks',
      updated,
      `Rotasi ${updated.label}`,
      `Sudut ${updated.rotasi}°`
    );

    setSelected(updated);

  };


  // ============================================================
  // MEMULAI PREVIEW OBJEK NON-RUMAH
  // Belum disimpan sebelum diklik di canvas.
  // ============================================================

  const startPlacement = (
    kind: MapBlockRecord['jenis_objek']
  ) => {

    if (!wilayah) return;

    const index = blocks.length;

    const label =
      kind === 'pohon'
        ? `Pohon ${index + 1}`
        : kind === 'jalan'
          ? `Jalan ${index + 1}`
          : kind === 'pos_satpam'
            ? 'Pos Satpam'
            : kind === 'kantor'
              ? 'Kantor'
              : 'Fasilitas';

    const rec: MapBlockRecord = {
      id: buildUid(`MAP-${wilayah}`),
      kode_wilayah: wilayah,
      objek_id: buildUid('OBJ'),
      label,
      jenis_objek: kind,
      tipe_rumah: undefined,
      pos_x: 0,
      pos_z: 0,
      rotasi: 0,
      status_warna: 'netral',
      is_trial: false,
      trial_batch_id: ''
    };

    setSelected(null);
    setMoveMode(false);
    setPlacementBlock(rec);

  };


  // ============================================================
  // MEMULAI PREVIEW RUMAH BERDASARKAN TIPE
  // Menggunakan unit yang belum ditempatkan.
  // ============================================================

  const startHousePlacement = (
    houseType: HouseType
  ) => {

    if (!wilayah) return;

    const available = unplacedUnitsByType[houseType];

    if (!available.length) {

      window.alert(
        `Tidak ada unit tipe ${houseType} yang belum ditempatkan. Tambahkan unit terlebih dahulu di Data Perumahan atau periksa Builder.`
      );

      return;

    }

    const unit = available[0];

    const rec: MapBlockRecord = {
      id: buildUid(`MAP-${wilayah}`),
      kode_wilayah: wilayah,
      unit_id: unit.id,
      objek_id: unit.id,
      label: unit.nomor_rumah,
      jenis_objek: 'rumah',
      tipe_rumah: unit.tipe_rumah,
      pos_x: 0,
      pos_z: 0,
      rotasi: 0,
      status_warna: 'baik',
      is_trial: unit.is_trial,
      trial_batch_id: unit.trial_batch_id
    };

    setSelected(null);
    setMoveMode(false);
    setPlacementBlock(rec);

  };


  // ============================================================
  // BATAL PREVIEW
  // ============================================================

  const cancelPlacement = () => {
    setPlacementBlock(null);
  };


  // ============================================================
  // SINKRONKAN UNIT RUMAH
  // ============================================================

  const syncUnitsToBuilder = () => {

    if (!wilayah) return;

    const linked = new Set(
      blocks.map((b) => b.unit_id || b.objek_id)
    );

    const missing: UnitRecord[] =
      realUnits.filter(
        (unit) => !linked.has(unit.id)
      );


    if (missing.length > 0) {

      pushUndo(`Sinkronkan ${missing.length} Unit Rumah`);

    }


    missing.forEach((unit, index) => {

      const count = blocks.length + index;

      const rec: MapBlockRecord = {
        id: buildUid(`MAP-${wilayah}`),
        kode_wilayah: wilayah,
        unit_id: unit.id,
        objek_id: unit.id,
        label: unit.nomor_rumah,
        jenis_objek: 'rumah',
        tipe_rumah: unit.tipe_rumah,
        pos_x: snapCoordinate(
          (count % 6 - 2.5) * 2.4
        ),
        pos_z: snapCoordinate(
          Math.floor(count / 6) * 2.3 - 2
        ),
        rotasi: 0,
        status_warna: 'baik',
        is_trial: unit.is_trial,
        trial_batch_id: unit.trial_batch_id
      };

      queueUpsert(
        'mapBlocks',
        rec,
        `Sinkron Unit ${unit.nomor_rumah}`,
        `Terhubung ke unit ${unit.id}`
      );

    });


    if (!missing.length) {

      window.alert(
        'Semua unit rumah di wilayah ini sudah terhubung ke Builder.'
      );

    } else {

      window.alert(
        `${missing.length} unit rumah masuk ke Draf Builder.`
      );

    }

  };


  // ============================================================
  // FOCUS SELECTED
  // ============================================================

  const focusSelected = () => {

    const runtime = runtimeRef.current;

    if (!runtime || !selected) return;

    runtime.controls.target.set(
      selected.pos_x,
      0,
      selected.pos_z
    );

    if (
      runtime.camera instanceof THREE.PerspectiveCamera
    ) {

      runtime.camera.position.set(
        selected.pos_x + 7,
        7,
        selected.pos_z + 8
      );

    } else {

      runtime.camera.position.set(
        selected.pos_x,
        38,
        selected.pos_z
      );

    }

    runtime.controls.update();

  };


  // ============================================================
  // ZOOM
  // ============================================================

  const zoom = (
    direction: 'in' | 'out'
  ) => {

    const runtime = runtimeRef.current;

    if (!runtime) return;

    if (
      runtime.camera instanceof THREE.OrthographicCamera
    ) {

      runtime.camera.zoom = THREE.MathUtils.clamp(
        runtime.camera.zoom *
          (direction === 'in' ? 1.2 : 0.83),
        0.35,
        5
      );

    } else {

      const camera = runtime.controls.object;
      const target = runtime.controls.target;

      const offset = camera.position.clone().sub(target);

      const currentDistance = offset.length();

      const nextDistance =
        direction === 'in'
          ? Math.max(
              runtime.controls.minDistance,
              currentDistance / 1.2
            )
          : Math.min(
              runtime.controls.maxDistance,
              currentDistance * 1.2
            );

      if (currentDistance > 0) {

        offset.setLength(nextDistance);

        camera.position.copy(target).add(offset);

      }

    }

    runtime.camera.updateProjectionMatrix();

    runtime.controls.update();

  };


  // ============================================================
  // HAPUS OBJEK TERPILIH
  // ============================================================

  const deleteSelected = () => {

    if (!selected || !canEditBuilder) return;

    const confirmation = window.confirm(
      `Hapus objek ${selected.label} dari Builder? Data unit rumah di Data Perumahan tidak ikut dihapus.`
    );

    if (!confirmation) return;

    // Simpan kondisi sebelum objek dihapus.
    pushUndo(`Hapus ${selected.label}`);

    queueDelete(
      'mapBlocks',
      selected.id,
      `Objek ${selected.label}`,
      'Hapus dari Builder',
      selected.kode_wilayah
    );

    setSelected(null);

  };


  // ============================================================
  // RESET SELURUH LAYOUT WILAYAH
  // Hanya menghapus objek Builder, bukan Master Unit.
  // ============================================================

  const resetLayout = () => {

    if (!canEditBuilder || !editMode || !wilayah) return;

    if (blocks.length === 0) {

      window.alert(
        `Layout wilayah ${wilayah} sudah kosong.`
      );

      return;

    }

    const confirmed = window.confirm(
      `RESET LAYOUT WILAYAH ${wilayah}?\n\n` +
      `Sebanyak ${blocks.length} objek akan dihapus dari Builder, ` +
      `termasuk seluruh rumah, jalan, pohon, pos satpam, dan kantor.\n\n` +
      `Data unit rumah pada menu Data Perumahan TIDAK akan dihapus.\n\n` +
      `Tindakan ini dapat dibatalkan menggunakan Undo.`
    );

    if (!confirmed) return;


    // Simpan seluruh kondisi peta sebelum dihapus.
    pushUndo(`Reset Layout ${wilayah}`);


    // Masukkan semua objek wilayah ini ke antrean penghapusan.
    blocks.forEach((block) => {

      queueDelete(
        'mapBlocks',
        block.id,
        `Reset ${block.label}`,
        `Menghapus layout wilayah ${wilayah}`,
        block.kode_wilayah
      );

    });


    setSelected(null);
    setPlacementBlock(null);
    setMoveMode(false);

  };


  // ============================================================
  // HELPER TAMPILAN STATUS INVENTARIS
  // ============================================================

  const getInventoryStatus = (
    item: (typeof selectedInventory)[number]
  ) => {

    const actual =
      (Number(item.qty_baik) || 0) +
      (Number(item.qty_service) || 0) +
      (Number(item.qty_rusak) || 0) +
      (Number(item.qty_hilang) || 0);

    if (actual === 0) return 'Belum Diisi';

    if (actual < item.qty_standar) return 'Kurang';

    if (actual > item.qty_standar) return 'Melebihi Standar';

    return 'Sesuai Standar';

  };


  // ============================================================
  // MODAL DETAIL RUMAH VIEW MODE
  // ============================================================

  const showHouseDetail =
    Boolean(
      selected &&
      selected.jenis_objek === 'rumah' &&
      (selected.unit_id || selected.objek_id) &&
      !editMode
    );


  // ============================================================
  // RENDER
  // ============================================================

  return (

  <div
    ref={builderFullscreenRef}
    className={
      isMapFullscreen
        ? 'fixed inset-0 z-[9999] flex flex-col gap-4 overflow-y-auto bg-slate-100 p-3 dark:bg-slate-950 sm:p-4'
        : 'flex flex-col gap-4'
    }
  >


      {/* ====================================================== */}
      {/* HEADER VIEW CONTROL */}
      {/* ====================================================== */}

      <GlassCard className="!p-3.5 sm:!p-4">

        <div className="flex flex-wrap items-center justify-between gap-3">

          <div className="flex flex-wrap items-center gap-2">

            <select
              className="input-glass !w-auto !py-2 text-xs font-bold"
              value={wilayah}
              onChange={(e) => {
                setWilayah(e.target.value);
                setSelected(null);
                setPlacementBlock(null);
                setMoveMode(false);
                setUndoStack([]);
              }}
            >

              {accessibleWilayah.map((w) => (
                <option
                  key={w.id}
                  value={w.kode_wilayah}
                >
                  Wilayah {w.kode_wilayah}
                </option>
              ))}

            </select>


            <div className="inline-flex gap-1 rounded-xl bg-slate-200/70 p-1 dark:bg-slate-800/70">

              <button
                type="button"
                onClick={() => {
                  setViewMode('3d');
                  setSelected(null);
                  setPlacementBlock(null);
                }}
                className={`flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-bold ${
                  viewMode === '3d'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <Box className="h-3.5 w-3.5" />
                3D Free View
              </button>


              <button
                type="button"
                onClick={() => {
                  setViewMode('2d');
                  setSelected(null);
                  setPlacementBlock(null);
                }}
                className={`flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-bold ${
                  viewMode === '2d'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <Grid3X3 className="h-3.5 w-3.5" />
                Denah 2D
              </button>

            </div>

          </div>


          <div className="flex flex-wrap items-center gap-1.5">

                        {/* FIT ALL */}
            <button
              type="button"
              onClick={fitAll}
              className="btn-ghost !px-2.5 !py-2 text-xs"
              title="Fit all"
            >
              <Maximize2 className="h-3.5 w-3.5" />
              Fit All
            </button>

            {/* FULL SCREEN */}
            <button
              type="button"
              onClick={() => {
                void toggleBuilderFullscreen();
              }}
              className={
                isMapFullscreen
                  ? 'btn-orange !px-2.5 !py-2 text-xs'
                  : 'btn-ghost !px-2.5 !py-2 text-xs'
              }
              title={
                isMapFullscreen
                  ? 'Keluar dari Full Screen'
                  : 'Tampilkan Builder dalam Full Screen'
              }
            >
              {isMapFullscreen ? (
                <Minimize2 className="h-3.5 w-3.5" />
              ) : (
                <Maximize2 className="h-3.5 w-3.5" />
              )}
              {isMapFullscreen
                ? 'Keluar Full Screen'
                : 'Full Screen'}
            </button>

            {/* RESET VIEW */}
            <button
              type="button"
              onClick={() => {
                const runtime = runtimeRef.current;
                runtime?.controls.reset();
              }}
              className="btn-ghost !px-2.5 !py-2 text-xs"
              title="Reset View"
            >
              <Home className="h-3.5 w-3.5" />
              Reset View
            </button>


            <button
              type="button"
              onClick={() => zoom('out')}
              className="btn-ghost !p-2"
              title="Zoom Out"
            >
              <ZoomOut className="h-4 w-4" />
            </button>


            <button
              type="button"
              onClick={() => zoom('in')}
              className="btn-ghost !p-2"
              title="Zoom In"
            >
              <ZoomIn className="h-4 w-4" />
            </button>


            {canEditBuilder && (
              <button
                type="button"
                onClick={() => {

                  if (editMode) {

                    setEditMode(false);
                    setMoveMode(false);
                    setPlacementBlock(null);
                    setSelected(null);

                  } else {

                    setEditMode(true);
                    setMoveMode(false);
                    setSelected(null);

                  }

                }}
                className={
                  editMode
                    ? 'btn-orange text-xs'
                    : 'btn-primary text-xs'
                }
              >
                {editMode
                  ? 'Selesai Edit'
                  : 'Mode Edit'}
              </button>
            )}

          </div>

        </div>

      </GlassCard>


      {/* ====================================================== */}
      {/* TOOLBAR EDIT / BUILD */}
      {/* ====================================================== */}

      {editMode && (

        <GlassCard className="!p-3">

          <div className="flex flex-wrap items-center justify-between gap-3">


            {/* KIRI: TOOLS */}
            <div className="flex flex-wrap items-center gap-2">

              <button
                type="button"
                onClick={() => {
                  setMoveMode((v) => !v);
                  setPlacementBlock(null);
                }}
                className={
                  moveMode
                    ? 'btn-orange text-xs'
                    : 'btn-ghost text-xs'
                }
              >
                <Move3D className="h-3.5 w-3.5" />
                {moveMode
                  ? 'Move Aktif'
                  : 'Move Object'}
              </button>


              <button
                type="button"
                onClick={syncUnitsToBuilder}
                className="btn-primary text-xs"
              >
                <Building2 className="h-3.5 w-3.5" />
                Sinkronkan Unit Rumah ({realUnits.length})
              </button>


              <button
                type="button"
                onClick={() => {
                  setMoveMode(false);
                  startPlacement('jalan');
                }}
                className="btn-ghost text-xs"
              >
                <Plus className="h-3.5 w-3.5" />
                Jalan
              </button>


              <button
                type="button"
                onClick={() => {
                  setMoveMode(false);
                  startPlacement('pohon');
                }}
                className="btn-ghost text-xs"
              >
                <Plus className="h-3.5 w-3.5" />
                Pohon
              </button>


              <button
                type="button"
                onClick={() => {
                  setMoveMode(false);
                  startPlacement('pos_satpam');
                }}
                className="btn-ghost text-xs"
              >
                <Plus className="h-3.5 w-3.5" />
                Pos Satpam
              </button>


              <button
                type="button"
                onClick={() => {
                  setMoveMode(false);
                  startPlacement('kantor');
                }}
                className="btn-ghost text-xs"
              >
                <Plus className="h-3.5 w-3.5" />
                Kantor
              </button>

            </div>


            {/* KANAN: KONTROL OBJEK TERPILIH */}
            <div className="flex flex-wrap items-center gap-2">

              {selected && (
                <span className="max-w-[150px] truncate text-[10px] font-bold text-emerald-600">
                  Terpilih: {selected.label}
                </span>
              )}

              {placementBlock && (
                <span className="text-[10px] font-bold text-emerald-600">
                  Preview: {placementBlock.label}
                </span>
              )}


              <button
                type="button"
                onClick={rotateSelected}
                disabled={!selected && !placementBlock}
                className="btn-ghost text-xs disabled:opacity-40"
                title="Putar objek 90 derajat"
              >
                <RotateCw className="h-3.5 w-3.5" />
                Putar 90°
              </button>


              {selected && (
                <>
                  <button
                    type="button"
                    onClick={focusSelected}
                    className="btn-ghost text-xs"
                  >
                    <MapPin className="h-3.5 w-3.5" />
                    Fokus
                  </button>


                  <button
                    type="button"
                    onClick={deleteSelected}
                    className="btn-danger text-xs"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Hapus
                  </button>
                </>
              )}


              {placementBlock && (
                <button
                  type="button"
                  onClick={cancelPlacement}
                  className="btn-danger text-xs"
                >
                  <X className="h-3.5 w-3.5" />
                  Batal
                </button>
              )}

            </div>

          </div>


          {/* ================================================== */}
          {/* TOMBOL RESET LAYOUT DAN UNDO */}
          {/* ================================================== */}

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3 dark:border-slate-800">

            <div className="flex flex-wrap items-center gap-2">

              <button
                type="button"
                onClick={resetLayout}
                disabled={blocks.length === 0}
                className="btn-danger text-xs disabled:cursor-not-allowed disabled:opacity-40"
                title="Hapus seluruh objek pada layout wilayah ini"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Reset Layout
              </button>


              <button
                type="button"
                onClick={undoLastAction}
                disabled={undoStack.length === 0}
                className="btn-ghost text-xs disabled:cursor-not-allowed disabled:opacity-40"
                title={
                  undoStack.length > 0
                    ? `Batalkan: ${undoStack[undoStack.length - 1].label}`
                    : 'Belum ada tindakan yang dapat dibatalkan'
                }
              >
                <Undo2 className="h-3.5 w-3.5" />
                Undo
                {undoStack.length > 0 && (
                  <span className="ml-1 rounded-md bg-slate-200 px-1.5 py-0.5 text-[9px] dark:bg-slate-700">
                    {undoStack.length}
                  </span>
                )}
              </button>

            </div>


            <span className="text-[10px] text-slate-500">
              {blocks.length} objek pada layout wilayah {wilayah || '-'}
            </span>

          </div>


          {/* ================================================== */}
          {/* PILIH TIPE RUMAH */}
          {/* ================================================== */}

          <div className="mt-3 border-t border-slate-200 pt-3 dark:border-slate-800">

            <div className="mb-2 flex items-center justify-between gap-2">

              <div>

                <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
                  Tempatkan Rumah Berdasarkan Tipe
                </div>

                <div className="mt-1 text-[10px] text-slate-500">
                  Memilih tipe akan menampilkan preview rumah yang belum ditempatkan.
                </div>

              </div>

            </div>


            <div className="flex flex-wrap gap-2">

              {HOUSE_TYPES.map((houseType) => {

                const available =
                  unplacedUnitsByType[houseType].length;

                return (

                  <button
                    key={houseType}
                    type="button"
                    disabled={available === 0}
                    onClick={() => {
                      setMoveMode(false);
                      startHousePlacement(houseType);
                    }}
                    className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-35 ${
                      placementBlock?.tipe_rumah === houseType
                        ? 'border-emerald-500 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                        : 'border-slate-200 bg-white/70 text-slate-700 hover:border-emerald-400 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-200'
                    }`}
                  >

                    <span
                      className="h-3 w-3 rounded-sm"
                      style={{
                        backgroundColor: ROOF_COLOR_HEX[houseType]
                      }}
                    />

                    Rumah {houseType}

                    <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[9px] dark:bg-slate-800">
                      {available}
                    </span>

                  </button>

                );

              })}

            </div>

          </div>


          {/* PETUNJUK BUILD */}
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[10px] text-slate-500">

            <span>
              Klik objek untuk memilih; popup detail hanya muncul pada mode View.
            </span>

            <span>
              Pilih objek lalu klik canvas untuk menempatkan.
            </span>

            <span>
              R untuk rotasi 90°.
            </span>

            <span>
              Escape untuk batal.
            </span>

          </div>

        </GlassCard>

      )}


      {/* ====================================================== */}
      {/* STATUS PREVIEW */}
      {/* ====================================================== */}

      {editMode && placementBlock && (

        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-700 dark:text-emerald-300">

          <CheckCircle2 className="h-4 w-4 shrink-0" />

          <span>
            Mode penempatan aktif: <b>{placementBlock.label}</b>.
            Gerakkan pointer di atas denah untuk melihat preview,
            lalu klik lokasi yang diinginkan.
          </span>

        </div>

      )}


      {/* ====================================================== */}
      {/* WEBGL ERROR */}
      {/* ====================================================== */}

      {webglError && (

        <div className="flex items-center gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 text-xs">

          <ShieldAlert className="h-4 w-4 text-amber-600" />

          WebGL tidak tersedia pada perangkat ini.
          Coba browser modern atau perangkat lain.

        </div>

      )}


      {/* ====================================================== */}
      {/* CANVAS */}
      {/* ====================================================== */}

      <GlassCard className="!p-2 overflow-hidden">

        <div
          ref={mountRef}
          tabIndex={0}
          className={`w-full touch-none rounded-xl bg-[#e8efed] outline-none focus:ring-2 focus:ring-emerald-500/40 ${
            isMapFullscreen
              ? 'h-[calc(100dvh-430px)] min-h-[300px]'
              : 'h-[min(58dvh,460px)] min-h-[300px] sm:h-[560px]'
          }`}
        />

        {!editMode && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-2 pt-2 text-[10px] text-slate-500">
            <span className="font-bold text-slate-600 dark:text-slate-300">Indikator penghuni:</span>
            <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-slate-500" /> Kosong</span>
            <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-amber-500" /> Belum penuh</span>
            <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-emerald-600" /> Penuh</span>
            <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-red-600" /> Melebihi kapasitas</span>
          </div>
        )}

        <div className="flex flex-col gap-2 px-2 pb-2 pt-3 text-[10px] text-slate-500 sm:flex-row sm:items-center sm:justify-between">

          {viewMode === '3d' ? (

            <span>
              3D: klik kanan-drag rotasi · klik kiri-drag pan · scroll zoom · fokuskan canvas lalu WASD, Shift untuk cepat.
            </span>

          ) : (

            <span>
              2D: klik kiri-drag untuk geser denah · scroll zoom · kamera orthographic dari atas.
            </span>

          )}


          {editMode && (
            <span className="font-semibold text-emerald-600">
              Build: klik rumah untuk memilih · Move Object untuk memindahkan · R untuk rotasi.
            </span>
          )}


          <div className="flex flex-wrap gap-1.5">

            {HOUSE_TYPES.map((houseType) => (

              <span
                key={houseType}
                className="flex items-center gap-1 rounded-full bg-slate-100 px-2 py-1 dark:bg-slate-800"
              >

                <span
                  className="h-2 w-2 rounded-full"
                  style={{
                    backgroundColor: ROOF_COLOR_HEX[houseType]
                  }}
                />

                {houseType}

              </span>

            ))}

          </div>

        </div>

      </GlassCard>


      {/* ====================================================== */}
      {/* DAFTAR OBJEK */}
      {/* ====================================================== */}

      <div className="flex flex-wrap gap-2">

        {blocks.map((block) => (

          <button
            key={block.id}
            type="button"
            onClick={() => {

              setSelected(block);

              const runtime = runtimeRef.current;

              if (runtime) {

                runtime.controls.target.set(
                  block.pos_x,
                  0,
                  block.pos_z
                );

                runtime.controls.update();

              }

            }}
            className={`rounded-full border px-3 py-1.5 text-xs font-bold transition ${
              selected?.id === block.id
                ? 'border-emerald-500 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                : 'border-slate-200 bg-white/60 dark:border-slate-800 dark:bg-slate-900/60'
            }`}
          >
            {block.label}
          </button>

        ))}

      </div>


      {/* ====================================================== */}
      {/* POPUP DETAIL RUMAH - VIEW MODE SAJA */}
      {/* ====================================================== */}

      <Modal
        open={showHouseDetail}
        onClose={() => setSelected(null)}
        title={
          selected
            ? `Rumah ${selected.label}`
            : ''
        }
        subtitle={
          selected && selectedUnit
            ? `${selected.kode_wilayah} · Tipe ${selected.tipe_rumah} · ${selectedUnit.kategori_mess}`
            : ''
        }
        maxWidthClass="max-w-2xl"
        portalTarget={isMapFullscreen ? builderFullscreenRef.current : undefined}
      >

        {selected && selectedUnit && (

          <div className="flex max-h-[70vh] flex-col gap-4 overflow-y-auto pr-1">


            {/* ================================================= */}
            {/* INFORMASI UNIT */}
            {/* ================================================= */}

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">

              <div className="rounded-xl bg-slate-100 p-3 dark:bg-slate-800">

                <div className="text-[10px] text-slate-500">
                  Wilayah
                </div>

                <div className="mt-1 text-sm font-bold">
                  {selectedUnit.kode_wilayah}
                </div>

              </div>


              <div className="rounded-xl bg-slate-100 p-3 dark:bg-slate-800">

                <div className="text-[10px] text-slate-500">
                  Tipe Rumah
                </div>

                <div className="mt-1 text-sm font-bold">
                  {selectedUnit.tipe_rumah}
                </div>

              </div>


              <div className="rounded-xl bg-slate-100 p-3 dark:bg-slate-800">

                <div className="text-[10px] text-slate-500">
                  Kapasitas
                </div>

                <div className="mt-1 text-sm font-bold">
                  {selectedUnit.kapasitas} orang
                </div>

              </div>


              <div className="rounded-xl bg-slate-100 p-3 dark:bg-slate-800">

                <div className="text-[10px] text-slate-500">
                  Status Unit
                </div>

                <div className="mt-1 text-sm font-bold">
                  {selectedUnit.status_unit}
                </div>

              </div>

            </div>


            {/* ================================================= */}
            {/* PENGHUNI */}
            {/* ================================================= */}

            <section>

              <div className="mb-3 flex items-center justify-between gap-2">

                <div>

                  <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                    <Users className="h-4 w-4 text-emerald-600" />
                    Penghuni Rumah
                  </h3>

                  <p className="mt-1 text-[10px] text-slate-500">
                    Daftar penghuni aktif yang terhubung dengan rumah ini.
                  </p>

                </div>


                <StatusBadge variant="emerald">
                  {selectedResidents.length} Orang
                </StatusBadge>

              </div>


              {selectedResidents.length > 0 ? (

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">

                  {selectedResidents.map((resident) => (

                    <div
                      key={resident.id}
                      className="rounded-xl border border-slate-200 p-3 dark:border-slate-800"
                    >

                      <div className="text-sm font-bold text-slate-900 dark:text-white">
                        {resident.nama}
                      </div>

                      <div className="mt-1 text-xs text-slate-500">
                        {resident.jabatan} · {resident.golongan}
                      </div>

                      <div className="mt-2 grid grid-cols-2 gap-2 text-[10px] text-slate-500">

                        <div>
                          NIK: {resident.nik || '-'}
                        </div>

                        <div>
                          {resident.status_nikah}
                        </div>

                        <div>
                          {resident.jenis_karyawan}
                        </div>

                        <div>
                          {resident.status_huni}
                        </div>

                      </div>

                    </div>

                  ))}

                </div>

              ) : (

                <div className="rounded-xl border border-dashed border-slate-300 p-5 text-center dark:border-slate-700">

                  <Users className="mx-auto h-7 w-7 text-slate-400" />

                  <div className="mt-2 text-xs font-semibold">
                    Belum ada penghuni aktif
                  </div>

                  <p className="mt-1 text-[10px] text-slate-500">
                    Rumah ini belum memiliki penghuni yang tercatat.
                  </p>

                </div>

              )}

            </section>


            {/* ================================================= */}
            {/* INVENTARIS */}
            {/* ================================================= */}

            <section>

              <div className="mb-3 flex items-center justify-between gap-2">

                <div>

                  <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                    <PackageCheck className="h-4 w-4 text-emerald-600" />
                    Inventaris Rumah
                  </h3>

                  <p className="mt-1 text-[10px] text-slate-500">
                    Barang yang tercatat pada checklist rumah ini.
                  </p>

                </div>


                <StatusBadge variant="sky">
                  {selectedInventory.length} Barang
                </StatusBadge>

              </div>


              {selectedInventory.length > 0 ? (

                <div className="flex flex-col gap-2">

                  {selectedInventory.map((item) => {

                    const totalActual =
                      Number(item.qty_baik || 0) +
                      Number(item.qty_service || 0) +
                      Number(item.qty_rusak || 0) +
                      Number(item.qty_hilang || 0);

                    const status =
                      getInventoryStatus(item);

                    return (

                      <div
                        key={item.id}
                        className="rounded-xl border border-slate-200 p-3 dark:border-slate-800"
                      >

                        <div className="flex flex-wrap items-start justify-between gap-2">

                          <div className="min-w-0">

                            <div className="text-xs font-bold text-slate-900 dark:text-white">
                              {item.nama_barang}
                            </div>

                            <div className="mt-1 text-[10px] text-slate-500">
                              {item.spesifikasi || 'Tidak ada spesifikasi'}
                            </div>

                          </div>


                          <StatusBadge
                            variant={
                              totalActual >= item.qty_standar
                                ? 'emerald'
                                : 'amber'
                            }
                          >
                            {totalActual}/{item.qty_standar}
                          </StatusBadge>

                        </div>


                        <div className="mt-3 grid grid-cols-4 gap-1 text-center text-[10px]">

                          <div className="rounded-lg bg-emerald-500/10 p-2">

                            <b className="text-emerald-600">
                              {item.qty_baik}
                            </b>

                            <div>Baik</div>

                          </div>


                          <div className="rounded-lg bg-amber-500/10 p-2">

                            <b className="text-amber-600">
                              {item.qty_service}
                            </b>

                            <div>Service</div>

                          </div>


                          <div className="rounded-lg bg-rose-500/10 p-2">

                            <b className="text-rose-600">
                              {item.qty_rusak}
                            </b>

                            <div>Rusak</div>

                          </div>


                          <div className="rounded-lg bg-slate-500/10 p-2">

                            <b>
                              {item.qty_hilang}
                            </b>

                            <div>Hilang</div>

                          </div>

                        </div>


                        <div className="mt-2 flex flex-wrap justify-between gap-2 text-[10px] text-slate-500">

                          <span>
                            Bobot: {item.bobot}%
                          </span>

                          <span>
                            {status}
                          </span>

                        </div>

                      </div>

                    );

                  })}

                </div>

              ) : (

                <div className="rounded-xl border border-dashed border-slate-300 p-5 text-center dark:border-slate-700">

                  <PackageCheck className="mx-auto h-7 w-7 text-slate-400" />

                  <div className="mt-2 text-xs font-semibold">
                    Checklist inventaris belum tersedia
                  </div>

                  <p className="mt-1 text-[10px] text-slate-500">
                    Belum ada barang inventaris yang dicatat untuk rumah ini.
                  </p>

                </div>

              )}

            </section>

          </div>

        )}

      </Modal>

    </div>

  );

};