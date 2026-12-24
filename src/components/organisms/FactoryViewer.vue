<script setup>
import { ref, onMounted, onBeforeUnmount, computed } from 'vue';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { ROOM_SPECS, CRATE_SPECS } from '../../config/abf.js';
import { createFactoryPlan, areaAtPosition } from '../../utils/factoryPlan.js';
import { animatePvcCurtains } from '../../utils/pvcCurtain.js';
import { createFactoryScene } from '../../utils/factoryScene.js';
import { animateColdDoors } from '../../utils/coldDoor.js';
import { factoryCratePlacement } from '../../utils/factoryCrates.js';
import { createVentilatedCrate } from '../../utils/crateGeometry.js';
import { createAdultAvatar, animateAdult } from '../../utils/adultGeometry.js';
import { walkAdult } from '../../utils/adultPlayer.js';
import { canStandInFactory, findAreaSpawn } from '../../utils/factoryNavigation.js';
import { setFirstPersonView, setThirdPersonView, thirdPersonTarget, constrainThirdPersonCamera } from '../../utils/interiorCamera.js';
import FactoryMap from './FactoryMap.vue';
import BaseButton from '../atoms/BaseButton.vue';
import CrateTypeSelector from '../molecules/CrateTypeSelector.vue';
import CrateColorPicker from '../molecules/CrateColorPicker.vue';

const props=defineProps({initialArea:{type:String,default:'ruang-ganti-apd'},initialView:{type:String,default:'TPP'}});
const emit=defineEmits(['edit-abf']);
const canvasContainer=ref(null);
const plan=createFactoryPlan(ROOM_SPECS);
const currentAreaId=ref(props.initialArea);
const currentArea=computed(()=>plan.locations.find(r=>r.id===currentAreaId.value));
const viewMode=ref(props.initialView==='FPP'?'FPP':'TPP');
const sideways=ref(false);
const mapOpen=ref(false);
const mapFeedback=ref('');
const navigationFeedback=ref('');
const editMode=ref('explore');
const selectedType=ref('RABBIT_2003'),selectedColor=ref('#eab308'),selectedRotation=ref(0);
const editFeedback=ref('');
const crateCount=ref(0);
const storageStatus=ref('');
const doorPrompt=ref('');
let nearbyDoor=null;
let ghost=null,hoveredCrate=null,originalMaterial=null,currentPlacement=null,lastPointerEvent=null,pointerDown=null;
let bulkId=null,bulkActive=false,lastBulkTime=0;
const raycaster=new THREE.Raycaster(),pointer=new THREE.Vector2();
const redMaterial=new THREE.MeshStandardMaterial({color:0xff3030,emissive:0xff1010,emissiveIntensity:.35,roughness:.45});
const playerPosition=ref({x:0,z:0});
const avatar=createAdultAvatar();
let scene,camera,renderer,controls,factory,animationId;
let facing=Math.PI,lastTime=0;
const keys=new Set();
const movementKeys=new Set(['KeyW','KeyA','KeyS','KeyD']);

function walkable(position,yaw){return canStandInFactory(position,yaw,plan,factory.obstacles);}

function configureView(direction){
  const forward=direction.clone();forward.y=0;
  if(forward.lengthSq()<1e-8)forward.set(Math.sin(facing),0,Math.cos(facing));
  forward.normalize();
  controls.enableDamping=false;controls.update();
  if(viewMode.value==='FPP'){
    avatar.root.visible=false;factory.ceilings.visible=true;
    camera.near=.03;controls.minPolarAngle=.15;controls.maxPolarAngle=Math.PI-.15;
    controls.minDistance=.08;controls.maxDistance=.12;controls.enableZoom=false;
    forward.y=-.10;setFirstPersonView(camera,controls.target,avatar.root.position,forward);
  }else{
    avatar.root.visible=true;factory.ceilings.visible=false;
    camera.near=.1;controls.minPolarAngle=.15;controls.maxPolarAngle=1.10;
    controls.minDistance=.65;controls.maxDistance=4.5;controls.enableZoom=true;
    setThirdPersonView(camera,controls.target,avatar.root.position,forward,plan.world);
    constrainThirdPersonCamera(camera,controls.target,plan.world,factory.obstacles,camera.position.clone());
  }
  camera.updateProjectionMatrix();controls.enableDamping=true;controls.update();
}

