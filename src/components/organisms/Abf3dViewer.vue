<template>
  <div class="abf-wrapper">
    <div ref="canvasContainer" class="canvas-container"></div>
    <RoomSelector v-if="step === 'SELECT_ROOM'" @select="selectRoom" />
    <ExteriorHud
      v-if="step === 'EXTERIOR'"
      :room="currentRoomConfig"
      :factory-mode="factoryMode"
      @back="backToFactoryOrMenu"
      @enter="enterRoom"
    />
    <InteriorHud
      v-if="step === 'INTERIOR'"
      :room="currentRoomConfig"
      :factory-mode="factoryMode"
      @factory-back="$emit('back-factory')"
      :count="crates.length"
      :evaporator-count="evaporators.length"
      :selected-object="selectedObject"
      :selected-evaporator-type="selectedEvaporatorType"
      @evaporator-change="changeEvaporatorType"
      :placement-feedback="placementFeedback"
      :navigation-feedback="navigationFeedback"
      :player-available="playerAvailable"
      :sideways="sideways"
      :view-mode="viewMode"
      @view-change="changeViewMode"
      @sideways="toggleSideways"
      @entrance="resetPlayerAtDoor"
      :selected-type="selectedCrateType"
      :selected-color="selectedColor"
      :mode="editMode"
      :storage-status="storageStatus"
      @back="exitToExterior"
      @object-change="changeObject"
      @type-change="changeCrateType"
      @color-change="changeColor"
      @add="activateAddMode"
      @remove="activateDeleteMode"
      @clear="requestResetConfirmation"
      @export="exportLayoutJson"
    />
    <ResetConfirmDialog
      v-if="resetConfirmation"
      :room-name="currentRoomConfig.name"
      :count="crates.length"
      :evaporator-count="evaporators.length"
      @cancel="cancelReset"
      @confirm="confirmReset"
    />
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from 'vue';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { ROOM_SPECS, CRATE_SPECS } from '../../config/abf.js';
import { DEFAULT_EVAPORATOR_TYPE, EVAPORATOR_SPECS, getEvaporatorSpec } from '../../config/evaporators.js';
import { setDoorView, moveInteriorCamera, cameraObstacle, constrainThirdPersonCamera, thirdPersonTarget, setThirdPersonView, setFirstPersonView } from '../../utils/interiorCamera.js';
import { createRoomModel, disposeRoomGeometry } from '../../utils/roomGeometry.js';
import { createRoomOverview, overviewCameraDistance } from '../../utils/roomOverview.js';
import { createAdultAvatar, animateAdult } from '../../utils/adultGeometry.js';
import { entranceSpawn, canStand, playerIntersectsObstacle, walkAdult } from '../../utils/adultPlayer.js';
import { createVentilatedCrate } from '../../utils/crateGeometry.js';
import { createEvaporator } from '../../utils/evaporatorGeometry.js';
import { evaporatorPlacement, crateHitsEvaporator, alignMountedEvaporator } from '../../utils/evaporatorPlacement.js';
import { crateFootprint, footprintsOverlap, floorPlacement, stackPlacement, sameStackPosition, removeCrateAndReflow } from '../../utils/cratePlacement.js';
import { loadRoomLayout, saveRoomLayout, loadView, saveView } from '../../utils/layoutStorage.js';
import RoomSelector from './RoomSelector.vue';
import ExteriorHud from './ExteriorHud.vue';
import InteriorHud from './InteriorHud.vue';
import ResetConfirmDialog from '../molecules/ResetConfirmDialog.vue';

const props = defineProps({
  initialRoom: { type: String, default: '' },
  factoryMode: Boolean,
});
const emit = defineEmits(['back-factory']);

const canvasContainer = ref(null);
const step = ref('SELECT_ROOM'); // 'SELECT_ROOM' | 'EXTERIOR' | 'INTERIOR'
const currentRoomKey = ref('ABF1');
const currentRoomConfig = ref(ROOM_SPECS.ABF1);
const selectedObject = ref('crate');
const selectedEvaporatorType = ref(DEFAULT_EVAPORATOR_TYPE);
const selectedCrateType = ref('RABBIT_2003');
const selectedColor = ref('#eab308');
const selectedRotation = ref(0);
const crates = ref([]);
const evaporators = ref([]);
const cameraObstacles = computed(() => [
  ...crates.value.map((crate) => cameraObstacle(crate, CRATE_SPECS[crate.type])),
  ...evaporators.value.map((unit) => cameraObstacle(unit, getEvaporatorSpec(unit.type))),
]);
const placementFeedback = ref('');
const navigationFeedback = ref('');
const playerAvailable = ref(false);
const sideways = ref(false);
const viewMode = ref('TPP');
let playerFacing = Math.PI;
const avatar = createAdultAvatar();
avatar.root.visible = false;
const editMode = ref('add');
const storageStatus = ref('idle');
const resetConfirmation = ref(false);
let nextCrateId = 1;
let nextEvaporatorId = 1;

