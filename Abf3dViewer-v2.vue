<template>
  <div class="abf-wrapper">
    <!-- Canvas 3D Three.js -->
    <div ref="canvasContainer" class="canvas-container"></div>

    <!-- STEP 1: Menu Pemilihan Ruangan (ABF 1 & ABF 3 Aktif) -->
    <div v-if="step === 'SELECT_ROOM'" class="overlay-center">
      <div class="card">
        <h2>Pilih Ruangan Cold Storage (ABF)</h2>
        <p class="subtitle">Pilih unit Air Blast Freezer untuk memulai simulasi penyimpanan keranjang.</p>
        
        <div class="room-buttons">
          <button class="btn-room active" @click="selectRoom('ABF1')">
            <strong>ABF 1</strong>
            <span>3.0m × 3.7m × 2.4m</span>
          </button>

          <button class="btn-room active" @click="selectRoom('ABF3')">
            <strong>ABF 3</strong>
            <span>3.7m × 2.75m × 2.24m</span>
          </button>
        </div>
      </div>
    </div>

    <!-- STEP 2: Tampak Luar (Rotate Horizontal + Tombol Masuk) -->
    <div v-if="step === 'EXTERIOR'" class="hud-container">
      <div class="hud-top">
        <button class="btn-secondary" @click="resetToMenu">← Ganti Ruangan</button>
        <div class="badge">
          Tampak Luar: <strong>{{ currentRoomConfig.name }}</strong> 
          ({{ currentRoomConfig.p }}m × {{ currentRoomConfig.l }}m × {{ currentRoomConfig.t }}m)
        </div>
      </div>

      <div class="hud-bottom">
        <p class="hint">Geser layar ke kiri/kanan untuk memutar ruangan secara horizontal</p>
        <button class="btn-primary" @click="enterRoom">Masuk ke Dalam Ruangan →</button>
      </div>
    </div>

    <!-- STEP 3: Tampak Dalam (Klik Bebas di Lantai/Atas Keranjang + Tumpuk Vertikal ke Atas) -->
    <div v-if="step === 'INTERIOR'" class="hud-container">
      <div class="hud-top">
        <button class="btn-secondary" @click="exitToExterior">← Keluar (Tampak Luar)</button>
        <div class="badge">
          {{ currentRoomConfig.name }} • Total: <strong>{{ crates.length }} unit</strong>
          <span v-if="modelsLoaded" class="status-ok"> (GLB Aktif)</span>
        </div>
      </div>

      <div class="hud-bottom">
        <p class="hint">
          Arahkan kursor ke lantai atau atas keranjang lalu <strong>Klik</strong> untuk menaruh / menumpuk lurus ke atas
        </p>

        <div class="controls-panel">
          <!-- Pilihan Tipe Keranjang -->
          <div class="type-selector">
            <button 
              :class="['btn-type', { active: selectedCrateType === 'RABBIT_2003' }]"
              @click="changeCrateType('RABBIT_2003')"
            >
              Rabbit 2003 (T: 20cm)
            </button>
            <button 
              :class="['btn-type', { active: selectedCrateType === 'RABBIT_2001' }]"
              @click="changeCrateType('RABBIT_2001')"
            >
              Rabbit 2001 (T: 9.5cm)
            </button>
          </div>

          <!-- Pilihan Warna -->
          <div class="color-picker">
            <span>Warna:</span>
            <button 
              v-for="c in crateColors" 
              :key="c.name"
              :style="{ backgroundColor: c.hex }"
              :class="['color-dot', { selected: selectedColor === c.hex }]"
              @click="changeColor(c.hex)"
              :title="c.name"
            ></button>
          </div>

          <button class="btn-primary" @click="stackOnLastSlot" :disabled="crates.length === 0">
            + Tumpuk ke Atas
          </button>
          <button class="btn-danger" @click="removeLastCrate" :disabled="crates.length === 0">
            Hapus Terakhir
          </button>
          <button class="btn-secondary" @click="clearAllCrates" :disabled="crates.length === 0">
            Reset Isi
          </button>
          <button class="btn-secondary" @click="exportLayoutJson" :disabled="crates.length === 0">
            Export JSON
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted, onBeforeUnmount } from 'vue';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

