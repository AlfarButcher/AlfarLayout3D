import * as THREE from 'three';
import { createVentilatedCrate } from './crateGeometry.js';

const materials = {
  steel: new THREE.MeshStandardMaterial({color:0xb5c4cb,metalness:0.55,roughness:0.42}),
  steelDark: new THREE.MeshStandardMaterial({color:0x657782,metalness:0.48,roughness:0.45}),
  dark: new THREE.MeshStandardMaterial({color:0x26343e,roughness:0.72}),
  white: new THREE.MeshStandardMaterial({color:0xe1e8eb,roughness:0.65}),
  blue: new THREE.MeshStandardMaterial({color:0x287a9f,roughness:0.7}),
  screen: new THREE.MeshStandardMaterial({color:0x152635,emissive:0x28495f,emissiveIntensity:0.35,roughness:0.3}),
  green: new THREE.MeshStandardMaterial({color:0x77c9b5,roughness:0.7}),
  pink: new THREE.MeshStandardMaterial({color:0xf0b7ae,roughness:0.83}),
  bag: new THREE.MeshStandardMaterial({color:0xf4d7ad,roughness:0.58}),
  skin: new THREE.MeshStandardMaterial({color:0xbd8c69,roughness:0.8}),
  hijab: new THREE.MeshStandardMaterial({color:0xa692bc,roughness:0.9}),
  uniform: new THREE.MeshStandardMaterial({color:0xf1f3f3,roughness:0.8}),
  ppe: new THREE.MeshStandardMaterial({color:0x9ed5e5,roughness:0.85}),
  gloves: new THREE.MeshStandardMaterial({color:0xe0e8eb,roughness:0.75}),
  rubber: new THREE.MeshStandardMaterial({color:0x293b42,roughness:0.92}),
};

const box = (group, w,h,d,x,y,z,mat=materials.steel) => {
  const mesh=new THREE.Mesh(new THREE.BoxGeometry(Math.max(w,.01),h,Math.max(d,.01)),mat);
  mesh.position.set(x,y,z);group.add(mesh);return mesh;
};
const sphere=(g,x,y,z,rx,ry,rz,mat)=>{
  const mesh=new THREE.Mesh(new THREE.SphereGeometry(1,12,8),mat);mesh.position.set(x,y,z);mesh.scale.set(rx,ry,rz);g.add(mesh);return mesh;
};
const cylinder=(g,top,bottom,h,x,y,z,mat=materials.steel)=>{
  const mesh=new THREE.Mesh(new THREE.CylinderGeometry(top,bottom,h,14),mat);mesh.position.set(x,y,z);g.add(mesh);return mesh;
};

function table(g,w,d,height=.88){
  box(g,w,.05,d,0,height-.025,0);
  const bays=Math.max(1,Math.ceil(w/1.5));
  for(let i=0;i<=bays;i++){
    const x=-w/2+.04+(w-.08)*i/bays;
    for(const z of [-d/2+.04,d/2-.04]) box(g,.045,height-.05,.045,x,(height-.05)/2,z,materials.steelDark);
  }
  box(g,w-.08,.035,.035,0,.20,0,materials.steelDark);
}

function tray(g,x,z,y,w=.32,d=.24){
  box(g,w,.025,d,x,y+.012,z,materials.steelDark);
  for(const dx of [-1,1])box(g,.015,.035,d,x+dx*(w-.015)/2,y+.03,z);
  for(const dz of [-1,1])box(g,w,.035,.015,x,y+.03,z+dz*(d-.015)/2);
}

function product(g,x,z,y,packed=false){
  if(packed) box(g,.18,.045,.12,x,y+.025,z,materials.bag);
  else sphere(g,x,y+.028,z,.085,.027,.052,materials.pink);
}

function laptop(g,x,y,z){
  box(g,.31,.018,.215,x,y+.009,z,materials.dark);
  box(g,.27,.005,.125,x,y+.021,z+.02,materials.steelDark);
  const lid=box(g,.31,.20,.014,x,y+.10,z-.103,materials.dark);
  lid.rotation.x=-.12;
  const screen=box(g,.28,.17,.004,x,y+.10,z-.094,materials.screen);
  screen.rotation.x=-.12;
  box(g,.20,.015,.003,x,y+.13,z-.087,materials.green);
}

function scanner(g,x,y,z){
  const base=box(g,.06,.018,.10,x,y+.009,z,materials.dark);
  const grip=box(g,.045,.09,.045,x,y+.05,z,materials.dark);
  grip.rotation.x=-.30;
  const head=box(g,.065,.045,.095,x,y+.095,z-.02,materials.blue);
  box(g,.045,.02,.005,x,y+.095,z-.069,materials.screen);
}