function teleport(id){
  const area=plan.locations.find(r=>r.id===id);
  if(!area)return false;
  const spawn=findAreaSpawn(area,plan,factory.obstacles);
  if(!spawn){
    mapFeedback.value='Tidak ada ruang berdiri yang cukup di area ini.';
    return false;
  }
  keys.clear();finishBulk();clearPreview();controls.enabled=true;avatar.root.position.copy(spawn.position);avatar.root.rotation.y=spawn.yaw;
  facing=spawn.facing;sideways.value=false;currentAreaId.value=id;
  playerPosition.value={x:spawn.position.x,z:spawn.position.z};
  navigationFeedback.value='';mapFeedback.value='';mapOpen.value=false;
  configureView(new THREE.Vector3(Math.sin(facing),0,Math.cos(facing)));
  return true;
}

function toggleMap(force){
  mapOpen.value=typeof force==='boolean'?force:!mapOpen.value;
  keys.clear();finishBulk();clearPreview();controls.enabled=!mapOpen.value;mapFeedback.value='';
  if(mapOpen.value)playerPosition.value={x:avatar.root.position.x,z:avatar.root.position.z};
}

function changeView(mode){
  if(mode===viewMode.value)return;
  const direction=camera.getWorldDirection(new THREE.Vector3());
  viewMode.value=mode;configureView(direction);
}

function toggleSideways(){
  const next=!sideways.value,yaw=facing+(next?Math.PI/2:0);
  if(!walkable(avatar.root.position,yaw)){
    navigationFeedback.value='Ruang terlalu sempit untuk memutar badan.';return;
  }
  sideways.value=next;avatar.root.rotation.y=yaw;navigationFeedback.value='';
}

function onKeyDown(event){
  if(event.ctrlKey||event.metaKey||event.altKey)return;
  if(event.code==='KeyM'||(event.code==='Escape'&&mapOpen.value)){
    event.preventDefault();if(!event.repeat)toggleMap(event.code==='Escape'?false:undefined);return;
  }
  if(mapOpen.value)return;
  if(['KeyF','KeyT','KeyQ','KeyG','KeyR'].includes(event.code)){
    event.preventDefault();if(event.repeat)return;
    if(event.code==='KeyF')toggleNearbyDoor();
    if(event.code==='KeyT')changeEditMode('add');
    if(event.code==='KeyQ')changeEditMode('delete');
    if(event.code==='KeyG')changeEditMode('explore');
    if(event.code==='KeyR'&&editMode.value==='add')rotateCrate();
    return;
  }
  if(event.code==='KeyV'||event.code==='KeyE'||event.code==='Home'){
    event.preventDefault();if(event.repeat)return;
    if(event.code==='KeyV')changeView(viewMode.value==='TPP'?'FPP':'TPP');
    if(event.code==='KeyE')toggleSideways();
    if(event.code==='Home')teleport('ruang-ganti-apd');
    return;
  }
  if(movementKeys.has(event.code)){event.preventDefault();keys.add(event.code);}
}
function onKeyUp(event){
  keys.delete(event.code);
  if((event.code==='ShiftLeft'||event.code==='ShiftRight')&&!event.shiftKey)bulkActive=false;
}
function onBlur(){keys.clear();finishBulk();pointerDown=null;clearPreview();}
function onResize(){
  if(!canvasContainer.value||!renderer)return;
  const w=canvasContainer.value.clientWidth,h=canvasContainer.value.clientHeight;
  camera.aspect=w/h;camera.updateProjectionMatrix();renderer.setSize(w,h);
}