// --- KONFIGURASI DIMENSI RUANGAN (Meter) ---
const ROOM_SPECS = {
  ABF1: { name: 'ABF 1', p: 3.0, l: 3.7, t: 2.4 },
  ABF3: { name: 'ABF 3', p: 3.7, l: 2.75, t: 2.24 }
};

// --- KONFIGURASI DIMENSI KERANJANG (Meter) ---
const CRATE_SPECS = {
  RABBIT_2003: { label: 'Rabbit 2003', p: 0.62, l: 0.43, t: 0.200, overlap: 0.015, glbPath: '/models/rabbit_2003.glb' },
  RABBIT_2001: { label: 'Rabbit 2001', p: 0.62, l: 0.43, t: 0.095, overlap: 0.010, glbPath: '/models/rabbit_2001.glb' }
};

const canvasContainer = ref(null);
const step = ref('SELECT_ROOM'); // 'SELECT_ROOM' | 'EXTERIOR' | 'INTERIOR'
const currentRoomKey = ref('ABF1');
const currentRoomConfig = ref(ROOM_SPECS.ABF1);
const selectedCrateType = ref('RABBIT_2003');
const selectedColor = ref('#eab308');
const crates = ref([]);
const modelsLoaded = ref(false);

const crateColors = [
  { name: 'Kuning', hex: '#eab308' },
  { name: 'Biru', hex: '#2563eb' },
  { name: 'Merah', hex: '#dc2626' },
  { name: 'Hijau', hex: '#16a34a' }
];

// --- THREE.JS OBJECTS ---
let scene, camera, renderer, controls, animationFrameId;
let roomGroup = new THREE.Group();
let cratesGroup = new THREE.Group();
let floorMesh = null;
let ghostMesh = null;
let wallMeshes = [];
const glbTemplates = {};

// Raycasting & Drag detection
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let pointerDownPos = { x: 0, y: 0 };
let currentHoverPlacement = null; // { x, y, z, topY, valid }

const preloadCrateModels = () => {
  const loader = new GLTFLoader();
  Object.entries(CRATE_SPECS).forEach(([key, spec]) => {
    loader.load(
      spec.glbPath,
      (gltf) => {
        glbTemplates[key] = gltf.scene;
        modelsLoaded.value = Object.keys(glbTemplates).length > 0;
        updateGhostMesh();
      },
      undefined,
      () => {
        console.warn(`File ${spec.glbPath} tidak ditemukan di public/models/, memakai geometri fallback.`);
      }
    );
  });
};

const initThree = () => {
  const width = canvasContainer.value.clientWidth;
  const height = canvasContainer.value.clientHeight;

  scene = new THREE.Scene();
  scene.background = new THREE.Color('#0f172a');

  camera = new THREE.PerspectiveCamera(72, width / height, 0.1, 100);
  camera.position.set(5, 3, 5);

  renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setSize(width, height);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  canvasContainer.value.appendChild(renderer.domElement);

  scene.add(new THREE.AmbientLight(0xffffff, 0.65));
  const dirLight = new THREE.DirectionalLight(0xffffff, 0.9);
  dirLight.position.set(6, 10, 6);
  dirLight.castShadow = true;
  scene.add(dirLight);

  scene.add(new THREE.GridHelper(12, 12, 0x334155, 0x1e293b));
  scene.add(roomGroup);
  scene.add(cratesGroup);

  controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.05;

  const dom = renderer.domElement;
  dom.addEventListener('pointermove', onPointerMove);
  dom.addEventListener('pointerdown', onPointerDown);
  dom.addEventListener('pointerup', onPointerUp);
  window.addEventListener('resize', onWindowResize);

  preloadCrateModels();
  updateGhostMesh();
  animate();
};

