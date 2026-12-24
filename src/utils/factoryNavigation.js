import { Vector3 } from 'three';
import { PLAYER_SIZE, canStand } from './adultPlayer.js';

export function canStandInFactory(position,yaw,plan,obstacles){
  if(!canStand(position,yaw,plan.world,obstacles)) return false;
  const c=Math.cos(yaw),s=Math.sin(yaw);
  // Empat sudut badan harus menyentuh lantai yang dapat dilalui.
  for(const dx of [-PLAYER_SIZE.width/2,PLAYER_SIZE.width/2]){
    for(const dz of [-PLAYER_SIZE.depth/2,PLAYER_SIZE.depth/2]){
      const x=position.x+dx*c+dz*s,z=position.z-dx*s+dz*c;
      if(!plan.floorAreas.some(r=>x>=r.minX-.001&&x<=r.maxX+.001&&z>=r.minZ-.001&&z<=r.maxZ+.001))return false;
    }
  }
  return true;
}

export function findAreaSpawn(area,plan,obstacles){
  const cx=(area.minX+area.maxX)/2,cz=(area.minZ+area.maxZ)/2;
  const candidates=[new Vector3(cx,0,cz)];
  // Cari titik terdekat pusat area yang cukup untuk ukuran tubuh aktual.
  for(let x=area.minX+.16;x<area.maxX-.15;x+=.14){
    for(let z=area.minZ+.16;z<area.maxZ-.15;z+=.14)candidates.push(new Vector3(x,0,z));
  }
  candidates.sort((a,b)=>(a.x-cx)**2+(a.z-cz)**2-((b.x-cx)**2+(b.z-cz)**2));
  for(const yaw of [Math.PI,0,Math.PI/2,-Math.PI/2]){
    for(const p of candidates){
      if(canStandInFactory(p,yaw,plan,obstacles))return {position:p,yaw,facing:yaw,sideways:false};
    }
  }
  return null;
}