function updateDoorPrompt(){
  nearbyDoor=factory.doors
    .map(door=>({door,distance:Math.hypot(door.root.position.x-avatar.root.position.x,door.root.position.z-avatar.root.position.z)}))
    .filter(item=>item.distance<=1.9)
    .sort((a,b)=>a.distance-b.distance)[0]?.door??null;
  const name=nearbyDoor?.id.replace('pintu-abf-','ABF ');
  doorPrompt.value=nearbyDoor
    ? (nearbyDoor.blocked?`Pintu ${name} terhalang`:`${nearbyDoor.open?'Tutup':'Buka'} pintu ${name}`)
    : '';
}
function toggleNearbyDoor(){
  updateDoorPrompt();
  if(nearbyDoor)nearbyDoor.open=!nearbyDoor.open;
}
function restoreHighlight(){
  if(hoveredCrate)hoveredCrate.material=originalMaterial;
  hoveredCrate=null;originalMaterial=null;
}
function highlightCrate(mesh){
  if(hoveredCrate===mesh)return;
  restoreHighlight();
  if(mesh){hoveredCrate=mesh;originalMaterial=mesh.material;mesh.material=redMaterial;}
}
function clearPreview(){
  currentPlacement=null;lastPointerEvent=null;editFeedback.value='';
  if(ghost)ghost.visible=false;
  restoreHighlight();
}
function updateGhost(){
  if(ghost)scene.remove(ghost);
  ghost=createVentilatedCrate(selectedType.value,CRATE_SPECS[selectedType.value],selectedColor.value,true);
  ghost.visible=false;ghost.renderOrder=2;scene.add(ghost);
  currentPlacement=null;
}
function changeEditMode(mode){
  const event=lastPointerEvent;
  finishBulk();clearPreview();editMode.value=mode;
  if(renderer)renderer.domElement.style.cursor=mode==='explore'?'grab':'crosshair';
  if(event&&mode!=='explore')updatePreview(event);
}
function changeType(type){selectedType.value=type;updateGhost();}
function changeColor(color){selectedColor.value=color;updateGhost();}
function rotateCrate(){
  selectedRotation.value=(selectedRotation.value+90)%360;
  if(lastPointerEvent)updatePreview(lastPointerEvent);
}
function setRay(event){
  const rect=renderer.domElement.getBoundingClientRect();
  pointer.set((event.clientX-rect.left)/rect.width*2-1,-(event.clientY-rect.top)/rect.height*2+1);
  camera.updateMatrixWorld();
  raycaster.setFromCamera(pointer,camera);
}
function nearestSolidDistance(){
  let nearest=Infinity;
  const point=new THREE.Vector3();
  for(const box of factory.staticObstacles){
    if(raycaster.ray.intersectBox(box,point))nearest=Math.min(nearest,point.distanceTo(raycaster.ray.origin));
  }
  return nearest;
}
function updatePreview(event){
  if(mapOpen.value||editMode.value==='explore')return;
  if(bulkId!==null&&document.elementFromPoint(event.clientX,event.clientY)!==renderer.domElement){
    clearPreview();return;
  }
  lastPointerEvent=event;
  setRay(event);
  const playerHit=avatar.root.visible?raycaster.intersectObject(avatar.root,true)[0]:null;
  const obstacleDistance=Math.min(nearestSolidDistance(),playerHit?.distance??Infinity);
  const hit=raycaster.intersectObjects(factory.crateLayout.group.children,true)[0];
  const crateMesh=hit&&hit.distance<obstacleDistance-0.005?hit.object:null;
  if(editMode.value==='delete'){
    highlightCrate(crateMesh);return;
  }
  const floor=raycaster.intersectObjects(factory.floorMeshes,false)[0];
  const target=crateMesh?.userData.crateData;
  const point=floor&&floor.distance<obstacleDistance-.005?floor.point:null;
  const placement=factoryCratePlacement(plan,factory.crateLayout.items,point,target,CRATE_SPECS[selectedType.value],
    selectedRotation.value,factory.staticObstacles,{position:avatar.root.position,yaw:avatar.root.rotation.y});
  currentPlacement=placement;
  ghost.visible=Boolean(placement?.valid);
  editFeedback.value=placement&&!placement.valid?placement.reason:'';
  if(placement){
    ghost.position.set(placement.x,placement.y,placement.z);
    ghost.rotation.y=THREE.MathUtils.degToRad(placement.rotationY);
  }
}
function editAtPointer(event){
  updatePreview(event);
  let saved;
  if(editMode.value==='delete'&&hoveredCrate){
    const item=hoveredCrate.userData.crateData;
    restoreHighlight();
    saved=factory.crateLayout.remove(item);
  }else if(editMode.value==='add'&&currentPlacement?.valid){
    saved=factory.crateLayout.place(currentPlacement,selectedType.value,selectedColor.value);
  }
  if(saved!==undefined){
    crateCount.value=factory.crateLayout.items.length;
    storageStatus.value=saved?'Tersimpan':'Gagal menyimpan';
    updatePreview(event);
  }
}
function clickDoor(event){
  setRay(event);
  const hit=raycaster.intersectObjects(factory.doors.map(d=>d.root),true)[0];
  if(!hit)return;
  const door=factory.doors.find(d=>{let node=hit.object;while(node&&node!==d.root)node=node.parent;return node===d.root;});
  if(door&&Math.hypot(door.root.position.x-avatar.root.position.x,door.root.position.z-avatar.root.position.z)<1.9)door.open=!door.open;
}
function onPointerDown(event){
  if(mapOpen.value||event.button!==0||bulkId!==null)return;
  pointerDown={id:event.pointerId,x:event.clientX,y:event.clientY};
  if(editMode.value==='explore'||!event.shiftKey)return;
  event.preventDefault();bulkId=event.pointerId;bulkActive=true;
  controls.enabled=false;renderer.domElement.setPointerCapture(event.pointerId);
  lastBulkTime=performance.now();editAtPointer(event);
}
function finishBulk(){
  if(bulkId===null)return;
  const id=bulkId;bulkId=null;bulkActive=false;pointerDown=null;
  if(controls)controls.enabled=!mapOpen.value;
  if(renderer?.domElement.hasPointerCapture(id))renderer.domElement.releasePointerCapture(id);
}
function onPointerUp(event){
  if(event.pointerId===bulkId){finishBulk();return;}
  if(mapOpen.value||event.button!==0||pointerDown?.id!==event.pointerId)return;
  const dist=Math.hypot(event.clientX-pointerDown.x,event.clientY-pointerDown.y);
  pointerDown=null;if(dist>5)return;
  if(editMode.value==='explore')clickDoor(event);else editAtPointer(event);
}
function onPointerCancel(event){
  if(event.pointerId===bulkId)finishBulk();
  pointerDown=null;clearPreview();
}
function onLostPointerCapture(event){if(event.pointerId===bulkId)onPointerCancel(event);}
function onPointerLeave(){clearPreview();}