const buildRoom = (spec) => {
  roomGroup.clear();
  cratesGroup.clear();
  crates.value = [];
  wallMeshes = [];

  const { p: width, l: depth, t: height } = spec;
  const wallThick = 0.12;

  const panelMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.4,
    metalness: 0.1,
    side: THREE.DoubleSide
  });

  // Lantai ruangan (target raycast utama untuk penempatan awal)
  floorMesh = new THREE.Mesh(
    new THREE.BoxGeometry(width, wallThick, depth),
    new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.7 })
  );
  floorMesh.position.y = -wallThick / 2;
  floorMesh.receiveShadow = true;
  floorMesh.name = 'ABF_FLOOR';
  roomGroup.add(floorMesh);

  // Grid tipis di dalam lantai ruangan agar user mudah melihat skala penempatan
  const innerGrid = new THREE.GridHelper(Math.max(width, depth), 10, 0x94a3b8, 0x475569);
  innerGrid.position.y = 0.002;
  innerGrid.scale.set(width / Math.max(width, depth), 1, depth / Math.max(width, depth));
  roomGroup.add(innerGrid);

  // Plafon
  const ceiling = new THREE.Mesh(
    new THREE.BoxGeometry(width + wallThick * 2, wallThick, depth + wallThick * 2),
    panelMat
  );
  ceiling.position.y = height + wallThick / 2;
  roomGroup.add(ceiling);

  // 4 Dinding Bervolume
  const createWall = (w, h, d, x, y, z, normalDir) => {
    const mat = panelMat.clone();
    mat.transparent = true;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y, z);
    mesh.userData.normal = normalDir;
    roomGroup.add(mesh);
    wallMeshes.push(mesh);
  };

  createWall(width + wallThick * 2, height, wallThick, 0, height / 2, -depth / 2 - wallThick / 2, new THREE.Vector3(0, 0, -1));
  createWall(width + wallThick * 2, height, wallThick, 0, height / 2, depth / 2 + wallThick / 2, new THREE.Vector3(0, 0, 1));
  createWall(wallThick, height, depth, -width / 2 - wallThick / 2, height / 2, 0, new THREE.Vector3(-1, 0, 0));
  createWall(wallThick, height, depth, width / 2 + wallThick / 2, height / 2, 0, new THREE.Vector3(1, 0, 0));

  // Pintu Cold Storage (+Z)
  const doorFrame = new THREE.Mesh(
    new THREE.BoxGeometry(1.1, 2.0, 0.16),
    new THREE.MeshStandardMaterial({ color: 0x3b82f6, metalness: 0.3, roughness: 0.4 })
  );
  doorFrame.position.set(0, 1.0, depth / 2 + wallThick / 2 + 0.01);
  roomGroup.add(doorFrame);

  // Unit Evaporator (-Z)
  const evap = new THREE.Mesh(
    new THREE.BoxGeometry(1.4, 0.45, 0.4),
    new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.5 })
  );
  evap.position.set(0, height - 0.35, -depth / 2 + 0.22);
  roomGroup.add(evap);

  const innerLight = new THREE.PointLight(0xffffff, 1.2, 8);
  innerLight.position.set(0, height - 0.15, 0);
  roomGroup.add(innerLight);
};

