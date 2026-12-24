import * as THREE from 'three';
import { playerIntersectsObstacle } from './adultPlayer.js';

const panelMaterial = new THREE.MeshStandardMaterial({ color: 0xf1f1e9, roughness: .52, metalness: .05 });
const gasketMaterial = new THREE.MeshStandardMaterial({ color: 0x46525a, roughness: .73 });
const metalMaterial = new THREE.MeshStandardMaterial({ color: 0x86949b, roughness: .34, metalness: .7 });
const handleMaterial = new THREE.MeshStandardMaterial({ color: 0x242d32, roughness: .48, metalness: .4 });

function block(group,w,h,d,x,y,z,material){
  const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material);
  mesh.position.set(x,y,z);group.add(mesh);return mesh;
}

export function createColdDoor({id,centerX,z,width,height,yaw=0}){
  const root=new THREE.Group();root.name=id;root.position.set(centerX,0,z);root.rotation.y=yaw;
  // Engsel kanan dilihat dari luar; daun pintu membuka ke luar ABF.
  const pivot=new THREE.Group();pivot.position.x=width/2;root.add(pivot);
  const center=-width/2;
  block(pivot,width+.018,height-.018,.085,center,(height-.018)/2,0,panelMaterial);
  for(const x of [-width,0])block(pivot,.025,height-.018,.092,x,(height-.018)/2,0,gasketMaterial);
  for(const y of [.012,height-.018])block(pivot,width+.015,.024,.092,center,y,0,gasketMaterial);
  for(const y of [.30,height-.30]){
    block(pivot,.22,.065,.035,-.082,y,.068,metalMaterial);
    block(pivot,.055,.11,.045,.012,y,.077,handleMaterial);
    block(pivot,.045,.065,.03,.035,y,.067,metalMaterial);
  }
  // Handel tuas dan latch pengunci di sisi kiri.
  block(pivot,.19,.042,.040,-width+.13,height*.52,.080,handleMaterial);
  block(pivot,.05,.09,.035,-width+.065,height*.52,.062,metalMaterial);
  block(pivot,.055,.085,.032,-width-.024,height*.52,.065,metalMaterial);
  // Gagang kedua sisi agar dapat dioperasikan dari dalam ruangan.
  block(pivot,.14,.035,.04,-width+.13,height*.52,-.077,handleMaterial);
  root.updateWorldMatrix(true,true);
  return {id,root,pivot,box:new THREE.Box3().setFromObject(pivot),open:false,blocked:false};
}

export function boxesOverlap(a,b,epsilon=.002){
  return a.min.x<b.max.x-epsilon&&a.max.x>b.min.x+epsilon&&
    a.min.y<b.max.y-epsilon&&a.max.y>b.min.y+epsilon&&
    a.min.z<b.max.z-epsilon&&a.max.z>b.min.z+epsilon;
}

export function animateColdDoors(doors,seconds,playerPosition,playerYaw,crateBoxes){
  let moved=false;
  for(const door of doors){
    const desired=door.open?Math.PI/2:0;
    const previous=door.pivot.rotation.y;
    if(Math.abs(previous-desired)<1e-5){door.blocked=false;continue;}
    const step=Math.min(Math.abs(desired-previous),seconds*2.6);
    door.pivot.rotation.y=previous+Math.sign(desired-previous)*step;
    door.pivot.updateWorldMatrix(true,true);
    const bounds=new THREE.Box3().setFromObject(door.pivot);
    if(playerIntersectsObstacle(playerPosition,playerYaw,bounds)||crateBoxes.some(box=>boxesOverlap(box,bounds))){
      door.pivot.rotation.y=previous;
      door.pivot.updateWorldMatrix(true,true);
      door.blocked=true;
      continue;
    }
    door.box.copy(bounds);
    door.blocked=false;
    moved=moved||step>0;
  }
  return moved;
}