function animate(time=performance.now()){
  animationId=requestAnimationFrame(animate);
  const delta=lastTime?Math.min((time-lastTime)/1000,.05):0;lastTime=time;
  const previous=camera.position.clone();
  const viewChanged=controls.update();
  const direction=camera.getWorldDirection(new THREE.Vector3());
  if(!mapOpen.value){
    const doorChanged=animateColdDoors(factory.doors,delta,avatar.root.position,avatar.root.rotation.y,factory.crateLayout.boxes);
    const walk=walkAdult(avatar.root.position,avatar.root.rotation.y,facing,sideways.value,direction,keys,delta,plan.world,factory.obstacles,
      (position,yaw)=>walkable(position,yaw));
    avatar.root.position.copy(walk.position);avatar.root.rotation.y=walk.yaw;facing=walk.facing;
    if(walk.blocked&&!walk.moved)navigationFeedback.value='Jalur terhalang. Coba jalan menyamping (E).';
    else if(walk.moved||navigationFeedback.value.startsWith('Jalur terhalang'))navigationFeedback.value='';
    if(!mapOpen.value){
      const area=areaAtPosition(plan,avatar.root.position);
      currentAreaId.value=area?.id??'';
    }
    animateAdult(avatar,time,walk.moved,sideways.value);
    avatar.root.updateMatrixWorld(true);
    animatePvcCurtains(factory.curtains, avatar.root.position);
    if(viewMode.value==='FPP'){
      setFirstPersonView(camera,controls.target,avatar.root.position,direction);
    }else{
      const focus=thirdPersonTarget(avatar.root.position,direction,plan.world);
      camera.position.add(focus.clone().sub(controls.target));controls.target.copy(focus);
      constrainThirdPersonCamera(camera,controls.target,plan.world,factory.obstacles,previous);
    }
    updateDoorPrompt();
    if(lastPointerEvent&&editMode.value!=='explore'){
      if(bulkActive&&time-lastBulkTime>=140){lastBulkTime=time;editAtPointer(lastPointerEvent);}
      else if(viewChanged||walk.moved||doorChanged)updatePreview(lastPointerEvent);
    }
  }
  renderer.render(scene,camera);
}

function editAbfArea(id){
  const area=plan.locations.find(r=>r.id===id);
  if(area?.abfKey)emit('edit-abf',{roomKey:area.abfKey,areaId:area.id,viewMode:viewMode.value});
}
function editAbf(){editAbfArea(currentAreaId.value);}