const createCrateMesh = (typeKey, colorHex, isGhost = false) => {
  const spec = CRATE_SPECS[typeKey];

  if (glbTemplates[typeKey]) {
    const clone = glbTemplates[typeKey].clone(true);
    clone.traverse((child) => {
      if (child.isMesh) {
        child.material = child.material.clone();
        child.material.color.set(colorHex);
        if (isGhost) {
          child.material.transparent = true;
          child.material.opacity = 0.45;
          child.material.depthWrite = false;
        }
      }
    });
    return clone;
  }

  // Fallback geometri berongga jika file .glb belum dimuat
  const group = new THREE.Group();
  const { p, l, t } = spec;
  const wallT = 0.02;
  const mat = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: 0.45,
    transparent: isGhost,
    opacity: isGhost ? 0.45 : 1.0,
    depthWrite: !isGhost
  });

  const base = new THREE.Mesh(new THREE.BoxGeometry(p, wallT, l), mat);
  base.position.y = wallT / 2;
  const fWall = new THREE.Mesh(new THREE.BoxGeometry(p, t, wallT), mat);
  fWall.position.set(0, t / 2, l / 2 - wallT / 2);
  const bWall = new THREE.Mesh(new THREE.BoxGeometry(p, t, wallT), mat);
  bWall.position.set(0, t / 2, -l / 2 + wallT / 2);
  const lWall = new THREE.Mesh(new THREE.BoxGeometry(wallT, t, l - wallT * 2), mat);
  lWall.position.set(-p / 2 + wallT / 2, t / 2, 0);
  const rWall = new THREE.Mesh(new THREE.BoxGeometry(wallT, t, l - wallT * 2), mat);
  rWall.position.set(p / 2 - wallT / 2, t / 2, 0);

  group.add(base, fWall, bWall, lWall, rWall);
  return group;
};

const updateGhostMesh = () => {
  if (ghostMesh) {
    scene.remove(ghostMesh);
  }
  ghostMesh = createCrateMesh(selectedCrateType.value, selectedColor.value, true);
  ghostMesh.visible = false;
  scene.add(ghostMesh);
};

const changeCrateType = (type) => {
  selectedCrateType.value = type;
  updateGhostMesh();
};

const changeColor = (hex) => {
  selectedColor.value = hex;
  updateGhostMesh();
};

// --- NAVIGASI ALUR ---
const selectRoom = (key) => {
  currentRoomKey.value = key;
  currentRoomConfig.value = ROOM_SPECS[key];
  buildRoom(currentRoomConfig.value);
  setExteriorMode();
};

const setExteriorMode = () => {
  step.value = 'EXTERIOR';
  if (ghostMesh) ghostMesh.visible = false;

  const h = currentRoomConfig.value.t;
  controls.target.set(0, h / 2, 0);
  camera.position.set(0, h * 0.85, 6.2);

  // Kunci rotasi horizontal saja
  const fixedPolarAngle = Math.PI / 2.35;
  controls.minPolarAngle = fixedPolarAngle;
  controls.maxPolarAngle = fixedPolarAngle;
  controls.enablePan = false;
  controls.minDistance = 4.2;
  controls.maxDistance = 9.0;
  controls.update();
};

const enterRoom = () => {
  step.value = 'INTERIOR';
  const h = currentRoomConfig.value.t;

  wallMeshes.forEach((wall) => {
    wall.material.opacity = 1;
    wall.visible = true;
  });

  // Posisi kamera tepat di tengah ruangan
  const eyeHeight = Math.min(1.55, h * 0.65);
  camera.position.set(0, eyeHeight, 0.05);
  controls.target.set(0, eyeHeight - 0.15, -1.0);

  controls.minPolarAngle = 0.2;
  controls.maxPolarAngle = Math.PI - 0.2;
  controls.minDistance = 0.05;
  controls.maxDistance = 1.2;
  controls.update();
};

const exitToExterior = () => setExteriorMode();
const resetToMenu = () => {
  if (ghostMesh) ghostMesh.visible = false;
  step.value = 'SELECT_ROOM';
};

// --- RAYCASTING: HOVER PREVIEW & KLIK PENEMPATAN / TUMPUK VERTIKAL KE ATAS ---
const updatePointerCoords = (event) => {
  const rect = renderer.domElement.getBoundingClientRect();
  pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
};

const findCrateRoot = (obj) => {
  let curr = obj;
  while (curr && curr.parent !== cratesGroup) {
    curr = curr.parent;
  }
  return curr;
};

