import * as THREE from 'three';
import { CRATE_SPECS, ROOM_SPECS } from '../config/abf.js';
import { getEvaporatorSpec, DEFAULT_EVAPORATOR_TYPE } from '../config/evaporators.js';
import { createFactoryEquipment, createRoomFixtures } from './factoryEquipment.js';
import { createEvaporator } from './evaporatorGeometry.js';
import { evaporatorPlacement, alignMountedEvaporator } from './evaporatorPlacement.js';
import { createPvcCurtain } from './pvcCurtain.js';
import { createColdDoor } from './coldDoor.js';
import { createFactoryCrateLayout, FACTORY_SCOPE } from './factoryCrates.js';
import { FACTORY_WALL_THICKNESS, PRODUCTION_HEIGHT } from './factoryPlan.js';

const wallMaterial = new THREE.MeshStandardMaterial({color:0xe2e7ea,roughness:.62,metalness:.06});
const floorMaterial = new THREE.MeshStandardMaterial({color:0x819299,roughness:.76});
const roomFloorMaterial = new THREE.MeshStandardMaterial({color:0x94a5a9,roughness:.7});
const coldFloorMaterial = new THREE.MeshStandardMaterial({color:0x768793,roughness:.74});
const frameMaterial = new THREE.MeshStandardMaterial({color:0x738b9a,roughness:.5,metalness:.38});
const ceilingMaterial = new THREE.MeshStandardMaterial({color:0xeef1f2,roughness:.7});
const lightMaterial = new THREE.MeshStandardMaterial({color:0xf5fbff,emissive:0xc9e9ff,emissiveIntensity:.5,roughness:.4});
const hatchMaterial = new THREE.MeshStandardMaterial({color:0x8ea8b6,roughness:.38,metalness:.55});

function rectangularMesh(rect,y,thickness,material){
  const mesh=new THREE.Mesh(new THREE.BoxGeometry(rect.maxX-rect.minX,thickness,rect.maxZ-rect.minZ),material);
  mesh.position.set((rect.minX+rect.maxX)/2,y,(rect.minZ+rect.maxZ)/2);
  return mesh;
}
function box(group,w,h,d,x,y,z,mat){
  if(w<=0||h<=0||d<=0)return null;
  const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);mesh.position.set(x,y,z);group.add(mesh);return mesh;
}
function sign(text,height=2.65){
  const canvas=document.createElement('canvas');canvas.width=768;canvas.height=120;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#16374a';ctx.fillRect(0,0,768,120);
  ctx.fillStyle='#eef8fb';ctx.font='600 43px system-ui';ctx.textBaseline='middle';ctx.textAlign='center';
  const measured=ctx.measureText(text).width;
  if(measured>720)ctx.font=`600 ${Math.floor(43*720/measured)}px system-ui`;
  ctx.fillText(text,384,60);
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;
  const sprite=new THREE.Sprite(new THREE.SpriteMaterial({map:texture,transparent:false}));
  sprite.scale.set(Math.min(2.5,Math.max(1.0,text.length*.080)),.34,1);sprite.position.y=height;
  return sprite;
}

function addColdLayout(group,area,obstacles,crateLayout){
  const spec=ROOM_SPECS[area.abfKey];
  const layout=crateLayout.scopes.get(area.abfKey);
  const cold=new THREE.Group();cold.position.set((area.minX+area.maxX)/2,0,(area.minZ+area.maxZ)/2);cold.rotation.y=area.yaw;
  group.add(cold);
  let units=layout.evaporators;
  if(units===null){
    const start=evaporatorPlacement({x:0,z:-spec.l/2},{x:0,z:-1},spec,getEvaporatorSpec(DEFAULT_EVAPORATOR_TYPE),[],layout.items,CRATE_SPECS);
    units=start?.valid?[{id:1,type:DEFAULT_EVAPORATOR_TYPE,position:{x:start.x,y:start.y,z:start.z},rotation_y_deg:start.rotationY}]:[];
  }
  layout.evaporators=units.map(unit=>alignMountedEvaporator(unit,spec));
  for(const storedUnit of layout.evaporators){
    const unit=alignMountedEvaporator(storedUnit,spec);
    const unitSpec=getEvaporatorSpec(unit.type);
    const mesh=createEvaporator(unitSpec);
    mesh.position.set(unit.position.x,unit.position.y,unit.position.z);
    mesh.rotation.y=THREE.MathUtils.degToRad(unit.rotation_y_deg);
    cold.add(mesh);
  }
  cold.updateWorldMatrix(true,true);
  for(const child of cold.children)obstacles.push(new THREE.Box3().setFromObject(child));
}