onMounted(()=>{
  const width=canvasContainer.value.clientWidth,height=canvasContainer.value.clientHeight;
  scene=new THREE.Scene();scene.background=new THREE.Color('#a6c2d1');
  camera=new THREE.PerspectiveCamera(72,width/height,.1,120);camera.position.set(0,3,8);
  renderer=new THREE.WebGLRenderer({antialias:true});renderer.setPixelRatio(Math.min(window.devicePixelRatio,2));renderer.setSize(width,height);
  renderer.shadowMap.enabled=true;canvasContainer.value.appendChild(renderer.domElement);
  scene.add(new THREE.HemisphereLight(0xe5f4ff,0x909a9b,1.65));
  const light=new THREE.DirectionalLight(0xffffff,1.5);light.position.set(5,14,8);scene.add(light);
  factory=createFactoryScene(plan);scene.add(factory.group,avatar.root);
  crateCount.value=factory.crateLayout.items.length;updateGhost();
  // Latar luar netral: tidak membuat model parkir, hanya permukaan terbuka.
  const exteriorGround=new THREE.Mesh(new THREE.PlaneGeometry(plan.world.p+24,plan.world.l+24),
    new THREE.MeshStandardMaterial({color:0xb8c1c3,roughness:.96}));
  exteriorGround.rotation.x=-Math.PI/2;exteriorGround.position.y=-.135;scene.add(exteriorGround);
  controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=true;controls.dampingFactor=.055;controls.enablePan=false;
  const dom=renderer.domElement;
  dom.addEventListener('pointerdown',onPointerDown,true);
  dom.addEventListener('pointerup',onPointerUp);dom.addEventListener('pointermove',updatePreview);
  dom.addEventListener('pointercancel',onPointerCancel);dom.addEventListener('lostpointercapture',onLostPointerCapture);
  dom.addEventListener('pointerleave',onPointerLeave);
  window.addEventListener('keydown',onKeyDown);window.addEventListener('keyup',onKeyUp);window.addEventListener('blur',onBlur);window.addEventListener('resize',onResize);
  if(!teleport(props.initialArea))teleport('ruang-ganti-apd');
  animate();
});

onBeforeUnmount(()=>{
  cancelAnimationFrame(animationId);keys.clear();finishBulk();clearPreview();redMaterial.dispose();
  const canvas=renderer?.domElement;
  if(canvas){
    canvas.removeEventListener('pointerdown',onPointerDown,true);canvas.removeEventListener('pointerup',onPointerUp);
    canvas.removeEventListener('pointermove',updatePreview);canvas.removeEventListener('pointercancel',onPointerCancel);
    canvas.removeEventListener('lostpointercapture',onLostPointerCapture);canvas.removeEventListener('pointerleave',onPointerLeave);
  }
  window.removeEventListener('keydown',onKeyDown);window.removeEventListener('keyup',onKeyUp);window.removeEventListener('blur',onBlur);window.removeEventListener('resize',onResize);
  controls?.dispose();renderer?.dispose();renderer?.forceContextLoss();
  const dom=renderer?.domElement;if(dom?.parentNode)dom.parentNode.removeChild(dom);
});
</script>

<template>
  <div class="factory-viewer">
    <div ref="canvasContainer" class="factory-canvas"></div>
    <div class="factory-hud" :inert="mapOpen">
      <header class="factory-header">
        <div class="location-card">
          <span>PABRIK PRODUKSI AYAM OLAHAN</span>
          <strong>{{ currentArea?.label || 'Area produksi / Lorong' }}</strong>
        </div>
        <div class="factory-actions">
          <BaseButton variant="primary" @click="toggleMap(true)">Peta <kbd>M</kbd></BaseButton>
          <BaseButton :variant="viewMode==='TPP'?'primary':'secondary'" :aria-pressed="viewMode==='TPP'" @click="changeView('TPP')">TPP</BaseButton>
          <BaseButton :variant="viewMode==='FPP'?'primary':'secondary'" :aria-pressed="viewMode==='FPP'" @click="changeView('FPP')">FPP <kbd>V</kbd></BaseButton>
          <BaseButton :variant="sideways?'primary':'secondary'" :aria-pressed="sideways" @click="toggleSideways">{{ sideways?'Menyamping':'Jalan normal' }} <kbd>E</kbd></BaseButton>
          <BaseButton v-if="currentArea?.abfKey" @click="editAbf">Detail {{ currentArea.label }}</BaseButton>
        </div>
      </header>
      <div class="factory-footer">
        <BaseButton v-if="doorPrompt" class="door-prompt" variant="primary" @click="toggleNearbyDoor">{{ doorPrompt }} <kbd>F</kbd></BaseButton>
        <p v-if="editFeedback || navigationFeedback" role="status" class="navigation-feedback">{{ editFeedback || navigationFeedback }}</p>
        <section class="factory-edit-bar" aria-label="Pengaturan keranjang">
          <div class="factory-edit-modes">
            <BaseButton :variant="editMode==='explore'?'primary':'secondary'" @click="changeEditMode('explore')">Jelajah <kbd>G</kbd></BaseButton>
            <BaseButton :variant="editMode==='add'?'primary':'secondary'" @click="changeEditMode('add')">+ Tambah <kbd>T</kbd></BaseButton>
            <BaseButton :variant="editMode==='delete'?'danger':'secondary'" @click="changeEditMode('delete')">− Hapus <kbd>Q</kbd></BaseButton>
          </div>
          <CrateTypeSelector v-if="editMode==='add'" :selected-type="selectedType" @change="changeType" />
          <CrateColorPicker v-if="editMode==='add'" :selected-color="selectedColor" @change="changeColor" />
          <span v-if="editMode==='add'" class="edit-hint">Klik lantai atau keranjang</span>
          <span v-else-if="editMode==='delete'" class="edit-hint">Klik keranjang merah</span>
          <span class="crate-total">{{ crateCount }} keranjang <span v-if="storageStatus">{{ storageStatus }}</span></span>
        </section>
        <div class="factory-shortcuts"><span><kbd>WASD</kbd> Jalan</span><span><kbd>Drag</kbd> Lihat</span><span><kbd>E</kbd> Miring</span><span><kbd>V</kbd> Kamera</span><span><kbd>M</kbd> Peta</span><span><kbd>Home</kbd> Ruang APD</span><span><kbd>F</kbd> Pintu</span><span v-if="editMode==='add'"><kbd>R</kbd> Putar</span><span v-if="editMode!=='explore'"><kbd>Shift + tahan klik</kbd> Bulk</span></div>
      </div>
    </div>
    <FactoryMap v-if="mapOpen" :plan="plan" :current-area="currentAreaId" :player-position="playerPosition" :feedback="mapFeedback" @close="toggleMap(false)" @select="teleport" @edit="editAbfArea" />
  </div>