const onPointerMove = (event) => {
  if (step.value !== 'INTERIOR' || !floorMesh || !ghostMesh) return;

  updatePointerCoords(event);
  raycaster.setFromCamera(pointer, camera);

  // Cek interseksi dengan keranjang yang sudah ada dulu, lalu lantai
  const crateIntersects = raycaster.intersectObjects(cratesGroup.children, true);
  const spec = CRATE_SPECS[selectedCrateType.value];
  const { p: roomW, l: roomD, t: roomH } = currentRoomConfig.value;
  const maxCeilingY = roomH - 0.30; // Sisakan 30cm sirkulasi udara evaporator

  if (crateIntersects.length > 0) {
    // User mengarahkan kursor ke keranjang yang sudah ditaruh -> Tumpuk lurus KE ATAS
    const rootCrate = findCrateRoot(crateIntersects[0].object);
    if (rootCrate && rootCrate.userData.crateData) {
      const targetData = rootCrate.userData.crateData;
      // Cari keranjang paling atas pada kolom koordinat (x, z) yang sama
      const sameStack = crates.value.filter(
        (c) => Math.abs(c.position.x - targetData.position.x) < 0.02 &&
               Math.abs(c.position.z - targetData.position.z) < 0.02
      );
      const topCrate = sameStack.reduce((prev, curr) => (curr.topY > prev.topY ? curr : prev), targetData);

      const nextY = topCrate.topY - spec.overlap;
      const nextTopY = nextY + spec.t;
      const isValid = nextTopY <= maxCeilingY;

      currentHoverPlacement = {
        x: topCrate.position.x,
        y: nextY,
        z: topCrate.position.z,
        topY: nextTopY,
        valid: isValid
      };

      ghostMesh.position.set(currentHoverPlacement.x, currentHoverPlacement.y, currentHoverPlacement.z);
      ghostMesh.visible = isValid;
      return;
    }
  }

  // Cek interseksi dengan lantai ruangan
  const floorIntersects = raycaster.intersectObject(floorMesh);
  if (floorIntersects.length > 0) {
    const pt = floorIntersects[0].point;
    const margin = 0.12;
    const halfW = roomW / 2 - spec.p / 2 - margin;
    const halfD = roomD / 2 - spec.l / 2 - margin;

    // Snap ke grid halus 5cm agar mudah dirapikan di lantai
    const snapStep = 0.05;
    const snappedX = Math.max(-halfW, Math.min(halfW, Math.round(pt.x / snapStep) * snapStep));
    const snappedZ = Math.max(-halfD, Math.min(halfD, Math.round(pt.z / snapStep) * snapStep));

    // Cek apakah titik lantai ini bertumpuk dengan keranjang dasar yang sudah ada
    const overlapping = crates.value.filter(
      (c) => Math.abs(c.position.x - snappedX) < spec.p * 0.85 &&
             Math.abs(c.position.z - snappedZ) < spec.l * 0.85
    );

    if (overlapping.length > 0) {
      const baseCrate = overlapping[0];
      const topCrate = overlapping.reduce((prev, curr) => (curr.topY > prev.topY ? curr : prev), baseCrate);
      const nextY = topCrate.topY - spec.overlap;
      const nextTopY = nextY + spec.t;
      const isValid = nextTopY <= maxCeilingY;

      currentHoverPlacement = {
        x: topCrate.position.x,
        y: nextY,
        z: topCrate.position.z,
        topY: nextTopY,
        valid: isValid
      };
    } else {
      currentHoverPlacement = {
        x: snappedX,
        y: 0,
        z: snappedZ,
        topY: spec.t,
        valid: spec.t <= maxCeilingY
      };
    }

    ghostMesh.position.set(currentHoverPlacement.x, currentHoverPlacement.y, currentHoverPlacement.z);
    ghostMesh.visible = currentHoverPlacement.valid;
  } else {
    currentHoverPlacement = null;
    ghostMesh.visible = false;
  }
};

