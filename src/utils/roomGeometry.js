import * as THREE from 'three';
import { createColdDoor } from './coldDoor.js';
import { createPvcCurtain } from './pvcCurtain.js';
import { getDoorLayout } from './roomLayout.js';

export function createRoomModel(spec, overview = false) {
  const group = new THREE.Group();
  const wallMeshes = [];

  const { p: width, l: depth, t: height } = spec;
  const wallThick = 0.12;

  const panelMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.4,
    metalness: 0.1,
    side: THREE.DoubleSide
  });

  // Lantai ruangan (target raycast utama untuk penempatan awal)
  const floorMesh = new THREE.Mesh(
    new THREE.BoxGeometry(width, wallThick, depth),
    new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.7 })
  );
  floorMesh.position.y = -wallThick / 2;
  floorMesh.receiveShadow = true;
  floorMesh.name = 'ABF_FLOOR';
  group.add(floorMesh);

  // Grid tipis di dalam lantai ruangan agar user mudah melihat skala penempatan
  const innerGrid = new THREE.GridHelper(Math.max(width, depth), 10, 0x94a3b8, 0x475569);
  innerGrid.position.y = 0.002;
  innerGrid.scale.set(width / Math.max(width, depth), 1, depth / Math.max(width, depth));
  group.add(innerGrid);

  // Plafon
  const ceilingMesh = new THREE.Mesh(
    new THREE.BoxGeometry(width + wallThick * 2, wallThick, depth + wallThick * 2),
    panelMat
  );
  ceilingMesh.position.y = height + wallThick / 2;
  group.add(ceilingMesh);

  // 4 Dinding Bervolume
  const createWall = (w, h, d, x, y, z, normalDir) => {
    const mat = panelMat.clone();
    mat.transparent = !overview;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y, z);
    mesh.userData.normal = normalDir;
    group.add(mesh);
    wallMeshes.push(mesh);
  };

  createWall(width + wallThick * 2, height, wallThick, 0, height / 2, -depth / 2 - wallThick / 2, new THREE.Vector3(0, 0, -1));

  const door = getDoorLayout(spec);
  const frontZ = depth / 2 + wallThick / 2;
  const frontNormal = new THREE.Vector3(0, 0, 1);

  if (spec.door) {
    // Dinding depan dibagi sesuai panjang aktual di kiri dan kanan bukaan pintu.
    createWall(door.leftWall, height, wallThick, -width / 2 + door.leftWall / 2, height / 2, frontZ, frontNormal);
    createWall(door.rightWall, height, wallThick, width / 2 - door.rightWall / 2, height / 2, frontZ, frontNormal);
    createWall(door.width, height - door.height, wallThick, door.centerX, (height + door.height) / 2, frontZ, frontNormal);
  } else {
    createWall(width + wallThick * 2, height, wallThick, 0, height / 2, frontZ, frontNormal);
  }

  // Sambungan sisi depan menutup sudut luar tanpa mengubah ukuran dinding interior.
  const sideDepth = depth + (spec.door ? wallThick : 0);
  const sideZ = (sideDepth - depth) / 2;
  createWall(wallThick, height, sideDepth, -width / 2 - wallThick / 2, height / 2, sideZ, new THREE.Vector3(-1, 0, 0));
  createWall(wallThick, height, sideDepth, width / 2 + wallThick / 2, height / 2, sideZ, new THREE.Vector3(1, 0, 0));

  // Daun pintu insulasi ABF dengan engsel dan handel.
  const coldDoor = createColdDoor({
    id: spec.name, centerX: door.centerX, z: frontZ + 0.03, width: door.width, height: door.height,
  });
  group.add(coldDoor.root);

  if (!overview) {
    const curtain = createPvcCurtain({
      id: spec.name, axis: 'x', fixed: depth / 2 - 0.045,
      start: door.centerX - door.width / 2, end: door.centerX + door.width / 2, height: door.height,
    });
    group.add(curtain.root);
    const innerLight = new THREE.PointLight(0xffffff, 1.2, 8);
    innerLight.position.set(0, height - 0.15, 0);
    group.add(innerLight);
  }

  return { group, floorMesh, ceilingMesh, wallMeshes };
}

export function disposeRoomGeometry(group) {
  const geometries = new Set();
  const materials = new Set();
  const textures = new Set();
  group.traverse((object) => {
    if (object.geometry) geometries.add(object.geometry);
    const objectMaterials = Array.isArray(object.material) ? object.material : [object.material];
    objectMaterials.filter(Boolean).forEach((material) => {
      materials.add(material);
      if (material.map) textures.add(material.map);
    });
  });
  geometries.forEach((geometry) => geometry.dispose());
  materials.forEach((material) => material.dispose());
  textures.forEach((texture) => texture.dispose());
}