</template>

<style scoped>
.factory-viewer{position:relative;width:100%;height:100vh;overflow:hidden;font-family:system-ui,sans-serif;background:#283b49;color:#e9f3f8}
.factory-canvas{width:100%;height:100%;cursor:grab}.factory-canvas:active{cursor:grabbing}
.factory-hud{position:absolute;inset:0;pointer-events:none;display:flex;flex-direction:column;justify-content:space-between;padding:15px;box-sizing:border-box}
.factory-header{display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:10px}
.location-card,.factory-actions,.factory-shortcuts{background:#102434ee;border:1px solid #3c596c;border-radius:12px;box-shadow:0 5px 20px #0003}
.location-card{display:flex;flex-direction:column;gap:3px;padding:12px 16px}
.location-card span{font-size:.66rem;letter-spacing:.08em;color:#9eb5c4}
.location-card strong{font-size:1.13rem}
.factory-actions{pointer-events:auto;display:flex;flex-wrap:wrap;gap:5px;padding:7px}
.factory-actions button{font-size:.8rem;padding:9px 11px;white-space:nowrap}
.factory-footer{display:flex;flex-direction:column;align-items:center;gap:8px}
.factory-shortcuts{display:flex;flex-wrap:wrap;justify-content:center;gap:10px 14px;padding:9px 12px;font-size:.76rem;color:#d6e6ed}
kbd{font-family:inherit;font-size:.68rem;border:1px solid #587082;background:#0b1b26;border-radius:4px;padding:1px 4px;color:#e5eef4}
.factory-edit-bar{pointer-events:auto;display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:8px;padding:8px 10px;border:1px solid #3c596c;border-radius:12px;background:#102434ee;max-width:100%;box-sizing:border-box}
.factory-edit-modes{display:flex;gap:4px;flex-wrap:wrap}.factory-edit-modes button{font-size:.79rem;padding:8px 10px}
.edit-hint{font-size:.72rem;color:#b5d4e2}.crate-total{font-size:.75rem;color:#c6dbe7;white-space:nowrap}.crate-total span{color:#7fd3a5;margin-left:5px}
.door-prompt{pointer-events:auto;font-size:.83rem;box-shadow:0 4px 12px #0003}
.navigation-feedback{margin:0;background:#4b3718e8;border:1px solid #987132;border-radius:8px;padding:7px 12px;color:#ffe8a4;font-size:.8rem}
@media(max-width:650px){.factory-hud{padding:8px}.factory-header{gap:6px}.factory-actions button{padding:7px 9px}.location-card{padding:9px 12px}.factory-shortcuts{gap:6px 8px;font-size:.67rem}}
</style>