const onPointerDown = (event) => {
  pointerDownPos = { x: event.clientX, y: event.clientY };
};

const onPointerUp = (event) => {
  if (step.value !== 'INTERIOR') return;

  // Bedakan klik murni vs drag rotasi kamera
  const dist = Math.hypot(event.clientX - pointerDownPos.x, event.clientY - pointerDownPos.y);
  if (dist > 5) return;

  if (currentHoverPlacement && currentHoverPlacement.valid) {
    placeCrateAt(currentHoverPlacement.x, currentHoverPlacement.y, currentHoverPlacement.z, currentHoverPlacement.topY);
    // Perbarui preview langsung agar klik berikutnya otomatis menumpuk ke atas lagi
    onPointerMove(event);
  }
};

const placeCrateAt = (x, y, z, topY) => {
  const type = selectedCrateType.value;
  const color = selectedColor.value;

  const sameStackCount = crates.value.filter(
    (c) => Math.abs(c.position.x - x) < 0.02 && Math.abs(c.position.z - z) < 0.02
  ).length;

  const crateData = {
    id: crates.value.length + 1,
    type,
    color,
    layer: sameStackCount + 1,
    position: { x: +x.toFixed(3), y: +y.toFixed(3), z: +z.toFixed(3) },
    topY: +topY.toFixed(3)
  };

  const mesh = createCrateMesh(type, color, false);
  mesh.position.set(x, y, z);
  mesh.userData.crateData = crateData;
  cratesGroup.add(mesh);
  crates.value.push(crateData);
};

// Tombol bantu untuk menumpuk lurus ke atas pada posisi keranjang terakhir
const stackOnLastSlot = () => {
  if (crates.value.length === 0) return;
  const last = crates.value[crates.value.length - 1];
  const sameStack = crates.value.filter(
    (c) => Math.abs(c.position.x - last.position.x) < 0.02 &&
           Math.abs(c.position.z - last.position.z) < 0.02
  );
  const topCrate = sameStack.reduce((prev, curr) => (curr.topY > prev.topY ? curr : prev), last);

  const spec = CRATE_SPECS[selectedCrateType.value];
  const nextY = topCrate.topY - spec.overlap;
  const nextTopY = nextY + spec.t;

  if (nextTopY > currentRoomConfig.value.t - 0.30) {
    alert('Tumpukan sudah mencapai batas tinggi maksimal ruangan ABF!');
    return;
  }

  placeCrateAt(topCrate.position.x, nextY, topCrate.position.z, nextTopY);
};

const removeLastCrate = () => {
  if (crates.value.length === 0) return;
  crates.value.pop();
  const lastMesh = cratesGroup.children[cratesGroup.children.length - 1];
  if (lastMesh) cratesGroup.remove(lastMesh);
};

const clearAllCrates = () => {
  crates.value = [];
  cratesGroup.clear();
};

const exportLayoutJson = () => {
  const payload = {
    room: currentRoomKey.value,
    dimensions_m: currentRoomConfig.value,
    total_crates: crates.value.length,
    items: crates.value
  };
  console.log('Data Layout ABF:', JSON.stringify(payload, null, 2));
  alert(`Data ${crates.value.length} keranjang berhasil di-export ke Console (F12).`);
};

const animate = () => {
  animationFrameId = requestAnimationFrame(animate);
  controls.update();

  if (step.value === 'EXTERIOR' && wallMeshes.length > 0) {
    const camDir = new THREE.Vector3();
    camera.getWorldPosition(camDir).normalize();
    wallMeshes.forEach((wall) => {
      const dot = wall.userData.normal.dot(camDir);
      wall.material.opacity = dot > 0.35 ? 0.22 : 1.0;
    });
  }

  renderer.render(scene, camera);
};

const onWindowResize = () => {
  if (!canvasContainer.value) return;
  const w = canvasContainer.value.clientWidth;
  const h = canvasContainer.value.clientHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
};