function seatedAdmin(g,x,z){
  // Kursi dan perempuan duduk menghadap laptop, kerudung menutup kepala/leher.
  const seat=new THREE.Group();seat.position.set(x,0,z);g.add(seat);
  cylinder(seat,.035,.035,.42,0,.21,0,materials.steelDark);
  box(seat,.40,.055,.38,0,.455,0,materials.dark);
  box(seat,.39,.43,.05,0,.68,.19,materials.dark);
  box(seat,.25,.10,.22,0,.49,0,materials.uniform);
  for(const side of [-1,1]){
    box(seat,.12,.10,.36,side*.085,.47,-.14,materials.uniform);
    box(seat,.105,.36,.11,side*.085,.22,-.30,materials.uniform);
    box(seat,.11,.08,.20,side*.085,.045,-.36,materials.dark);
    const arm=box(seat,.075,.28,.075,side*.18,.81,-.055,materials.uniform);arm.rotation.x=-.45;
    box(seat,.07,.065,.23,side*.17,.83,-.21,materials.uniform);
    sphere(seat,side*.17,.86,-.335,.042,.028,.055,materials.gloves);
  }
  sphere(seat,0,.80,0,.18,.25,.12,materials.uniform);
  sphere(seat,0,1.105,-.012,.105,.16,.105,materials.hijab);
  sphere(seat,0,1.105,-.082,.065,.09,.043,materials.skin);
  // Haircap di atas kerudung dan masker pada wajah.
  const cap=new THREE.Mesh(new THREE.SphereGeometry(1,16,10,0,Math.PI*2,0,Math.PI/2),materials.ppe);
  cap.position.set(0,1.19,-.012);cap.scale.set(.114,.085,.115);seat.add(cap);
  sphere(seat,0,1.075,-.119,.064,.04,.022,materials.ppe);
  for(const side of [-1,1])box(seat,.006,.009,.075,side*.067,1.08,-.08,materials.gloves);
  sphere(seat,0,.97,-.018,.14,.13,.10,materials.hijab);
  for(const side of [-1,1])sphere(seat,side*.026,1.125,-.12,.005,.005,.003,materials.dark);
}

function scale(g,w,d){
  const pw=Math.min(w,.70),pd=Math.min(d,.70);
  box(g,pw,.09,pd,0,.045,0,materials.steelDark);
  box(g,pw-.035,.025,pd-.035,0,.10,0,materials.steel);
  cylinder(g,.018,.018,.80,0,.48,-pd/2+.045,materials.steelDark);
  box(g,.22,.12,.09,0,.91,-pd/2+.045,materials.dark);
  box(g,.145,.057,.006,0,.92,-pd/2+.096,materials.green);
}

function sink(g,w,d){
  const sections=Math.max(1,Math.ceil(w/1.05));
  table(g,w,d,.86);
  for(let i=0;i<sections;i++){
    const x=-w/2+(i+.5)*w/sections,bw=w/sections-.09,bd=d-.10;
    box(g,bw,.015,bd,x,.87,0,materials.steelDark);
    for(const side of [-1,1]){
      box(g,.028,.095,bd,x+side*(bw-.028)/2,.91,0);
      box(g,bw,.095,.028,x,.91,side*(bd-.028)/2);
    }
    cylinder(g,.012,.012,.22,x,.99,-d/2+.06);
    box(g,.025,.025,.14,x,1.10,-d/2+.115);
    cylinder(g,.012,.012,.055,x,1.075,-d/2+.18);
  }
}

function rack(g,w,d,h=1.70){
  for(const x of [-w/2+.035,w/2-.035])for(const z of [-d/2+.035,d/2-.035])box(g,.035,h,.035,x,h/2,z,materials.steelDark);
  for(let y=.18;y<h;y+=.33)box(g,w,.025,d,0,y,0);
}

function machine(g,w,d,kind){
  const mw=Math.min(w,1.35),md=Math.min(d,.85);
  box(g,mw,.085,md,0,.12,0,materials.steelDark);
  for(const x of [-mw/2+.05,mw/2-.05])for(const z of [-md/2+.05,md/2-.05])box(g,.06,.45,.06,x,.34,z,materials.steelDark);
  box(g,mw*.88,.42,md*.85,0,.68,0);
  cylinder(g,Math.min(mw,md)*.35,Math.min(mw,md)*.18,.38,-mw*.15,1.065,0);
  box(g,mw*.25,.19,md*.4,mw*.41,.69,0,materials.steelDark);
  cylinder(g,.08,.08,.11,mw*.20,.62,md*.43,materials.dark).rotation.x=Math.PI/2;
  box(g,.085,.09,.015,mw*.30,.93,md*.43,materials.blue);
  if(kind==='chopper')box(g,mw*.34,.12,md*.6,-mw*.1,.94,0,materials.dark);
}

function crateStack(g,x,z,count,crateSpec){
  for(let i=0;i<count;i++){
    const mesh=createVentilatedCrate('RABBIT_2003',crateSpec,i%2?'#3b82f6':'#eab308');
    mesh.position.set(x,i*(crateSpec.t-crateSpec.overlap),z);mesh.userData.seedCrate={type:'RABBIT_2003',color:i%2?'#3b82f6':'#eab308'};g.add(mesh);
  }
}