export function createFactoryScene(plan){
  const group=new THREE.Group(),ceilings=new THREE.Group(),labels=new THREE.Group();
  const staticObstacles=[],curtains=[],doors=[],floorMeshes=[];
  const crateLayout=createFactoryCrateLayout(plan);
  group.add(ceilings,labels,crateLayout.group);

  for(const area of plan.floorAreas){
    const floor=rectangularMesh(area,-.065,.13,floorMaterial);floor.receiveShadow=true;group.add(floor);floorMeshes.push(floor);
  }
  for(const area of plan.roofAreas){
    const roof=rectangularMesh(area,PRODUCTION_HEIGHT+.06,.12,ceilingMaterial);ceilings.add(roof);
  }
  for(const room of plan.rooms){
    const floor=rectangularMesh(room,.003,.006,room.abfKey?coldFloorMaterial:roomFloorMaterial);floor.receiveShadow=true;group.add(floor);floorMeshes.push(floor);
    if(room.abfKey){
      const roof=rectangularMesh(room,room.height+.05,.10,ceilingMaterial);ceilings.add(roof);
    }
    const cx=(room.minX+room.maxX)/2,cz=(room.minZ+room.maxZ)/2;
    const label=sign(room.label,room.height-.28);
    label.position.x=cx;label.position.z=cz;labels.add(label);
    const w=room.maxX-room.minX,d=room.maxZ-room.minZ;
    const lights=Math.max(1,Math.ceil(d/3.2));
    for(let i=0;i<lights;i++){
      const z=room.minZ+(i+.5)*d/lights;
      box(ceilings,Math.min(w*.65,1.65),.045,.22,cx,room.height-.055,z,lightMaterial);
    }
  }
  // Dinding fisik dan header di atas pintu, dengan bukaan asli pada jalur manusia.
  for(const wall of plan.wallSegments){
    const length=wall.end-wall.start,height=wall.height-wall.base,mid=(wall.start+wall.end)/2;
    const fixed=wall.fixed+wall.offset,y=(wall.base+wall.height)/2;
    const mesh=wall.axis==='x'?
      box(group,length,height,FACTORY_WALL_THICKNESS,mid,y,fixed,wallMaterial):
      box(group,FACTORY_WALL_THICKNESS,height,length,fixed,y,mid,wallMaterial);
    mesh.updateMatrixWorld();staticObstacles.push(new THREE.Box3().setFromObject(mesh));
  }
  // Jamb dan lintel abu-abu untuk bukaan transfer dan pintu akses manusia.
  for(const opening of plan.openings){
    const {axis,fixed,start,end,height,basket}=opening;
    const mat=basket?hatchMaterial:frameMaterial;
    const mid=(start+end)/2,width=end-start;
    if(axis==='x'){
      box(group,width+.06,.035,.15,mid,height-.015,fixed,mat);
      for(const x of [start-.018,end+.018])box(group,.035,height,.15,x,height/2,fixed,mat);
      if(basket)box(group,width,.035,.30,mid,.018,fixed,mat);
    }else{
      box(group,.15,.035,width+.06,fixed,height-.015,mid,mat);
      for(const z of [start-.018,end+.018])box(group,.15,height,.035,fixed,height/2,z,mat);
      if(basket)box(group,.30,.035,width,fixed,.018,mid,mat);
    }
    if(!basket){
      const curtain=createPvcCurtain(opening);
      group.add(curtain.root);
      curtains.push(curtain);
      if(opening.id.startsWith('pintu-abf-')){
        const front=opening.id==='pintu-abf-1'?-1:1;
        const door=createColdDoor({
          id:opening.id,centerX:opening.center,z:opening.fixed+front*.055,
          width,height,yaw:front===-1?Math.PI:0,
        });
        group.add(door.root);doors.push(door);staticObstacles.push(door.box);
      }
    }
  }
  // Area sela bergaris di antara ABF atas.
  for(const room of plan.rooms){
    if(room.abfKey) {
      addColdLayout(group,room,staticObstacles,crateLayout);
      continue;
    }
    const fixtures=createRoomFixtures(room,CRATE_SPECS.RABBIT_2003);
    group.add(fixtures);fixtures.updateWorldMatrix(true,true);
    const seeds=[];
    fixtures.traverse(child=>{if(child.userData.seedCrate)seeds.push(child);});
    for(const seed of seeds){
      if(crateLayout.seedOutside){
        const position=seed.getWorldPosition(new THREE.Vector3());
        const quaternion=seed.getWorldQuaternion(new THREE.Quaternion());
        const yaw=new THREE.Euler().setFromQuaternion(quaternion,'YXZ').y;
        const rotationY=(Math.round(THREE.MathUtils.radToDeg(yaw)/90)*90+360)%360;
        const spec=CRATE_SPECS[seed.userData.seedCrate.type];
        crateLayout.place({x:position.x,y:position.y,z:position.z,topY:position.y+spec.t,rotationY,scope:FACTORY_SCOPE},
          seed.userData.seedCrate.type,seed.userData.seedCrate.color,false);
      }
      seed.removeFromParent();
    }
    for(const child of fixtures.children)if(!child.userData.walkable){
      const bounds=new THREE.Box3().setFromObject(child);if(!bounds.isEmpty())staticObstacles.push(bounds);
    }
  }
  for(const item of plan.equipment){
    const equipment=createFactoryEquipment(item);
    if(!equipment)continue;
    group.add(equipment);equipment.updateWorldMatrix(true,true);
    const bounds=new THREE.Box3().setFromObject(equipment);
    staticObstacles.push(bounds);
    const label=sign(item.label,Math.min(PRODUCTION_HEIGHT-.2,bounds.max.y+.22));
    label.scale.multiplyScalar(.60);
    label.position.x=(item.minX+item.maxX)/2;
    label.position.z=(item.minZ+item.maxZ)/2;
    labels.add(label);
  }
  if(crateLayout.seedOutside)crateLayout.persist(FACTORY_SCOPE);
  group.updateMatrixWorld(true);
  return {group,ceilings,labels,staticObstacles,curtains,doors,floorMeshes,crateLayout,
    get obstacles(){return [...staticObstacles,...crateLayout.boxes];}};

}
