import * as THREE from 'three';
import { CRATE_SPECS, ROOM_SPECS } from '../config/abf.js';
import { loadRoomLayout, saveRoomLayout } from './layoutStorage.js';
import { createVentilatedCrate } from './crateGeometry.js';
import { crateFootprint, footprintsOverlap, floorPlacement, stackPlacement, sameStackPosition, removeCrateAndReflow } from './cratePlacement.js';
import { playerIntersectsObstacle } from './adultPlayer.js';
import { areaAtPosition, FACTORY_WALL_THICKNESS } from './factoryPlan.js';
import { boxesOverlap } from './coldDoor.js';

export const FACTORY_SCOPE='FACTORY';
const round=(value)=>+value.toFixed(3);
const roundWorld=(value)=>+value.toFixed(5);
const center=(area)=>({x:(area.minX+area.maxX)/2,z:(area.minZ+area.maxZ)/2});
const rectContains=(rect,p)=>p.x>=rect.minX-.001&&p.x<=rect.maxX+.001&&p.z>=rect.minZ-.001&&p.z<=rect.maxZ+.001;

export function localCrateToWorld(crate,area){
  const c=center(area),flip=area.yaw===Math.PI?-1:1;
  return {...crate,scope:area.abfKey,position:{x:roundWorld(c.x+crate.position.x*flip),y:crate.position.y,z:roundWorld(c.z+crate.position.z*flip)},
    rotation_y_deg:(crate.rotation_y_deg+(flip===-1?180:0))%360};
}
export function worldCrateToLocal(crate,area){
  const {scope,...rest}=crate;
  if(!area)return rest;
  const c=center(area),flip=area.yaw===Math.PI?-1:1;
  return {...rest,position:{x:round((crate.position.x-c.x)*flip),y:crate.position.y,z:round((crate.position.z-c.z)*flip)},
    rotation_y_deg:(crate.rotation_y_deg+(flip===-1?180:0))%360};
}

function topOfStack(items,crate){
  return items.filter(c=>c.scope===crate.scope&&sameStackPosition(c.position,crate.position))
    .reduce((top,c)=>c.topY>top.topY?c:top,crate);
}

function placementBox(placement,spec){
  const footprint=crateFootprint(spec,placement.rotationY);
  return new THREE.Box3(
    new THREE.Vector3(placement.x-footprint.width/2,placement.y,placement.z-footprint.depth/2),
    new THREE.Vector3(placement.x+footprint.width/2,placement.topY,placement.z+footprint.depth/2)
  );
}

function validate(placement,spec,items,obstacles,player){
  if(!placement.valid)return {...placement,reason:'Batas tinggi atau luas ruangan tercapai.'};
  const bounds=placementBox(placement,spec);
  if(obstacles.some(obstacle=>boxesOverlap(bounds,obstacle)))return {...placement,valid:false,reason:'Posisi bertabrakan dengan dinding, pintu, atau peralatan.'};
  if(player&&playerIntersectsObstacle(player.position,player.yaw,bounds))return {...placement,valid:false,reason:'Area ini ditempati orang.'};
  if(items.some(crate=>{
    if(crate.scope===placement.scope&&sameStackPosition(crate.position,placement))return false;
    return boxesOverlap(bounds,placementBox({x:crate.position.x,y:crate.position.y,z:crate.position.z,topY:crate.topY,rotationY:crate.rotation_y_deg},CRATE_SPECS[crate.type]));
  }))return {...placement,valid:false,reason:'Posisi bertabrakan dengan keranjang lain.'};
  return placement;
}