const TYPES={
  'area-packing':'packing','admin-packing':'admin','ruang-admin':'admin',
  'penimbangan-admin-1':'scale','penimbangan-admin-2':'scale','penimbangan-tally':'scale',
  'qc-packing':'qc','qc-packing-kiri':'qc','qc-gramasi-kiri':'qc','qc-gramasi-kanan':'qc','qc-bahan-baku':'qc',
  'meja-gramasi-kiri':'gramasi','meja-gramasi-atas':'gramasi','meja-gramasi-kanan':'gramasi',
  'seal':'sealer','barcode':'barcode','mesin-cacah':'chopper','mesin-giling':'grinder',
  'bahan-baku-bersih':'raw','bak-cuci':'sink','cuci-loyang':'sink','rak-loyang':'rack',
};

export function createFactoryEquipment(item){
  const width=item.maxX-item.minX,depth=item.maxZ-item.minZ;
  if(width<=0||depth<=0)return null;
  const vertical=depth>width;
  const w=vertical?depth:width,d=vertical?width:depth;
  const g=new THREE.Group();
  const type=TYPES[item.id];
  if(type==='scale') scale(g,w,d);
  else if(type==='sink')sink(g,w,d);
  else if(type==='rack'){rack(g,w,d);for(let y=.23;y<1.65;y+=.33)box(g,w*.82,.025,d*.85,0,y,0,materials.steelDark);}
  else if(type==='chopper'||type==='grinder')machine(g,w,d,type);
  else{
    table(g,w,d);
    if(type==='admin'){
      laptop(g,Math.min(w*.15,.22),.88,0);
      scanner(g,-Math.min(w*.30,.36),.88,0);
      seatedAdmin(g,0,d/2+.19);
    }else if(type==='sealer'||type==='barcode'){
      const count=Math.max(1,Math.floor(w/.85));
      for(let i=0;i<count;i++){
        const x=-w/2+(i+.5)*w/count;
        if(type==='sealer'){
          box(g,Math.min(.42,w/count*.85),.20,Math.min(.32,d*.78),x,1.0,0,materials.steelDark);
          box(g,.19,.035,Math.min(.17,d*.5),x,1.12,0,materials.green);
        }else{
          box(g,Math.min(.28,w/count*.8),.18,Math.min(.25,d*.8),x,1.0,0,materials.dark);
          box(g,.1,.017,.12,x,.92,d*.23,materials.white);
        }
      }
    }else{
      const count=Math.max(1,Math.min(12,Math.floor(w/.6)));
      for(let i=0;i<count;i++){
        const x=-w/2+(i+.5)*w/count;
        tray(g,x,0,.88,Math.min(.30,w/count*.7),Math.min(.24,d*.75));
        product(g,x,0,.91,type==='packing');
      }
    }
  }
  g.position.set((item.minX+item.maxX)/2,0,(item.minZ+item.maxZ)/2);
  g.rotation.y=vertical?(type==='admin'?Math.PI/2:-Math.PI/2):0;
  return g;
}

export function createRoomFixtures(room,crateSpec){
  const g=new THREE.Group();
  const w=room.maxX-room.minX,d=room.maxZ-room.minZ;
  const cx=(room.minX+room.maxX)/2,cz=(room.minZ+room.maxZ)/2;
  g.position.set(cx,0,cz);
  const add=(model,x,z)=>{model.position.set(x,0,z);g.add(model);};
  if(room.id==='ruang-ganti-apd'){
    const lockers=new THREE.Group(),length=Math.min(w*.45,1.5);
    for(let i=0;i<3;i++){
      const x=-length/2+(i+.5)*length/3;
      box(lockers,length/3-.015,1.62,.35,x,.81,0,materials.blue);
      box(lockers,.025,.13,.018,x+length/9,1.0,.185,materials.steelDark);
    }
    add(lockers,-w*.25,d/2-.20);
    const bench=new THREE.Group();table(bench,Math.min(1.13,w*.38),.28,.46);
    add(bench,w*.24,d/2-.17);
  }else if(room.id==='ruang-sterilisasi'){
    const wash=new THREE.Group();sink(wash,.75,.37);add(wash,-w/2+.45,-d/2+.23);
    box(g,.70,.025,.45,-w/2+.55,.018,d/2-.27,materials.rubber).userData.walkable=true;
    box(g,.32,.32,.12,w/2-.20,1.48,-d/2+.06,materials.white);
  }else if(room.id==='cuci-keranjang'){
    const wash=new THREE.Group();sink(wash,Math.min(1.8,w*.6),.60);add(wash,-w*.17,-d/2+.34);
    crateStack(g,w/2-.5,d/2-.35,2,crateSpec);
  }else if(room.id==='penyimpanan-keranjang-kering'){
    const shelving=new THREE.Group();rack(shelving,Math.min(w*.7,1.65),.52,1.85);
    add(shelving,0,-d/2+.32);
    for(let x=-Math.min(w*.25,.65);x<=Math.min(w*.25,.65)+.001;x+=.65)crateStack(g,x,-d/2+.32,3,crateSpec);
  }else if(room.id==='out-keranjang'||room.id==='out-cs'){
    const z=d*.30;
    if(w>=.43){const stack=new THREE.Group();stack.rotation.y=Math.PI/2;crateStack(stack,0,0,3,crateSpec);add(stack,0,z);}
  }
  return g;
}
