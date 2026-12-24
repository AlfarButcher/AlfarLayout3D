import source from '../config/factorySource.json' with { type: 'json' };
import { getDoorLayout } from './roomLayout.js';

export const PRODUCTION_HEIGHT = 3.2;
export const FACTORY_WALL_THICKNESS = 0.12;
const EPS = 0.00001;

function interpolate(value, anchors) {
  let i = 1;
  while (i < anchors.length - 1 && value > anchors[i][0]) i++;
  const [a, b] = [anchors[i - 1], anchors[i]];
  return a[1] + (value - a[0]) * (b[1] - a[1]) / (b[0] - a[0]);
}

function snap(value) {
  return +value.toFixed(4);
}

export function createFactoryPlan(roomSpecs) {
  const abf1 = roomSpecs.ABF1, abf2 = roomSpecs.ABF2, abf3 = roomSpecs.ABF3;
  const rearExtension = abf2.l - abf3.l;
  // Penyesuaian per bagian denah: ABF 1 dan ABF 3 menjadi jangkar ukuran riil.
  // Koordinat denah berurutan dari kiri ke kanan dan atas ke bawah.
  const abf2X = Math.max(abf1.p + 0.55, abf2.p);
  const abf3X = abf2X + 1.55;
  const anchorsX = [[0,0],[196.2,abf1.p],[234,abf2X],[310.9,abf3X],[450.6,abf3X+abf3.p],[479.4,abf3X+abf3.p+0.68]];
  const packingNorth = abf3.l + 2.34;
  const abf1North = packingNorth + (1008 - 355) * 0.018;
  const abf1South = abf1North + abf1.l;
  const anchorsZ = [[8,-2.2],[30,-1.8],[110,0],[225,abf3.l],[355,packingNorth],[1008,abf1North],[1290,abf1South],[1350,abf1South+1.35],[1410,abf1South+2.85]];
  const offsetX = interpolate(479.4,anchorsX) / 2;
  const offsetZ = (interpolate(8,anchorsZ)+interpolate(1410,anchorsZ)) / 2;
  const x = value => snap(interpolate(value,anchorsX)-offsetX);
  const z = value => snap(interpolate(value,anchorsZ)-offsetZ);
  const rectangular = (left, top, right, bottom) => ({
    minX: x(left), maxX: x(right), minZ: z(top), maxZ: z(bottom),
  });
  const abfKeys = {'abf-1':'ABF1','abf-2':'ABF2','abf-3':'ABF3'};

  const rooms = source.filter(e => e.kind === 'room').map(e => {
    const rect = rectangular(e.x,e.y,e.x+e.w,e.y+e.h);
    const abfKey = abfKeys[e.id];
    if (abfKey) {
      rect.maxX = snap(rect.minX + roomSpecs[abfKey].p);
      if (abfKey === 'ABF2') {
        // Pintu depan ABF 2 dan ABF 3 sejajar. Tambahan kedalaman ke arah belakang.
        rect.maxZ = z(225);
        rect.minZ = snap(rect.maxZ - abf2.l);
      } else {
        rect.maxZ = snap(rect.minZ + roomSpecs[abfKey].l);
      }
    }
    if (e.id === 'cuci-keranjang') {
      rect.minZ = snap(rect.minZ - rearExtension);
      rect.maxZ = snap(rect.maxZ - rearExtension);
    }
    return { id:e.id,label:e.label, ...rect, abfKey, height:abfKey?roomSpecs[abfKey].t:PRODUCTION_HEIGHT, yaw:abfKey==='ABF1'?Math.PI:0 };
  });
  const byId = Object.fromEntries(rooms.map(r=>[r.id,r]));
  const equipment = source.filter(e=>e.kind==='equipment').map(e=>{
    const rect=rectangular(e.x,e.y,e.x+e.w,e.y+e.h);
    // Meja admin tetap di depan ABF 2, dengan jarak dari dinding.
    if(e.id==='admin-packing') rect.minZ=Math.max(rect.minZ,byId['abf-2'].maxZ+0.12);
    if(e.id==='penimbangan-admin-1') rect.minZ=Math.max(rect.minZ,byId['abf-2'].maxZ+0.15);
    return {id:e.id,label:e.label,...rect};
  });

  const edges=[];
  const edge=(axis,fixed,start,end,height=PRODUCTION_HEIGHT,room=null,outward=0)=>{
    if(end-start>EPS) edges.push({axis,fixed:snap(fixed),start:snap(start),end:snap(end),height,room,outward});
  };
  // Satu dinding per garis yang berhimpit. ABF mendapat ketebalan di luar ukuran interior.
  for(const r of rooms){
    const {minX:a,maxX:b,minZ:c,maxZ:d,height}=r;
    edge('x',c,a,b,height,r,-1);edge('x',d,a,b,height,r,1);
    edge('z',a,c,d,height,r,-1);edge('z',b,c,d,height,r,1);
  }
  for(const e of source.filter(e=>e.kind==='wall')){
    if(e.vertical) edge('z',x(e.x),z(e.y),z(e.y+e.h));
    else if(e.y===110 && e.x===0){
      // Dinding lama di garis belakang ABF 3 tidak boleh memotong bagian dalam ABF 2.
      edge('x',byId['abf-2'].minZ,x(0),x(234));
      edge('x',z(110),x(234),x(e.x+e.w));
    }else edge('x',z(e.y),x(e.x),x(e.x+e.w));
  }
  // Batas luar sisi kanan produksi pada bagian yang tidak ditutup ruang terpisah.
  edge('z',x(450.6),z(225),z(470));
  edge('z',x(479.4),z(470),z(936));
  edge('z',x(471.6),z(936),z(1350));
  edge('x',z(936),x(471.6),x(479.4));
  // Hatched area di antara ABF 2 & ABF 3 merupakan sela di luar ruang produksi.
  edge('x',z(225),x(234),x(310.9));

  const openings=[];
  for(const e of source.filter(e=>e.kind==='door')){
    let axis=e.vertical?'z':'x';
    let fixed=e.vertical?x(e.x+e.w/2):z(e.y+e.h/2);
    let center=e.vertical?z(e.y+e.h/2):x(e.x+e.w/2);
    let width=e.basket?0.68:0.95;
    let height=e.basket?0.62:2.10;
    if(e.id.startsWith('lorong-cuci-keranjang')){
      if(axis==='x') fixed=snap(fixed-rearExtension);
      else center=snap(center-rearExtension);
    }
    const key={'pintu-abf-1':'abf-1','pintu-abf-2':'abf-2','pintu-abf-3':'abf-3'}[e.id];
    if(key){
      const area=byId[key],spec=roomSpecs[area.abfKey],door=getDoorLayout(spec);
      fixed=area.abfKey==='ABF1'?area.minZ:area.maxZ;
      center=(area.minX+area.maxX)/2+(area.abfKey==='ABF1'?-door.centerX:door.centerX);
      width=door.width;height=door.height;
    }
    // Cocokkan bukaan dengan garis dinding terdekat; koordinat sumber dibulatkan.
    const matching=edges.filter(line=>line.axis===axis && center>=line.start-0.10 && center<=line.end+0.10);
    const closest=matching.reduce((best,line)=>!best||Math.abs(line.fixed-fixed)<Math.abs(best.fixed-fixed)?line:best,null);
    if(closest && Math.abs(closest.fixed-fixed)<0.13) fixed=closest.fixed;
    openings.push({id:e.id,axis,fixed:snap(fixed),center:snap(center),start:snap(center-width/2),end:snap(center+width/2),height,basket:!!e.basket});
  }
  const wallSegments=[];
  const groups=new Map();
  for(const line of edges){
    const key=`${line.axis}:${line.fixed}`;
    if(!groups.has(key)) groups.set(key,[]);
    groups.get(key).push(line);
  }
  for(const lines of groups.values()){
    const {axis,fixed}=lines[0];
    const holes=openings.filter(o=>o.axis===axis&&Math.abs(o.fixed-fixed)<EPS);
    const cuts=[...new Set([...lines.flatMap(l=>[l.start,l.end]),...holes.flatMap(h=>[h.start,h.end])])].sort((a,b)=>a-b);
    for(let i=1;i<cuts.length;i++){
      const start=cuts[i-1],end=cuts[i],mid=(start+end)/2;
      const covering=lines.filter(l=>mid>l.start-EPS&&mid<l.end+EPS);
      if(!covering.length||end-start<EPS)continue;
      const hole=holes.find(h=>mid>h.start&&mid<h.end);
      const height=Math.max(...covering.map(l=>l.height));
      const base=hole?hole.height:0;
      if(height<=base+EPS)continue;
      const abf=covering.find(l=>l.room?.abfKey);
      const offset=abf?abf.outward*FACTORY_WALL_THICKNESS/2:0;
      const previous=wallSegments.at(-1);
      if(previous&&previous.axis===axis&&previous.fixed===fixed&&previous.end===start&&previous.base===base&&previous.height===height&&previous.offset===offset)previous.end=end;
      else wallSegments.push({axis,fixed,start,end,base,height,offset});
    }
  }

  // Area sirkulasi utama mengikuti batas luar denah. Ruang tambahan di luar
  // (APD, QC, cuci dan penyimpanan) mendapat permukaan yang terhubung.
  const mainFloorAreas=[
    byId['abf-2'],
    byId['abf-3'],
    rectangular(0,225,450.6,470),
    rectangular(0,470,479.4,936),
    rectangular(0,936,471.6,1350),
    rectangular(450.6,225,479.4,470),
  ];
  const floorAreas=[
    ...mainFloorAreas,
    byId['cuci-keranjang'],
    byId['penyimpanan-keranjang-kering'],
    {minX:x(234),maxX:x(310.9),minZ:Math.min(byId['cuci-keranjang'].minZ,z(30)),maxZ:z(110)},
    rectangular(0,1350,471.6,1410),
  ];
  // QC di depan Tally berada di halaman terbuka, bukan ruangan beratap.
  const roofAreas=[
    ...mainFloorAreas,
    byId['cuci-keranjang'],byId['penyimpanan-keranjang-kering'],byId['ruang-ganti-apd'],
  ];
  const corridors=[
    {id:'lorong-transisi',label:'Lorong Transisi',...rectangular(204,355,275.4,1290),height:PRODUCTION_HEIGHT},
    {id:'area-produksi',label:'Area Produksi',...rectangular(78,225,416.9,355),height:PRODUCTION_HEIGHT},
    {id:'area-qc-bahan-baku',label:'QC Bahan Baku / Akses Luar',...rectangular(196.2,1350,471.6,1410),height:PRODUCTION_HEIGHT},
  ];
  const locations=[...rooms,...corridors];
  const bounds={minX:Math.min(...floorAreas.map(r=>r.minX)),maxX:Math.max(...floorAreas.map(r=>r.maxX)),minZ:Math.min(...floorAreas.map(r=>r.minZ)),maxZ:Math.max(...floorAreas.map(r=>r.maxZ))};
  return {rooms,equipment,openings,wallSegments,floorAreas,roofAreas,locations,bounds,
    world:{p:Math.max(Math.abs(bounds.minX),Math.abs(bounds.maxX))*2+0.8,l:Math.max(Math.abs(bounds.minZ),Math.abs(bounds.maxZ))*2+0.8,t:PRODUCTION_HEIGHT}};
}

export function areaAtPosition(plan,position){
  return plan.locations.find(r=>position.x>=r.minX&&position.x<=r.maxX&&position.z>=r.minZ&&position.z<=r.maxZ)??null;
}