export function factoryCratePlacement(plan,items,point,targetCrate,spec,rotation,obstacles,player){
  if(targetCrate){
    const stack=topOfStack(items,targetCrate);
    const height=stack.scope===FACTORY_SCOPE?(areaAtPosition(plan,stack.position)?.height??plan.world.t):ROOM_SPECS[stack.scope].t;
    return validate({...stackPlacement(stack,spec,height),scope:stack.scope},spec,items,obstacles,player);
  }
  if(!point)return null;
  const area=areaAtPosition(plan,point);
  const region=area??plan.floorAreas.find(r=>rectContains(r,point));
  if(!region)return null;
  const scope=area?.abfKey??FACTORY_SCOPE;
  const c=center(region);
  const inset=area&&!area.abfKey&&plan.rooms.includes(area)?FACTORY_WALL_THICKNESS:0;
  const dimensions={p:region.maxX-region.minX-inset,l:region.maxZ-region.minZ-inset,t:region.height??plan.world.t};
  const bases=items.filter(item=>item.scope===scope&&item.position.y===0);
  const neighbors=bases.map(crate=>({position:{x:crate.position.x-c.x,z:crate.position.z-c.z},footprint:crateFootprint(CRATE_SPECS[crate.type],crate.rotation_y_deg)}));
  const local=floorPlacement({x:point.x-c.x,z:point.z-c.z},dimensions,spec,rotation,neighbors);
  const placement={...local,x:roundWorld(local.x+c.x),z:roundWorld(local.z+c.z),scope};
  const footprint=crateFootprint(spec,rotation);
  const overlapping=bases.filter(crate=>footprintsOverlap(placement,footprint,crate.position,crateFootprint(CRATE_SPECS[crate.type],crate.rotation_y_deg)));
  if(overlapping.length){
    const distance=crate=>Math.hypot(crate.position.x-placement.x,crate.position.z-placement.z);
    const nearest=overlapping.reduce((a,b)=>distance(b)<distance(a)?b:a);
    return factoryCratePlacement(plan,items,null,nearest,spec,rotation,obstacles,player);
  }
  return validate(placement,spec,items,obstacles,player);
}

export function createFactoryCrateLayout(plan,storage){
  const group=new THREE.Group(),scopes=new Map(),meshes=new Map();
  let items=[],boxes=[];
  const outside=loadRoomLayout(FACTORY_SCOPE,CRATE_SPECS,storage);
  scopes.set(FACTORY_SCOPE,{...outside,evaporators:[]});
  for(const crate of outside.items)items.push({...crate,scope:FACTORY_SCOPE});
  for(const area of plan.rooms.filter(r=>r.abfKey)){
    const stored=loadRoomLayout(area.abfKey,CRATE_SPECS,storage);
    scopes.set(area.abfKey,{...stored,area});
    for(const crate of stored.items)items.push(localCrateToWorld(crate,area));
  }

  function key(item){return item.scope+':'+item.id;}
  function addMesh(item){
    const mesh=createVentilatedCrate(item.type,CRATE_SPECS[item.type],item.color);
    mesh.position.set(item.position.x,item.position.y,item.position.z);
    mesh.rotation.y=THREE.MathUtils.degToRad(item.rotation_y_deg);
    mesh.userData.crateData=item;
    group.add(mesh);mesh.updateWorldMatrix(true,true);meshes.set(key(item),mesh);
    return mesh;
  }
  function refreshBoxes(){
    boxes=items.map(item=>placementBox({x:item.position.x,y:item.position.y,z:item.position.z,topY:item.topY,rotationY:item.rotation_y_deg},CRATE_SPECS[item.type]));
  }
  function persist(scope){
    const state=scopes.get(scope);
    return saveRoomLayout(scope,items.filter(item=>item.scope===scope).map(item=>worldCrateToLocal(item,state.area)),
      state.nextId,storage,state.evaporators??[]);
  }
  function place(placement,type,color,save=true){
    const state=scopes.get(placement.scope);
    const item={id:state.nextId++,scope:placement.scope,type,color,rotation_y_deg:placement.rotationY,
      layer:items.filter(c=>c.scope===placement.scope&&sameStackPosition(c.position,placement)).length+1,
      position:{x:roundWorld(placement.x),y:round(placement.y),z:roundWorld(placement.z)},topY:round(placement.topY)};
    items.push(item);addMesh(item);refreshBoxes();
    return save?persist(item.scope):true;
  }
  function remove(item){
    const state=scopes.get(item.scope);
    if(!state)return false;
    const mesh=meshes.get(key(item));
    if(!mesh)return false;
    group.remove(mesh);meshes.delete(key(item));
    const remaining=removeCrateAndReflow(items.filter(c=>c.scope===item.scope),item.id,CRATE_SPECS);
    items=[...items.filter(c=>c.scope!==item.scope),...remaining];
    for(const crate of remaining){
      const target=meshes.get(key(crate));target.userData.crateData=crate;
      target.position.set(crate.position.x,crate.position.y,crate.position.z);target.updateWorldMatrix(true,true);
    }
    refreshBoxes();
    return persist(item.scope);
  }
  for(const item of items)addMesh(item);
  refreshBoxes();
  return {group,scopes,place,remove,persist,get items(){return items;},get boxes(){return boxes;},seedOutside:!outside.saved};
}
