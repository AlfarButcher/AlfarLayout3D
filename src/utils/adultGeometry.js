import * as THREE from 'three';

export function createAdultAvatar() {
  const root = new THREE.Group();
  const jacket = new THREE.MeshStandardMaterial({ color: 0xf1f3f3, roughness: 0.82 });
  const trim = new THREE.MeshStandardMaterial({ color: 0xb8c7ca, roughness: 0.75 });
  const ppe = new THREE.MeshStandardMaterial({ color: 0x9ed5e5, roughness: 0.87 });
  const gloves = new THREE.MeshStandardMaterial({ color: 0xd6e2e6, roughness: 0.7 });
  const trousers = new THREE.MeshStandardMaterial({ color: 0x263342, roughness: 0.85 });
  const boots = new THREE.MeshStandardMaterial({ color: 0x151b23, roughness: 0.85 });
  const skin = new THREE.MeshStandardMaterial({ color: 0xc58c64, roughness: 0.8 });
  const hair = new THREE.MeshStandardMaterial({ color: 0x302720, roughness: 0.9 });

  function addMesh(parent, geometry, material, x, y, z, scale = [1, 1, 1]) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.scale.set(...scale);
    mesh.castShadow = true;
    parent.add(mesh);
    return mesh;
  }

  const sphere = new THREE.SphereGeometry(1, 16, 12);
  const capsule = (radius, length) => new THREE.CapsuleGeometry(radius, length, 6, 12);
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);

  // Jas lab putih berlengan panjang, dengan kerah, kancing dan saku.
  addMesh(root, new THREE.CylinderGeometry(0.19, 0.145, 0.43, 16), jacket, 0, 1.155, 0, [1, 1, 0.68]);
  addMesh(root, sphere, jacket, 0, 1.34, 0, [0.19, 0.075, 0.13]);
  addMesh(root, sphere, trousers, 0, 0.88, 0, [0.155, 0.13, 0.113]);
  addMesh(root, new THREE.CylinderGeometry(.145,.17,.20,16),jacket,0,.84,0,[1,1,.72]);
  addMesh(root, box(.008,.50,.007),trim,0,1.08,.115);
  addMesh(root, box(.075,.09,.009),jacket,-.092,1.23,.126);
  addMesh(root, box(.075,.012,.012),trim,-.092,1.275,.13);
  for(const side of [-1,1]){
    const lapel=addMesh(root,box(.033,.145,.012),trim,side*.038,1.34,.115);
    lapel.rotation.z=side*.28;
    addMesh(root,box(.08,.10,.006),jacket,side*.085,.94,.114);
    addMesh(root,box(.08,.008,.010),trim,side*.085,.985,.119);
  }
  for(let y=.93;y<1.29;y+=.085)addMesh(root,sphere,trim,0,y,.123,[.006,.006,.004]);

  addMesh(root, new THREE.CylinderGeometry(0.043, 0.05, 0.075, 12), skin, 0, 1.445, 0);
  addMesh(root, sphere, skin, 0, 1.575, 0.012, [0.083, 0.115, 0.086]);
  // Haircap menutup seluruh rambut; masker menutup hidung dan mulut.
  addMesh(root, new THREE.SphereGeometry(1,16,10,0,Math.PI*2,0,Math.PI/2),ppe,0,1.596,.002,[.094,.104,.098]);
  addMesh(root,new THREE.CylinderGeometry(.091,.091,.017,16),ppe,0,1.598,.002,[1,1,1.04]);
  addMesh(root,sphere,ppe,0,1.548,.092,[.069,.044,.025]);
  for(const side of [-1,1]){
    addMesh(root,box(.006,.009,.09),gloves,side*.078,1.555,.049);
  }
  for(let y=1.53;y<=1.57;y+=.018)addMesh(root,box(.080,.003,.006),gloves,0,y,.116);
  for (const side of [-1, 1]) {
    addMesh(root, sphere, hair, side * 0.033, 1.595, 0.092, [0.006, 0.006, 0.003]);
  }

  const legs = [];
  const arms = [];
  for (const side of [-1, 1]) {
    const leg = new THREE.Group();
    leg.position.set(side * 0.094, 0.86, 0);
    addMesh(leg, capsule(0.074, 0.25), trousers, 0, -0.20, 0);
    addMesh(leg, capsule(0.058, 0.27), trousers, 0, -0.56, 0);
    addMesh(leg, box(0.115, 0.13, 0.26), boots, 0, -0.795, 0.02);
    root.add(leg);
    legs.push(leg);

    const arm = new THREE.Group();
    arm.position.set(side * 0.20, 1.335, 0);
    addMesh(arm, capsule(0.05, 0.19), jacket, 0, -0.12, 0);
    addMesh(arm, capsule(0.043, 0.15), jacket, 0, -0.34, 0.012);
    addMesh(arm, sphere, gloves, 0, -0.465, 0.015, [0.04, 0.055, 0.035]);
    root.add(arm);
    arms.push(arm);
  }

  return { root, legs, arms };
}

export function animateAdult(avatar, time, moving, sideways) {
  const swing = moving ? Math.sin(time * (sideways ? 0.009 : 0.012)) : 0;
  avatar.legs.forEach((leg, i) => {
    const sign = i === 0 ? 1 : -1;
    leg.rotation.x = THREE.MathUtils.lerp(leg.rotation.x, sideways ? 0 : swing * sign * 0.18, 0.22);
    leg.rotation.z = THREE.MathUtils.lerp(leg.rotation.z, sideways ? swing * sign * 0.13 : 0, 0.22);
    avatar.arms[i].rotation.x = THREE.MathUtils.lerp(avatar.arms[i].rotation.x, sideways ? 0 : -swing * sign * 0.12, 0.22);
  });
}
