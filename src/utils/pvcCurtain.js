import * as THREE from 'three';

const pvcMaterials = [
  new THREE.MeshStandardMaterial({color:0xcbe9ed,transparent:true,opacity:.30,roughness:.32,metalness:.03,depthWrite:false,side:THREE.DoubleSide}),
  new THREE.MeshStandardMaterial({color:0xb7dbe5,transparent:true,opacity:.37,roughness:.30,metalness:.03,depthWrite:false,side:THREE.DoubleSide}),
];
const edgeMaterial = new THREE.MeshStandardMaterial({
  color:0x9bc6d1,transparent:true,opacity:.48,roughness:.4,depthWrite:false,
});
const railMaterial = new THREE.MeshStandardMaterial({color:0x96a8b0,metalness:.65,roughness:.35});

export function createPvcCurtain({id,axis,fixed,start,end,height}) {
  const root = new THREE.Group();
  root.name = 'PVC curtain ' + id;
  const width = end-start;
  const center = (start+end)/2;
  if(axis === 'x') root.position.set(center,0,fixed);
  else {
    root.position.set(fixed,0,center);
    root.rotation.y = -Math.PI/2;
  }
  const rail = new THREE.Mesh(new THREE.BoxGeometry(width+.045,.035,.05),railMaterial);
  rail.position.set(0,height-.018,0);
  root.add(rail);
  const count=Math.max(3,Math.ceil(width/.15)),pitch=width/count;
  const length=height-.085;
  const strips=[];
  for(let i=0;i<count;i++){
    const pivot=new THREE.Group();
    const offset=-width/2+(i+.5)*pitch;
    pivot.position.set(offset,height-.035,0);
    const strip=new THREE.Mesh(new THREE.BoxGeometry(pitch+.015,length,.009),pvcMaterials[i%2]);
    strip.position.y=-length/2;
    strip.renderOrder=2;
    pivot.add(strip);
    // Tepi strip agar plastik transparan mudah dibedakan dari bukaan biasa.
    const edge=new THREE.Mesh(new THREE.BoxGeometry(.006,length,.010),edgeMaterial);
    edge.position.set((pitch+.015)/2,-length/2,.001);
    edge.renderOrder=3;
    pivot.add(edge);
    root.add(pivot);
    strips.push(pivot);
  }
  return {root,strips,width};
}

export function animatePvcCurtains(curtains,playerPosition){
  for(const curtain of curtains){
    const local=curtain.root.worldToLocal(playerPosition.clone());
    const near=Math.abs(local.z)<.65&&Math.abs(local.x)<curtain.width/2+.22;
    for(const strip of curtain.strips){
      const distance=Math.abs(local.x-strip.position.x);
      const push=near?Math.max(0,1-distance/.30)*Math.max(0,1-Math.abs(local.z)/.65):0;
      const angle=push*.52*(local.z<0?-1:1);
      strip.rotation.x=THREE.MathUtils.lerp(strip.rotation.x,angle,.20);
    }
  }
}
