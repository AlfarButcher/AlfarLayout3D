<script setup>
import { ROOM_SPECS } from '../../config/abf.js';
import RoomOption from '../molecules/RoomOption.vue';

defineEmits(['select']);
</script>

<template>
  <div class="overview-hud">
    <header class="overview-heading">
      <h1>Air Blast Freezer</h1>
      <span>Pilih ruangan 3D</span>
    </header>
    <section class="overview-controls" aria-label="Pilihan ruangan">
      <div class="quick-select">
        <RoomOption
          v-for="(room, key) in ROOM_SPECS"
          :key="key"
          :room="room"
          @click="$emit('select', key)"
        />
      </div>
      <p>Klik ruangan untuk membuka · Drag untuk memutar · Scroll untuk zoom</p>
    </section>
  </div>
</template>

<style scoped>
.overview-hud {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  align-items: center;
  padding: 18px;
  box-sizing: border-box;
  pointer-events: none;
  color: #f8fafc;
}
.overview-heading {
  align-self: flex-start;
  background: rgba(15, 23, 42, 0.91);
  border: 1px solid #334155;
  border-radius: 12px;
  padding: 12px 16px;
}
.overview-heading h1 { font-size: 1.15rem; margin: 0 0 4px; }
.overview-heading span { font-size: 0.8rem; color: #94a3b8; }
.overview-controls {
  pointer-events: auto;
  max-width: 100%;
  padding: 10px 14px;
  border-radius: 12px;
  border: 1px solid #334155;
  background: rgba(15, 23, 42, 0.94);
  box-sizing: border-box;
  text-align: center;
}
.quick-select { display: flex; justify-content: center; flex-wrap: wrap; gap: 8px; }
.quick-select button { min-width: 90px; }
.quick-select button:hover { background: #2563eb; }
.overview-controls p { margin: 9px 0 0; color: #aebed0; font-size: 0.8rem; line-height: 1.4; }
@media (max-width: 600px) {
  .overview-hud { padding: 10px; }
  .quick-select button { min-width: 75px; }
}
</style>