// --- THREE.JS OBJECTS ---
let scene, camera, renderer, controls, animationFrameId;
let overview, mainGrid, overviewOutline;
let roomGroup = new THREE.Group();
let cratesGroup = new THREE.Group();
const evaporatorGroup = new THREE.Group();
let floorMesh = null;
let ceilingMesh = null;
let ghostMesh = null;
let hoveredObject = null;
const originalMaterials = new Map();
const deleteHoverMaterial = new THREE.MeshStandardMaterial({
  color: 0xff3030,
  emissive: 0xff1010,
  emissiveIntensity: 0.35,
  roughness: 0.45,
});
let wallMeshes = [];
const glbTemplates = {};

// Raycasting & Drag detection
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let pointerDownPos = null;
let bulkPointerId = null;
let bulkActive = false;
let lastBulkActionTime = 0;
const BULK_INTERVAL_MS = 140;
let currentHoverPlacement = null; // { x, y, z, topY, rotationY, valid }
let lastPointerEvent = null;
let lastFrameTime = 0;
const movementKeys = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD']);
const pressedKeys = new Set();

const onKeyDown = (event) => {
  if (step.value !== 'INTERIOR' || resetConfirmation.value || event.ctrlKey || event.metaKey || event.altKey) return;
  if (event.code === 'KeyT' || event.code === 'KeyQ') {
    event.preventDefault();
    if (!event.repeat) {
      const mode = event.code === 'KeyT' ? 'add' : 'delete';
      if (editMode.value !== mode) {
        const pointerEvent = lastPointerEvent;
        if (mode === 'add') activateAddMode();
        else activateDeleteMode();
        if (pointerEvent) onPointerMove(pointerEvent);
      }
    }
    return;
  }
  if (event.code === 'KeyE' || event.code === 'Home' || event.code === 'KeyV') {
    event.preventDefault();
    if (!event.repeat) {
      if (event.code === 'KeyE') toggleSideways();
      else if (event.code === 'KeyV') changeViewMode(viewMode.value === 'TPP' ? 'FPP' : 'TPP');
      else resetPlayerAtDoor();
    }
    return;
  }
  if (event.code === 'KeyR') {
    event.preventDefault();
    if (!event.repeat && editMode.value === 'add' && selectedObject.value === 'crate') rotateCrate();
    return;
  }
  if (!movementKeys.has(event.code)) return;
  event.preventDefault();
  pressedKeys.add(event.code);
};

const onKeyUp = (event) => {
  pressedKeys.delete(event.code);
  if ((event.code === 'ShiftLeft' || event.code === 'ShiftRight') && !event.shiftKey) {
    bulkActive = false;
  }
};

const clearMovement = () => pressedKeys.clear();

const onWindowBlur = () => {
  clearMovement();
  finishBulkGesture();
  pointerDownPos = null;
  onPointerLeave();
};

const onPointerLeave = () => {
  lastPointerEvent = null;
  hidePlacement();
  highlightDeleteTarget(null);
  if (overviewOutline) overviewOutline.visible = false;
  if (renderer && step.value === 'SELECT_ROOM') renderer.domElement.style.cursor = 'grab';
};

