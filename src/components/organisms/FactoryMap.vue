<script setup>
import { computed } from 'vue';
import BaseButton from '../atoms/BaseButton.vue';

const props=defineProps({
  plan: {type:Object,required:true},
  currentArea: {type:String,default:''},
  playerPosition: {type:Object,required:true},
  feedback: {type:String,default:''},
});
defineEmits(['close','select','edit']);
const width=computed(()=>props.plan.bounds.maxX-props.plan.bounds.minX);
const depth=computed(()=>props.plan.bounds.maxZ-props.plan.bounds.minZ);
const positionStyle=rect=>({
  left:`${(rect.minX-props.plan.bounds.minX)/width.value*100}%`,
  top:`${(rect.minZ-props.plan.bounds.minZ)/depth.value*100}%`,
  width:`${(rect.maxX-rect.minX)/width.value*100}%`,
  height:`${(rect.maxZ-rect.minZ)/depth.value*100}%`,
});
const openingStyle=opening=>positionStyle(opening.axis==='x'
  ? {minX:opening.start,maxX:opening.end,minZ:opening.fixed-.055,maxZ:opening.fixed+.055}
  : {minX:opening.fixed-.055,maxX:opening.fixed+.055,minZ:opening.start,maxZ:opening.end});
const playerStyle=computed(()=>({
  left:`${(props.playerPosition.x-props.plan.bounds.minX)/width.value*100}%`,
  top:`${(props.playerPosition.z-props.plan.bounds.minZ)/depth.value*100}%`,
}));
</script>

<template>
  <div class="factory-map-overlay" role="dialog" aria-modal="true" aria-label="Peta pabrik">
    <section class="factory-map">
      <header class="map-header">
        <div><h2>Peta area produksi</h2><p>Pilih ruangan pada denah atau daftar untuk langsung menuju area tersebut.</p></div>
        <BaseButton @click="$emit('close')">Tutup <kbd>M / Esc</kbd></BaseButton>
      </header>
      <div v-if="feedback" role="status" class="map-feedback">{{ feedback }}</div>
      <div class="map-body">
        <div class="map-plan" :style="{aspectRatio:width + ' / ' + depth}">
          <div v-for="(floor,i) in plan.floorAreas" :key="'floor'+i" class="map-floor" :style="positionStyle(floor)"></div>
          <button
            v-for="area in plan.locations"
            :key="area.id"
            type="button"
            class="map-area"
            :class="{cold:area.abfKey, corridor:!plan.rooms.some(room=>room.id===area.id), current:currentArea===area.id}"
            :style="positionStyle(area)"
            :title="area.label"
            @click="$emit('select',area.id)"
          ><span>{{ area.label }}</span></button>
          <div v-for="item in plan.equipment" :key="item.id" class="map-equipment" :class="{vertical:item.maxZ-item.minZ>item.maxX-item.minX}" :style="positionStyle(item)" :title="item.label"><span>{{ item.label }}</span></div>
          <div v-for="opening in plan.openings" :key="opening.id" class="map-opening" :class="{basket:opening.basket}" :style="openingStyle(opening)" :title="opening.basket?'Bukaan transfer keranjang':'Pintu manusia'"></div>
          <span class="player-marker" :style="playerStyle" title="Posisi Anda"></span>
        </div>
        <div class="map-list">
          <div v-for="area in plan.locations" :key="area.id" class="map-list-row">
            <button type="button" :class="{current:currentArea===area.id}" @click="$emit('select',area.id)">
              <span>{{ area.label }}</span><strong>{{ currentArea===area.id?'Di sini':'→' }}</strong>
            </button>
            <button v-if="area.abfKey" type="button" class="map-edit" @click="$emit('edit',area.id)">Atur isi</button>
          </div>
        </div>
      </div>
      <footer><span class="legend-dot"></span> Posisi Anda <span class="legend-cold"></span> ABF <span class="legend-door"></span> Pintu manusia <span class="legend-basket"></span> Bukaan keranjang</footer>
    </section>
  </div>
</template>