onMounted(() => initThree());
onBeforeUnmount(() => {
  cancelAnimationFrame(animationFrameId);
  const dom = renderer?.domElement;
  if (dom) {
    dom.removeEventListener('pointermove', onPointerMove);
    dom.removeEventListener('pointerdown', onPointerDown);
    dom.removeEventListener('pointerup', onPointerUp);
  }
  window.removeEventListener('resize', onWindowResize);
  renderer?.dispose();
});
</script>

<style scoped>
.abf-wrapper {
  position: relative;
  width: 100%;
  height: 100vh;
  overflow: hidden;
  font-family: system-ui, -apple-system, sans-serif;
}
.canvas-container { width: 100%; height: 100%; cursor: crosshair; }
.overlay-center {
  position: absolute;
  inset: 0;
  background: rgba(15, 23, 42, 0.85);
  backdrop-filter: blur(6px);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 10;
}
.card {
  background: #1e293b;
  color: #f8fafc;
  padding: 2rem;
  border-radius: 16px;
  border: 1px solid #334155;
  text-align: center;
  max-width: 440px;
  width: 90%;
}
.subtitle { color: #94a3b8; font-size: 0.9rem; margin-bottom: 1.5rem; }
.room-buttons { display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; }
.btn-room {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
  padding: 1.25rem 1rem;
  border-radius: 12px;
  border: 2px solid #3b82f6;
  background: #0f172a;
  color: #fff;
  cursor: pointer;
  transition: all 0.2s;
}
.btn-room:hover { background: #1d4ed8; transform: translateY(-2px); }
.btn-room span { font-size: 0.8rem; color: #93c5fd; }
.hud-container {
  position: absolute;
  inset: 0;
  pointer-events: none;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  padding: 1.25rem;
}
.hud-top, .hud-bottom {
  pointer-events: auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  flex-wrap: wrap;
}
.hud-bottom { justify-content: center; flex-direction: column; }
.controls-panel {
  display: flex;
  flex-direction: row;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 0.6rem;
  background: rgba(15, 23, 42, 0.9);
  padding: 0.75rem 1.25rem;
  border-radius: 12px;
  border: 1px solid #334155;
}
.type-selector {
  display: flex;
  background: #0f172a;
  padding: 0.25rem;
  border-radius: 8px;
  border: 1px solid #334155;
}
.btn-type {
  background: transparent;
  color: #94a3b8;
  padding: 0.45rem 0.8rem;
  font-size: 0.8rem;
}
.btn-type.active { background: #3b82f6; color: #fff; }
.badge {
  background: rgba(15, 23, 42, 0.85);
  color: #e2e8f0;
  padding: 0.5rem 1rem;
  border-radius: 8px;
  border: 1px solid #334155;
  font-size: 0.9rem;
}
.status-ok { color: #4ade80; font-size: 0.8rem; }
.hint {
  background: rgba(15, 23, 42, 0.8);
  color: #cbd5e1;
  padding: 0.4rem 1rem;
  border-radius: 99px;
  font-size: 0.85rem;
  margin-bottom: 0.5rem;
}
button { padding: 0.6rem 1.05rem; border-radius: 8px; border: none; font-weight: 600; cursor: pointer; }
.btn-primary { background: #2563eb; color: white; }
.btn-primary:hover:not(:disabled) { background: #1d4ed8; }
.btn-secondary { background: #334155; color: #f8fafc; }
.btn-danger { background: #dc2626; color: white; }
button:disabled { opacity: 0.5; cursor: not-allowed; }
.color-picker { display: flex; align-items: center; gap: 0.4rem; color: #f8fafc; font-size: 0.85rem; }
.color-dot { width: 22px; height: 22px; border-radius: 50%; padding: 0; border: 2px solid transparent; }
.color-dot.selected { border-color: #ffffff; transform: scale(1.15); }
</style>