const preloadCrateModels = () => {
  const loader = new GLTFLoader();
  Object.entries(CRATE_SPECS).forEach(([key, spec]) => {
    loader.load(
      spec.glbPath,
      (gltf) => {
        glbTemplates[key] = gltf.scene;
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

  mainGrid = new THREE.GridHelper(12, 12, 0x334155, 0x1e293b);
  scene.add(mainGrid);
  overview = createRoomOverview(ROOM_SPECS);
  scene.add(overview.group);
  overviewOutline = new THREE.BoxHelper(new THREE.Group(), 0x38bdf8);
  overviewOutline.visible = false;
  overviewOutline.material.depthTest = false;
  overviewOutline.renderOrder = 4;
  scene.add(overviewOutline);
  scene.add(roomGroup);
  scene.add(cratesGroup);
  scene.add(evaporatorGroup);
  scene.add(avatar.root);

  controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.05;

  const dom = renderer.domElement;
  dom.addEventListener('pointermove', onPointerMove);
  dom.addEventListener('pointerleave', onPointerLeave);
  dom.addEventListener('pointerdown', onPointerDown, true);
  dom.addEventListener('pointerup', onPointerUp);
  dom.addEventListener('pointercancel', onPointerCancel);
  dom.addEventListener('lostpointercapture', onLostPointerCapture);
  window.addEventListener('resize', onWindowResize);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onWindowBlur);

  preloadCrateModels();
  updateGhostMesh();
  showRoomOverview();
  if (Object.hasOwn(ROOM_SPECS, props.initialRoom)) {
    selectRoom(props.initialRoom);
    enterRoom();
  } else {
    restoreSavedView();
  }
  animate();
};

const buildRoom = (spec) => {
  disposeRoomGeometry(roomGroup);
  roomGroup.clear();
  resetRoomContents();

  const model = createRoomModel(spec);
  roomGroup.add(model.group);
  floorMesh = model.floorMesh;
  ceilingMesh = model.ceilingMesh;
  wallMeshes = model.wallMeshes;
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
    const group = new THREE.Group();
    group.add(clone);
    return group;
  }

  // Model prosedural berventilasi apabila aset GLB belum tersedia.
  return createVentilatedCrate(typeKey, spec, colorHex, isGhost);
};

const updateGhostMesh = () => {
  currentHoverPlacement = null;
  placementFeedback.value = '';
  if (ghostMesh) {
    scene.remove(ghostMesh);
  }
  ghostMesh = selectedObject.value === 'evaporator'
    ? createEvaporator(getEvaporatorSpec(selectedEvaporatorType.value), true)
    : createCrateMesh(selectedCrateType.value, selectedColor.value, true);
  ghostMesh.rotation.y = THREE.MathUtils.degToRad(selectedRotation.value);
  ghostMesh.traverse((child) => {
    if (child.isMesh) child.renderOrder = 2;
  });
  ghostMesh.visible = false;
  scene.add(ghostMesh);
};

const rotateCrate = () => {
  selectedRotation.value = (selectedRotation.value + 90) % 360;
  if (lastPointerEvent) onPointerMove(lastPointerEvent);
  else if (ghostMesh) ghostMesh.rotation.y = THREE.MathUtils.degToRad(selectedRotation.value);
};

const changeObject = (object) => {
  if (selectedObject.value === object && editMode.value === 'add') return;
  selectedObject.value = object;
  activateAddMode();
  updateGhostMesh();
};

const changeEvaporatorType = (type) => {
  if (!Object.hasOwn(EVAPORATOR_SPECS, type)) return;
  selectedEvaporatorType.value = type;
  updateGhostMesh();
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
const frameRoomOverview = () => {
  const distance = overviewCameraDistance(overview, camera);
  controls.target.set(0, 1.25, 0);
  camera.position.set(0, 1.25 + distance * 0.44, distance * 0.90);
  controls.minPolarAngle = 0.22;
  controls.maxPolarAngle = Math.PI / 2;
  controls.minDistance = 4;
  controls.maxDistance = Math.min(90, Math.max(35, distance * 2));
  controls.enablePan = true;
  controls.enableZoom = true;
  controls.update();
};

const showRoomOverview = () => {
  roomGroup.visible = false;
  cratesGroup.visible = false;
  evaporatorGroup.visible = false;
  mainGrid.visible = false;
  overview.group.visible = true;
  overviewOutline.visible = false;
  renderer.domElement.style.cursor = 'grab';

  controls.enableDamping = false;
  controls.update();
  frameRoomOverview();
  controls.enableDamping = true;
};

const selectRoom = (key) => {
  if (!Object.hasOwn(ROOM_SPECS, key)) return;
  currentRoomKey.value = key;
  currentRoomConfig.value = ROOM_SPECS[key];
  buildRoom(currentRoomConfig.value);
  const saved = loadRoomLayout(key, CRATE_SPECS);
  crates.value = saved.items;
  nextCrateId = saved.nextId;
  storageStatus.value = saved.saved ? 'saved' : 'idle';
  saved.items.forEach(addCrateMesh);

  if (saved.evaporators === null) {
    // Layout lama memiliki satu evaporator tetap; migrasikan jika area pemasangannya kosong.
    const initial = evaporatorPlacement(
      { x: 0, z: -currentRoomConfig.value.l / 2 }, { x: 0, z: -1 },
      currentRoomConfig.value, getEvaporatorSpec(DEFAULT_EVAPORATOR_TYPE), [], crates.value, CRATE_SPECS
    );
    if (initial?.valid) placeEvaporatorAt(initial, DEFAULT_EVAPORATOR_TYPE);
    else persistRoomLayout();
  } else {
    evaporators.value = saved.evaporators.map((unit) => alignMountedEvaporator(unit, currentRoomConfig.value));
    nextEvaporatorId = evaporators.value.reduce((next, unit) => Math.max(next, unit.id + 1), 1);
    evaporators.value.forEach(addEvaporatorMesh);
    if (JSON.stringify(evaporators.value) !== JSON.stringify(saved.evaporators)) persistRoomLayout();
  }
  setExteriorMode();
};

const setExteriorMode = () => {
  step.value = 'EXTERIOR';
  overview.group.visible = false;
  overviewOutline.visible = false;
  roomGroup.visible = true;
  cratesGroup.visible = true;
  evaporatorGroup.visible = true;
  mainGrid.visible = true;
  renderer.domElement.style.cursor = 'grab';
  avatar.root.visible = false;
  playerAvailable.value = false;
  if (ceilingMesh) ceilingMesh.visible = true;
  camera.near = 0.1;
  camera.updateProjectionMatrix();
  saveView(currentRoomKey.value, step.value);
  activateAddMode();
  clearMovement();

  wallMeshes.forEach((wall) => {
    wall.material.transparent = true;
    wall.material.needsUpdate = true;
  });

  controls.enableDamping = false;
  controls.update();
  const h = currentRoomConfig.value.t;
  controls.target.set(0, h / 2, 0);
  camera.position.set(0, h * 0.85, 6.2);

  // Kunci rotasi horizontal saja
  const fixedPolarAngle = Math.PI / 2.35;
  controls.minPolarAngle = fixedPolarAngle;
  controls.maxPolarAngle = fixedPolarAngle;
  controls.enablePan = false;
  controls.enableZoom = true;
  controls.minDistance = 4.2;
  controls.maxDistance = 9.0;
  controls.enableDamping = true;
  controls.update();
};

const enterRoom = () => {
  step.value = 'INTERIOR';
  renderer.domElement.style.cursor = 'crosshair';
  saveView(currentRoomKey.value, step.value);
  clearMovement();
  onPointerLeave();

  wallMeshes.forEach((wall) => {
    wall.material.opacity = 1;
    wall.material.transparent = false;
    wall.material.depthWrite = true;
    wall.material.needsUpdate = true;
    wall.visible = true;
  });

  resetPlayerAtDoor();
};

const configurePlayerView = (direction) => {
  const room = currentRoomConfig.value;
  const forward = direction.clone();
  forward.y = 0;
  if (forward.lengthSq() < 1e-8) forward.set(Math.sin(playerFacing), 0, Math.cos(playerFacing));
  forward.normalize();

  controls.enableDamping = false;
  controls.update();
  controls.minPolarAngle = 0.15;

  if (viewMode.value === 'FPP') {
    avatar.root.visible = false;
    ceilingMesh.visible = true;
    camera.near = 0.03;
    controls.maxPolarAngle = Math.PI - 0.15;
    controls.minDistance = 0.08;
    controls.maxDistance = 0.12;
    controls.enableZoom = false;
    forward.y = -0.12;
    setFirstPersonView(camera, controls.target, avatar.root.position, forward);
  } else {
    avatar.root.visible = true;
    ceilingMesh.visible = false;
    camera.near = 0.1;
    controls.maxPolarAngle = 1.05;
    controls.minDistance = 0.65;
    controls.maxDistance = 3.8;
    controls.enableZoom = true;
    setThirdPersonView(camera, controls.target, avatar.root.position, forward, room);
    constrainThirdPersonCamera(camera, controls.target, room, cameraObstacles.value, camera.position);
  }

  camera.updateProjectionMatrix();
  controls.enableDamping = true;
  controls.update();
};

const changeViewMode = (mode) => {
  if (!playerAvailable.value || resetConfirmation.value || mode === viewMode.value) return;
  finishBulkGesture();
  const pointerEvent = lastPointerEvent;
  onPointerLeave();
  const direction = camera.getWorldDirection(new THREE.Vector3());
  viewMode.value = mode;
  configurePlayerView(direction);
  if (pointerEvent) onPointerMove(pointerEvent);
};

const resetPlayerAtDoor = () => {
  if (step.value !== 'INTERIOR' || resetConfirmation.value) return;
  clearMovement();
  finishBulkGesture();
  onPointerLeave();

  const room = currentRoomConfig.value;
  const spawn = entranceSpawn(room, cameraObstacles.value);
  playerAvailable.value = Boolean(spawn);

  if (spawn) {
    avatar.root.position.copy(spawn.position);
    avatar.root.rotation.y = spawn.yaw;
    playerFacing = spawn.facing;
    sideways.value = spawn.sideways;
    navigationFeedback.value = '';
    configurePlayerView(new THREE.Vector3(0, 0, -1));
  } else {
    // Editor tetap dapat digunakan jika akses masuk benar-benar tertutup.
    avatar.root.visible = false;
    ceilingMesh.visible = true;
    camera.near = 0.03;
    camera.updateProjectionMatrix();
    navigationFeedback.value = 'Akses pintu terhalang. Hapus keranjang yang menghalangi lalu pilih Ke pintu.';
    sideways.value = false;
    controls.enableDamping = false;
    controls.update();
    controls.minPolarAngle = 0.2;
    controls.maxPolarAngle = Math.PI - 0.2;
    controls.minDistance = 0.05;
    controls.maxDistance = 0.35;
    controls.enableZoom = true;
    setDoorView(camera, controls.target, room);
    controls.enableDamping = true;
    controls.update();
  }
};

const toggleSideways = () => {
  if (!playerAvailable.value || resetConfirmation.value) return;
  const next = !sideways.value;
  const yaw = playerFacing + (next ? Math.PI / 2 : 0);
  if (!canStand(avatar.root.position, yaw, currentRoomConfig.value, cameraObstacles.value)) {
    navigationFeedback.value = 'Ruang terlalu sempit untuk memutar badan.';
    return;
  }
  sideways.value = next;
  avatar.root.rotation.y = yaw;
  avatar.root.updateMatrixWorld(true);
  navigationFeedback.value = '';
  if (lastPointerEvent) onPointerMove(lastPointerEvent);
};

const exitToExterior = () => setExteriorMode();
const resetToMenu = () => {
  step.value = 'SELECT_ROOM';
  avatar.root.visible = false;
  playerAvailable.value = false;
  if (ceilingMesh) ceilingMesh.visible = true;
  camera.near = 0.1;
  camera.updateProjectionMatrix();
  saveView(currentRoomKey.value, step.value);
  activateAddMode();
  clearMovement();
  showRoomOverview();
};

const backToFactoryOrMenu = () => {
  if (props.factoryMode) emit('back-factory');
  else resetToMenu();
};

const restoreSavedView = () => {
  const saved = loadView();
  if (!saved || !Object.hasOwn(ROOM_SPECS, saved.roomKey)) return;
  if (saved.step !== 'EXTERIOR' && saved.step !== 'INTERIOR') return;

  selectRoom(saved.roomKey);
  if (saved.step === 'INTERIOR') enterRoom();
};

// --- RAYCASTING: HOVER PREVIEW & KLIK PENEMPATAN / TUMPUK VERTIKAL KE ATAS ---
const updatePointerCoords = (event) => {
  const rect = renderer.domElement.getBoundingClientRect();
  pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
};

const roomAtPointer = (event) => {
  updatePointerCoords(event);
  camera.updateMatrixWorld();
  raycaster.setFromCamera(pointer, camera);
  const hit = raycaster.intersectObjects(overview.rooms, true)[0];
  let object = hit?.object;
  while (object && !object.userData.roomKey) object = object.parent;
  return object ?? null;
};

const hoverOverviewRoom = (event) => {
  if (pointerDownPos && event.buttons === 1 && Math.hypot(event.clientX - pointerDownPos.x, event.clientY - pointerDownPos.y) > 5) {
    overviewOutline.visible = false;
    renderer.domElement.style.cursor = 'grabbing';
    return;
  }
  const room = roomAtPointer(event);
  overviewOutline.visible = Boolean(room);
  if (room) overviewOutline.setFromObject(room.children[0]);
  renderer.domElement.style.cursor = room ? 'pointer' : 'grab';
};

const findEditableRoot = (obj) => {
  let curr = obj;
  while (curr && curr.parent !== cratesGroup && curr.parent !== evaporatorGroup) {
    curr = curr.parent;
  }
  return curr;
};

const findStackTop = (crate) => {
  const sameStack = crates.value.filter(
    (item) => sameStackPosition(item.position, crate.position)
  );
  return sameStack.reduce((top, item) => item.topY > top.topY ? item : top, crate);
};

const hidePlacement = (reason = '') => {
  currentHoverPlacement = null;
  placementFeedback.value = reason;
  if (ghostMesh) ghostMesh.visible = false;
};

const showPlacement = (placement) => {
  currentHoverPlacement = placement;
  placementFeedback.value = placement.valid ? '' : (placement.reason ?? 'Batas penempatan tercapai.');
  ghostMesh.position.set(placement.x, placement.y, placement.z);
  ghostMesh.rotation.y = THREE.MathUtils.degToRad(placement.rotationY);
  ghostMesh.visible = placement.valid;
};

const placementHitsPlayer = (placement, spec) => playerAvailable.value &&
  playerIntersectsObstacle(avatar.root.position, avatar.root.rotation.y, cameraObstacle({
    position: placement, rotation_y_deg: placement.rotationY,
  }, spec));

const showCratePlacement = (placement, spec) => {
  if (placementHitsPlayer(placement, spec)) {
    showPlacement({ ...placement, valid: false, reason: 'Area ini sedang ditempati oleh orang.' });
  } else if (crateHitsEvaporator(placement, spec, evaporators.value)) {
    showPlacement({ ...placement, valid: false, reason: 'Keranjang akan bertabrakan dengan evaporator.' });
  } else {
    showPlacement(placement);
  }
};

const onPointerMove = (event) => {
  if (step.value === 'SELECT_ROOM') {
    hoverOverviewRoom(event);
    return;
  }
  if (step.value !== 'INTERIOR' || resetConfirmation.value || !floorMesh || !ghostMesh) return;
  if (bulkPointerId !== null && event.pointerId !== bulkPointerId) return;

  // Pointer capture dapat mengirim event ketika kursor berada di luar canvas atau di atas HUD.
  if (bulkPointerId !== null && document.elementFromPoint(event.clientX, event.clientY) !== renderer.domElement) {
    onPointerLeave();
    return;
  }

  lastPointerEvent = event;
  updatePointerCoords(event);
  camera.updateMatrixWorld();
  raycaster.setFromCamera(pointer, camera);

  const intersection = raycaster.intersectObjects([...cratesGroup.children, ...evaporatorGroup.children], true)[0];
  const playerHit = avatar.root.visible ? raycaster.intersectObject(avatar.root, true)[0] : null;
  const targetObject = intersection && (!playerHit || intersection.distance < playerHit.distance)
    ? findEditableRoot(intersection.object)
    : null;

  if (editMode.value === 'delete') {
    highlightDeleteTarget(targetObject);
    return;
  }

  const room = currentRoomConfig.value;
  if (selectedObject.value === 'evaporator') {
    const wallHit = raycaster.intersectObjects(wallMeshes)[0];
    if (!wallHit || (intersection && intersection.distance < wallHit.distance) ||
      (playerHit && playerHit.distance < wallHit.distance)) {
      hidePlacement();
      return;
    }
    const evaporatorSpec = getEvaporatorSpec(selectedEvaporatorType.value);
    const placement = evaporatorPlacement(
      wallHit.point, wallHit.object.userData.normal, room, evaporatorSpec,
      evaporators.value, crates.value, CRATE_SPECS
    );
    if (!placement) hidePlacement('Pilih dinding belakang atau samping.');
    else if (placementHitsPlayer(placement, evaporatorSpec)) {
      showPlacement({ ...placement, valid: false, reason: 'Area ini sedang ditempati oleh orang.' });
    } else showPlacement(placement);
    return;
  }

  const spec = CRATE_SPECS[selectedCrateType.value];
  if (targetObject?.userData.evaporatorData) {
    hidePlacement();
    return;
  }
  const targetCrate = targetObject;

  // Penumpukan selalu mengikuti orientasi kolom keranjang yang dipilih.
  if (targetCrate?.userData.crateData) {
    showCratePlacement(stackPlacement(findStackTop(targetCrate.userData.crateData), spec, room.t), spec);
    return;
  }

  const floorIntersects = raycaster.intersectObject(floorMesh);
  if (floorIntersects.length === 0 || (playerHit && playerHit.distance < floorIntersects[0].distance)) {
    hidePlacement();
    return;
  }

  const baseCrates = crates.value.filter((crate) => crate.position.y === 0);
  const neighbors = baseCrates.map((crate) => ({
    position: crate.position,
    footprint: crateFootprint(CRATE_SPECS[crate.type], crate.rotation_y_deg),
  }));
  const placement = floorPlacement(floorIntersects[0].point, room, spec, selectedRotation.value, neighbors);
  const footprint = crateFootprint(spec, selectedRotation.value);

  // Pertukaran panjang dan lebar akibat rotasi juga berlaku untuk cek benturan.
  const overlapping = baseCrates.filter((crate, index) =>
    footprintsOverlap(placement, footprint, crate.position, neighbors[index].footprint)
  );

  if (overlapping.length > 0) {
    const distanceToPlacement = (crate) => Math.hypot(crate.position.x - placement.x, crate.position.z - placement.z);
    const nearest = overlapping.reduce((closest, crate) => distanceToPlacement(crate) < distanceToPlacement(closest) ? crate : closest);
    showCratePlacement(stackPlacement(findStackTop(nearest), spec, room.t), spec);
  } else {
    showCratePlacement(placement, spec);
  }
};

const applyPointerAction = (event) => {
  onPointerMove(event);

  if (editMode.value === 'delete') {
    if (hoveredObject) {
      if (hoveredObject.userData.evaporatorData) removeEvaporator(hoveredObject);
      else removeCrate(hoveredObject);
      onPointerMove(event);
    }
    return;
  }

  if (currentHoverPlacement && currentHoverPlacement.valid) {
    if (selectedObject.value === 'evaporator') placeEvaporatorAt(currentHoverPlacement);
    else placeCrateAt(currentHoverPlacement);
    onPointerMove(event);
  }
};

const onPointerDown = (event) => {
  if ((step.value !== 'INTERIOR' && step.value !== 'SELECT_ROOM') || resetConfirmation.value || event.button !== 0 || bulkPointerId !== null) return;
  pointerDownPos = { x: event.clientX, y: event.clientY, id: event.pointerId };

  if (step.value === 'SELECT_ROOM' || !event.shiftKey) return;

  // Listener capture berjalan sebelum OrbitControls agar drag dipakai untuk bulk.
  event.preventDefault();
  bulkPointerId = event.pointerId;
  bulkActive = true;
  controls.enabled = false;
  renderer.domElement.setPointerCapture(event.pointerId);
  lastBulkActionTime = performance.now();
  applyPointerAction(event);
};

const finishBulkGesture = () => {
  if (bulkPointerId === null) return;
  const id = bulkPointerId;
  bulkPointerId = null;
  bulkActive = false;
  pointerDownPos = null;
  controls.enabled = true;

  if (renderer.domElement.hasPointerCapture(id)) {
    renderer.domElement.releasePointerCapture(id);
  }
};

const onPointerUp = (event) => {
  if (event.pointerId === bulkPointerId) {
    finishBulkGesture();
    return;
  }
  if ((step.value !== 'INTERIOR' && step.value !== 'SELECT_ROOM') || resetConfirmation.value || event.button !== 0 || pointerDownPos?.id !== event.pointerId) return;

  // Bedakan klik murni vs drag rotasi kamera.
  const dist = Math.hypot(event.clientX - pointerDownPos.x, event.clientY - pointerDownPos.y);
  pointerDownPos = null;
  if (dist > 5) {
    if (step.value === 'SELECT_ROOM') hoverOverviewRoom(event);
    return;
  }

  if (step.value === 'SELECT_ROOM') {
    const room = roomAtPointer(event);
    if (room) selectRoom(room.userData.roomKey);
    return;
  }
  applyPointerAction(event);
};

const onPointerCancel = (event) => {
  if (event.pointerId === bulkPointerId) finishBulkGesture();
  if (pointerDownPos?.id === event.pointerId) pointerDownPos = null;
  onPointerLeave();
};

const onLostPointerCapture = (event) => {
  if (event.pointerId === bulkPointerId) onPointerCancel(event);
};

const repeatBulkAction = (time) => {
  if (!bulkActive || !lastPointerEvent || time - lastBulkActionTime < BULK_INTERVAL_MS) return;

  lastBulkActionTime = time;
  applyPointerAction(lastPointerEvent);
};

const placeCrateAt = ({ x, y, z, topY, rotationY }) => {
  const type = selectedCrateType.value;
  const color = selectedColor.value;

  const sameStackCount = crates.value.filter(
    (c) => sameStackPosition(c.position, { x, z })
  ).length;

  const crateData = {
    id: nextCrateId++,
    type,
    color,
    rotation_y_deg: rotationY,
    layer: sameStackCount + 1,
    position: { x: +x.toFixed(3), y: +y.toFixed(3), z: +z.toFixed(3) },
    topY: +topY.toFixed(3)
  };

  addCrateMesh(crateData);
  crates.value.push(crateData);
  persistRoomLayout();
};

const addCrateMesh = (crate) => {
  const mesh = createCrateMesh(crate.type, crate.color, false);
  mesh.position.set(crate.position.x, crate.position.y, crate.position.z);
  mesh.rotation.y = THREE.MathUtils.degToRad(crate.rotation_y_deg ?? 0);
  mesh.userData.crateData = crate;
  cratesGroup.add(mesh);
  mesh.updateMatrixWorld(true);
};

const addEvaporatorMesh = (unit) => {
  const mesh = createEvaporator(getEvaporatorSpec(unit.type));
  mesh.position.set(unit.position.x, unit.position.y, unit.position.z);
  mesh.rotation.y = THREE.MathUtils.degToRad(unit.rotation_y_deg);
  mesh.userData.evaporatorData = unit;
  evaporatorGroup.add(mesh);
  mesh.updateMatrixWorld(true);
};

const placeEvaporatorAt = ({ x, y, z, rotationY }, type = selectedEvaporatorType.value) => {
  const unit = {
    id: nextEvaporatorId++,
    type,
    position: { x: +x.toFixed(4), y: +y.toFixed(4), z: +z.toFixed(4) },
    rotation_y_deg: rotationY,
  };
  addEvaporatorMesh(unit);
  evaporators.value.push(unit);
  persistRoomLayout();
};

const persistRoomLayout = () => {
  const saved = saveRoomLayout(currentRoomKey.value, crates.value, nextCrateId, undefined, evaporators.value);
  storageStatus.value = saved ? 'saved' : 'error';
};

const highlightDeleteTarget = (mesh) => {
  if (hoveredObject === mesh) return;

  for (const [child, material] of originalMaterials) {
    child.material = material;
  }
  originalMaterials.clear();
  hoveredObject = mesh;

  if (mesh) {
    mesh.traverse((child) => {
      if (!child.isMesh) return;
      originalMaterials.set(child, child.material);
      child.material = deleteHoverMaterial;
    });
  }
};

const activateAddMode = () => {
  finishBulkGesture();
  editMode.value = 'add';
  onPointerLeave();
};

const activateDeleteMode = () => {
  finishBulkGesture();
  editMode.value = 'delete';
  onPointerLeave();
};

const removeCrate = (mesh) => {
  const id = mesh.userData.crateData.id;
  highlightDeleteTarget(null);
  cratesGroup.remove(mesh);

  const remaining = removeCrateAndReflow(crates.value, id, CRATE_SPECS);
  const cratesById = new Map(remaining.map((crate) => [crate.id, crate]));
  cratesGroup.children.forEach((child) => {
    const crate = cratesById.get(child.userData.crateData.id);
    child.userData.crateData = crate;
    child.position.set(crate.position.x, crate.position.y, crate.position.z);
    child.updateMatrixWorld(true);
  });
  crates.value = remaining;
  persistRoomLayout();
};

const removeEvaporator = (mesh) => {
  const id = mesh.userData.evaporatorData.id;
  highlightDeleteTarget(null);
  evaporatorGroup.remove(mesh);
  evaporators.value = evaporators.value.filter((unit) => unit.id !== id);
  persistRoomLayout();
};

const resetRoomContents = () => {
  activateAddMode();
  crates.value = [];
  cratesGroup.clear();
  evaporators.value = [];
  evaporatorGroup.clear();
  nextCrateId = 1;
  nextEvaporatorId = 1;
};

const requestResetConfirmation = () => {
  if (crates.value.length + evaporators.value.length === 0) return;
  finishBulkGesture();
  clearMovement();
  pointerDownPos = null;
  onPointerLeave();
  resetConfirmation.value = true;
};

const cancelReset = () => {
  resetConfirmation.value = false;
};

const confirmReset = () => {
  if (!resetConfirmation.value) return;
  resetConfirmation.value = false;
  resetRoomContents();
  persistRoomLayout();
  if (!playerAvailable.value) resetPlayerAtDoor();
};

const exportLayoutJson = () => {
  const payload = {
    room: currentRoomKey.value,
    dimensions_m: currentRoomConfig.value,
    total_crates: crates.value.length,
    items: crates.value,
    total_evaporators: evaporators.value.length,
    evaporator_dimensions_m: getEvaporatorSpec(DEFAULT_EVAPORATOR_TYPE),
    evaporator_specs_m: EVAPORATOR_SPECS,
    evaporators: evaporators.value
  };
  console.log('Data Layout ABF:', JSON.stringify(payload, null, 2));
  alert(`Data ${crates.value.length} keranjang dan ${evaporators.value.length} evaporator berhasil di-export ke Console (F12).`);
};

const animate = (time = performance.now()) => {
  animationFrameId = requestAnimationFrame(animate);
  const deltaSeconds = lastFrameTime ? Math.min((time - lastFrameTime) / 1000, 0.05) : 0;
  lastFrameTime = time;
  const previousCameraPosition = camera.position.clone();
  const viewChanged = controls.update();

  if (step.value === 'INTERIOR') {
    let moved = false;
    const room = currentRoomConfig.value;
    if (playerAvailable.value) {
      const direction = camera.getWorldDirection(new THREE.Vector3());
      const walk = walkAdult(
        avatar.root.position, avatar.root.rotation.y, playerFacing, sideways.value,
        direction, pressedKeys, deltaSeconds, room, cameraObstacles.value
      );
      avatar.root.position.copy(walk.position);
      avatar.root.rotation.y = walk.yaw;
      playerFacing = walk.facing;
      if (walk.blocked && !walk.moved) navigationFeedback.value = 'Jalur terhalang. Coba berjalan menyamping (E).';
      else if (walk.moved || navigationFeedback.value.startsWith('Jalur terhalang')) navigationFeedback.value = '';
      animateAdult(avatar, time, walk.moved, sideways.value);
      avatar.root.updateMatrixWorld(true);

      if (viewMode.value === 'FPP') {
        setFirstPersonView(camera, controls.target, avatar.root.position, direction);
        moved = walk.moved;
      } else {
        const focus = thirdPersonTarget(avatar.root.position, direction, room);
        const focusShift = focus.clone().sub(controls.target);
        camera.position.add(focusShift);
        controls.target.copy(focus);
        const constrained = constrainThirdPersonCamera(
          camera, controls.target, room, cameraObstacles.value, previousCameraPosition
        );
        moved = walk.moved || constrained || focusShift.lengthSq() > 1e-9;
      }
    } else {
      moved = moveInteriorCamera(camera, controls.target, room, pressedKeys, deltaSeconds,
        cameraObstacles.value, previousCameraPosition);
    }
    if (viewChanged || moved) {
      camera.updateMatrixWorld();
      if (lastPointerEvent) onPointerMove(lastPointerEvent);
    }
    repeatBulkAction(time);
  }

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
  if (step.value === 'SELECT_ROOM') frameRoomOverview();
};

onMounted(() => initThree());
onBeforeUnmount(() => {
  cancelAnimationFrame(animationFrameId);
  finishBulkGesture();
  const dom = renderer?.domElement;
  if (dom) {
    dom.removeEventListener('pointermove', onPointerMove);
    dom.removeEventListener('pointerleave', onPointerLeave);
    dom.removeEventListener('pointerdown', onPointerDown, true);
    dom.removeEventListener('pointerup', onPointerUp);
    dom.removeEventListener('pointercancel', onPointerCancel);
    dom.removeEventListener('lostpointercapture', onLostPointerCapture);
  }
  window.removeEventListener('resize', onWindowResize);
  window.removeEventListener('keydown', onKeyDown);
  window.removeEventListener('keyup', onKeyUp);
  window.removeEventListener('blur', onWindowBlur);
  highlightDeleteTarget(null);
  deleteHoverMaterial.dispose();
  if (overviewOutline) overviewOutline.dispose();
  if (overview) disposeRoomGeometry(overview.group);
  disposeRoomGeometry(roomGroup);
  if (mainGrid) disposeRoomGeometry(mainGrid);
  avatar.root.traverse((child) => {
    if (child.isMesh) {
      child.geometry.dispose();
      child.material.dispose();
    }
  });
  controls?.dispose();
  renderer?.dispose();
  renderer?.forceContextLoss();
});
</script>
