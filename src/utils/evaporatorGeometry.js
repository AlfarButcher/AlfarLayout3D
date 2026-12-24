import * as THREE from 'three';

const templates = new Map();

function buildEvaporator(spec, ghost) {
  const { p: width, l: depth, t: height, fans = 4 } = spec;
  const group = new THREE.Group();
  const material = (color, roughness = 0.55, metalness = 0) => new THREE.MeshStandardMaterial({
    color, roughness, metalness,
    transparent: ghost,
    opacity: ghost ? 0.48 : 1,
    depthWrite: !ghost,
  });

  const housing = material(0xe4e7ea, 0.46, 0.18);
  const dark = material(0x11151c, 0.65, 0.15);
  const blade = material(0x323943, 0.42, 0.15);
  const grill = material(0x20252c, 0.5, 0.45);
  const steel = material(0xadb5bd, 0.32, 0.7);

  function box(parent, w, h, d, x, y, z, mat) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  }

  const bodyBottom = 0.035;
  const bodyTop = height - 0.035;
  const bodyHeight = bodyTop - bodyBottom;
  const front = depth / 2 - 0.053;

  // Kabinet putih, sambungan panel, dan gantungan plafon.
  box(group, width, bodyHeight, depth - 0.053, 0, bodyBottom + bodyHeight / 2, -0.053 / 2, housing);
  box(group, width - 0.025, 0.016, 0.025, 0, bodyBottom + 0.025, front, steel);
  box(group, width - 0.025, 0.012, 0.025, 0, bodyTop - 0.015, front, housing);

  for (const x of [-width * 0.38, width * 0.38]) {
    box(group, 0.07, 0.035, 0.11, x, height - 0.0175, -depth / 4, steel);
    box(group, 0.12, 0.01, 0.18, x, height - 0.005, -depth / 4, steel);
  }

  const radius = Math.min(width / (fans * 2) - 0.027, bodyHeight / 2 - 0.048);
  const fanY = bodyBottom + bodyHeight / 2;

  for (let index = 0; index < fans; index += 1) {
    const fan = new THREE.Group();
    fan.position.set((index - (fans - 1) / 2) * width / fans, fanY, front);
    group.add(fan);

    // Rumah kipas dan lubang gelap di belakang kisi.
    const recess = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 0.018, 40), dark);
    recess.rotation.x = Math.PI / 2;
    recess.position.z = 0.009;
    fan.add(recess);

    const fanShape = new THREE.Shape();
    fanShape.moveTo(0.035, -0.022);
    fanShape.quadraticCurveTo(radius * 0.8, -radius * 0.38, radius * 0.92, -0.015);
    fanShape.quadraticCurveTo(radius * 0.63, radius * 0.19, 0.035, 0.038);
    fanShape.closePath();

    const bladeGeometry = new THREE.ExtrudeGeometry(fanShape, { depth: 0.006, bevelEnabled: false, curveSegments: 6 });
    for (let bladeIndex = 0; bladeIndex < 5; bladeIndex += 1) {
      const propeller = new THREE.Mesh(bladeGeometry, blade);
      propeller.rotation.z = bladeIndex * Math.PI * 2 / 5;
      propeller.position.z = 0.019;
      fan.add(propeller);
    }

    // Cincin proteksi, kisi konsentris, dan jari-jari logam.
    for (const ratio of [0.28, 0.48, 0.67, 0.84, 1]) {
      const rim = new THREE.Mesh(new THREE.TorusGeometry(radius * ratio, ratio === 1 ? 0.009 : 0.0028, 6, 40), grill);
      rim.position.z = 0.038;
      fan.add(rim);
    }
    for (let spoke = 0; spoke < 4; spoke += 1) {
      const brace = box(fan, radius * 2, 0.004, 0.005, 0, 0, 0.041, grill);
      brace.rotation.z = spoke * Math.PI / 4;
    }

    const hub = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.15, radius * 0.15, 0.012, 20), steel);
    hub.rotation.x = Math.PI / 2;
    hub.position.z = 0.047;
    fan.add(hub);

    for (const x of [-radius, radius]) {
      box(fan, 0.015, 0.016, 0.012, x, 0, 0.011, steel);
    }
  }

  // Pipa drainase kecil berada di bawah kabinet dalam ukuran total unit.
  const drain = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, bodyBottom, 12), steel);
  drain.position.set(width * 0.3, bodyBottom / 2, -depth / 4);
  group.add(drain);
  return group;
}

export function createEvaporator(spec, ghost = false) {
  const key = [spec.p, spec.l, spec.t, spec.fans ?? 4, ghost].join(':');
  if (!templates.has(key)) templates.set(key, buildEvaporator(spec, ghost));
  return templates.get(key).clone(true);
}