<style scoped>
.factory-map-overlay{position:absolute;inset:0;z-index:20;background:#05121bd9;backdrop-filter:blur(5px);display:flex;align-items:center;justify-content:center;padding:14px;box-sizing:border-box;color:#edf6fa}
.factory-map{width:min(850px,100%);height:min(780px,94vh);background:#122637;border:1px solid #355266;border-radius:16px;display:flex;flex-direction:column;padding:18px;box-sizing:border-box;overflow:hidden}
.map-header{display:flex;align-items:flex-start;justify-content:space-between;gap:14px;margin-bottom:12px}
.map-header h2{font-size:1.2rem;margin:0 0 4px}.map-header p{font-size:.82rem;color:#b3c7d4;margin:0}
.map-header button{white-space:nowrap}.map-header kbd{font-size:.7rem;color:#bfd0d9}
.map-body{display:flex;justify-content:center;align-items:stretch;gap:18px;min-height:0;flex:1;overflow:hidden}
.map-plan{position:relative;height:100%;max-width:58%;flex-shrink:0;background:#0b1c27;border:1px solid #426276;border-radius:8px;overflow:hidden}
.map-floor,.map-area,.map-equipment{position:absolute;box-sizing:border-box}
.map-floor{background:#59818b}
.map-area{border:1px solid #8db5bf;border-radius:0;background:#294b59;color:#eef8fa;padding:1px;text-align:center;overflow:hidden;display:flex;align-items:center;justify-content:center;font-size:clamp(7px,.85vw,11px);line-height:1.15;font-weight:500;z-index:2;cursor:pointer}
.map-area.corridor{background:#426a70;z-index:1}
.map-area.cold{background:#376ba1;border-color:#9fc9f1}
.map-area.current,.map-area:hover{background:#008fa5;z-index:4}
.map-area span{pointer-events:none;text-wrap:balance}
.map-equipment{background:#c2c9bbce;border:1px solid #6c8179;pointer-events:none;z-index:3;display:flex;align-items:center;justify-content:center;overflow:hidden;color:#152c35;font-size:6px;line-height:1;text-align:center}.map-equipment.vertical span{writing-mode:vertical-rl}.map-opening{position:absolute;z-index:5;background:#9af0a8;min-width:2px;min-height:2px;pointer-events:none}.map-opening.basket{background:#ffb053}
.player-marker{position:absolute;height:11px;width:11px;background:#ffb539;border:2px solid #fff;border-radius:50%;box-shadow:0 0 0 3px #ffb53955;z-index:6;transform:translate(-50%,-50%);pointer-events:none}
.map-list{flex:1;overflow:auto;min-width:0;display:flex;flex-direction:column;gap:4px;padding-right:4px}
.map-list-row{display:flex;gap:4px}.map-list-row>button:first-child{flex:1;min-width:0}.map-list .map-edit{font-size:.7rem;color:#9bdcfa;white-space:nowrap}.map-list button{display:flex;gap:8px;justify-content:space-between;align-items:center;padding:9px 11px;background:#1d3547;color:#e8f3f7;text-align:left;font-size:.82rem;border:1px solid #2c495d;border-radius:7px}
.map-list button strong{color:#71d4e5;font-size:.72rem;white-space:nowrap}
.map-list button:hover,.map-list button.current{border-color:#46b4c5;background:#24566a}
.map-feedback{background:#68491c;color:#ffe6a5;padding:7px 10px;border-radius:7px;font-size:.8rem;margin-bottom:8px}
footer{font-size:.75rem;color:#b5c9d4;display:flex;flex-wrap:wrap;gap:7px;align-items:center;margin-top:12px}
.legend-dot,.legend-cold{display:inline-block;width:10px;height:10px;border-radius:3px;background:#ffb539}.legend-cold{background:#376ba1;margin-left:9px}.legend-door,.legend-basket{display:inline-block;width:10px;height:5px;margin-left:6px;background:#9af0a8}.legend-basket{background:#ffb053}
@media(max-width:600px){.factory-map{padding:12px;height:96vh}.map-body{gap:8px}.map-plan{max-width:52%}.map-list button{font-size:.72rem;padding:7px}.map-header p{display:none}.map-area{font-size:7px}}
</style>
