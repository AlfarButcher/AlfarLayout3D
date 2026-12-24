<script setup>
import BaseButton from '../atoms/BaseButton.vue';
import CrateTypeSelector from '../molecules/CrateTypeSelector.vue';
import CrateColorPicker from '../molecules/CrateColorPicker.vue';
import { EVAPORATOR_SPECS, getEvaporatorSpec } from '../../config/evaporators.js';

const millimeters = new Intl.NumberFormat('id-ID');

defineProps({
  room: { type: Object, required: true },
  factoryMode: Boolean,
  count: { type: Number, required: true },
  evaporatorCount: { type: Number, required: true },
  selectedObject: { type: String, required: true },
  selectedEvaporatorType: { type: String, required: true },
  placementFeedback: { type: String, default: '' },
  navigationFeedback: { type: String, default: '' },
  playerAvailable: Boolean,
  sideways: Boolean,
  viewMode: { type: String, required: true },
  selectedType: { type: String, required: true },
  selectedColor: { type: String, required: true },
  mode: { type: String, required: true },
  storageStatus: { type: String, default: 'idle' },
});
defineEmits(['back', 'object-change', 'evaporator-change', 'type-change', 'color-change', 'add', 'remove', 'clear', 'export', 'sideways', 'entrance', 'view-change', 'factory-back']);
</script>

<template>
  <div class="hud-container interior-hud">
    <div class="editor-header">
      <div class="room-summary">
        <BaseButton class="back-button" @click="$emit('back')">← Tampak luar</BaseButton>
        <BaseButton v-if="factoryMode" class="back-button" variant="primary" @click="$emit('factory-back')">↩ Produksi</BaseButton>
        <div class="room-title">
          <strong>{{ room.name }}</strong>
          <span>{{ room.p }} × {{ room.l }} × {{ room.t }} m</span>
        </div>
      </div>
      <div class="player-panel" aria-label="Kontrol orang">
        <div class="player-details">
          <strong>{{ playerAvailable ? 'Pandangan' : 'Akses terhalang' }}</strong>
          <span>Badan 170 × 50 × 30 cm</span>
        </div>
        <div class="segmented view-switch">
          <BaseButton :disabled="!playerAvailable" :variant="viewMode === 'TPP' ? 'primary' : 'secondary'" :aria-pressed="viewMode === 'TPP'" @click="$emit('view-change', 'TPP')">TPP</BaseButton>
          <BaseButton :disabled="!playerAvailable" :variant="viewMode === 'FPP' ? 'primary' : 'secondary'" :aria-pressed="viewMode === 'FPP'" @click="$emit('view-change', 'FPP')">FPP <kbd>V</kbd></BaseButton>
        </div>
        <BaseButton :disabled="!playerAvailable" :variant="sideways ? 'primary' : 'secondary'" :aria-pressed="sideways" @click="$emit('sideways')">
          {{ sideways ? 'Menyamping' : 'Jalan normal' }} <kbd>E</kbd>
        </BaseButton>
        <BaseButton @click="$emit('entrance')">Ke pintu</BaseButton>
      </div>
      <div class="editor-stats" aria-label="Isi ruangan">
        <div class="stat"><span>Keranjang</span><strong>{{ count }}</strong></div>
        <div class="stat"><span>Evaporator</span><strong>{{ evaporatorCount }}</strong></div>
        <div v-if="storageStatus === 'saved'" class="save-status status-ok"><span class="status-dot"></span>Tersimpan</div>
        <div v-else-if="storageStatus === 'error'" class="save-status status-error">Gagal menyimpan</div>
      </div>
    </div>

    <div class="editor-bottom">
      <div v-if="navigationFeedback || placementFeedback" role="status" class="placement-feedback">{{ navigationFeedback || placementFeedback }}</div>
      <section class="editor-dock" aria-label="Kontrol layout">
        <div class="dock-row">
          <div class="dock-group">
            <span class="group-label">Mode</span>
            <div class="segmented">
              <BaseButton :variant="mode === 'add' ? 'primary' : 'secondary'" :aria-pressed="mode === 'add'" @click="$emit('add')">
                + Tambah <kbd>T</kbd>
              </BaseButton>
              <BaseButton :variant="mode === 'delete' ? 'danger' : 'secondary'" :aria-pressed="mode === 'delete'" @click="$emit('remove')">
                − Hapus <kbd>Q</kbd>
              </BaseButton>
            </div>
          </div>

          <div v-if="mode === 'add'" class="dock-group">
            <span class="group-label">Objek</span>
            <div class="segmented">
              <BaseButton :variant="selectedObject === 'crate' ? 'primary' : 'secondary'" :aria-pressed="selectedObject === 'crate'" @click="$emit('object-change', 'crate')">
                Keranjang
              </BaseButton>
              <BaseButton :variant="selectedObject === 'evaporator' ? 'primary' : 'secondary'" :aria-pressed="selectedObject === 'evaporator'" @click="$emit('object-change', 'evaporator')">
                Evaporator
              </BaseButton>
            </div>
          </div>

          <div v-if="mode === 'add' && selectedObject === 'crate'" class="dock-group crate-settings">
            <span class="group-label">Tipe &amp; warna</span>
            <div class="crate-options">
              <CrateTypeSelector :selected-type="selectedType" @change="$emit('type-change', $event)" />
              <CrateColorPicker :selected-color="selectedColor" @change="$emit('color-change', $event)" />
            </div>
          </div>
          <div v-else-if="mode === 'add'" class="dock-group evaporator-settings">
            <span class="group-label">Tipe evaporator</span>
            <div class="evaporator-options">
              <div class="segmented">
                <BaseButton
                  v-for="(spec, type) in EVAPORATOR_SPECS"
                  :key="type"
                  :variant="selectedEvaporatorType === type ? 'primary' : 'secondary'"
                  :aria-pressed="selectedEvaporatorType === type"
                  @click="$emit('evaporator-change', type)"
                >{{ spec.fans }} kipas</BaseButton>
              </div>
              <strong>{{ [getEvaporatorSpec(selectedEvaporatorType).p, getEvaporatorSpec(selectedEvaporatorType).l, getEvaporatorSpec(selectedEvaporatorType).t].map((size) => millimeters.format(size * 1000)).join(' × ') }} mm</strong>
            </div>
          </div>

          <div class="dock-group layout-actions">
            <span class="group-label">Layout</span>
            <div class="action-buttons">
              <BaseButton :disabled="count + evaporatorCount === 0" @click="$emit('export')">Export JSON</BaseButton>
              <BaseButton class="reset-button" :disabled="count + evaporatorCount === 0" @click="$emit('clear')">Reset Isi</BaseButton>
            </div>
          </div>
        </div>
        <div class="dock-help">
          <span v-if="mode === 'delete'" class="action-tip"><strong>Klik</strong> objek merah untuk menghapus</span>
          <span v-else-if="selectedObject === 'evaporator'" class="action-tip"><strong>Klik</strong> dinding belakang atau samping untuk memasang</span>
          <span v-else class="action-tip"><strong>Klik</strong> lantai/keranjang untuk menaruh atau menumpuk</span>
          <div class="shortcut-tips">
            <span><kbd>WASD</kbd> Berjalan</span>
            <span><kbd>Drag</kbd> Kamera</span>
            <span><kbd>E</kbd> Miring</span>
            <span><kbd>V</kbd> Ganti view</span>
            <span v-if="mode === 'add' && selectedObject === 'crate'"><kbd>R</kbd> Putar</span>
            <span v-if="mode === 'delete' || selectedObject === 'crate'"><kbd>Shift + tahan klik</kbd> Bulk</span>
          </div>
        </div>
      </section>
    </div>
  </div>
</template>

<style scoped>
.interior-hud {
  padding: 14px;
  box-sizing: border-box;
  gap: 14px;
}

.editor-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 10px;
  flex-wrap: wrap;
}

.room-summary,
.player-panel,
.editor-stats,
.editor-dock {
  pointer-events: auto;
  color: #e2e8f0;
  background: rgba(15, 23, 42, 0.94);
  border: 1px solid #334155;
  border-radius: 12px;
  box-shadow: 0 8px 26px rgba(0, 0, 0, 0.23);
}

.room-summary {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 8px;
}

.back-button { white-space: nowrap; }
.room-title { display: flex; flex-direction: column; gap: 3px; padding-right: 8px; }
.room-title strong { font-size: 1rem; color: #f8fafc; }
.room-title span { color: #94a3b8; font-size: 0.75rem; white-space: nowrap; }

.player-panel { display: flex; align-items: center; gap: 8px; padding: 8px; flex-wrap: wrap; }
.player-details { display: flex; flex-direction: column; gap: 3px; }
.player-details strong { font-size: 0.86rem; }
.player-details span { color: #94a3b8; font-size: 0.7rem; }
.player-panel button { font-size: 0.78rem; white-space: nowrap; padding: 8px 9px; }
.editor-stats { display: flex; align-items: center; padding: 9px 12px; gap: 14px; }
.stat { display: flex; flex-direction: column; gap: 2px; min-width: 64px; }
.stat span { color: #94a3b8; font-size: 0.7rem; }
.stat strong { font-size: 1.25rem; color: #f8fafc; font-variant-numeric: tabular-nums; }
.save-status { display: flex; align-items: center; gap: 5px; font-size: 0.75rem; white-space: nowrap; }
.status-dot { width: 6px; height: 6px; border-radius: 50%; background: #4ade80; }

.editor-bottom { display: flex; flex-direction: column; align-items: center; gap: 8px; }
.placement-feedback {
  color: #fde68a;
  background: rgba(15, 23, 42, 0.94);
  border: 1px solid #854d0e;
  border-radius: 8px;
  padding: 8px 12px;
  font-size: 0.8rem;
  text-align: center;
}

.editor-dock { max-width: 100%; box-sizing: border-box; padding: 10px 12px 0; }
.dock-row { display: flex; align-items: flex-start; flex-wrap: wrap; gap: 10px 16px; }
.dock-group { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.group-label { color: #94a3b8; font-size: 0.7rem; font-weight: 600; }
.segmented, .action-buttons, .crate-options { display: flex; flex-wrap: wrap; align-items: center; gap: 4px; }
.segmented { padding: 3px; border: 1px solid #334155; background: #0b1220; border-radius: 8px; }
.segmented button, .action-buttons button { font-size: 0.82rem; white-space: nowrap; padding: 8px 10px; }
.segmented .btn-secondary { background: transparent; color: #cbd5e1; }
.segmented .btn-secondary:hover { background: #334155; }
.crate-options { gap: 9px; }
.evaporator-options { display: flex; gap: 9px; align-items: center; flex-wrap: wrap; }
.evaporator-settings strong { font-size: 0.84rem; white-space: nowrap; }
.layout-actions { margin-left: auto; }
.reset-button { color: #fecaca; }
.reset-button:hover:not(:disabled) { background: #7f1d1d; }
.dock-help { display: flex; justify-content: space-between; flex-wrap: wrap; align-items: center; gap: 8px 18px; border-top: 1px solid #334155; padding: 9px 0; margin-top: 10px; font-size: 0.74rem; color: #94a3b8; }
.action-tip { color: #e2e8f0; }
.shortcut-tips { display: flex; align-items: center; flex-wrap: wrap; gap: 7px 12px; }
.shortcut-tips span { white-space: nowrap; }
kbd { display: inline-block; color: #cbd5e1; background: #0b1220; border: 1px solid #475569; border-radius: 4px; padding: 1px 4px; font-family: inherit; font-size: 0.68rem; }

@media (max-width: 700px) {
  .interior-hud { padding: 8px; }
  .editor-header { gap: 6px; }
  .editor-stats { gap: 10px; }
  .player-panel { gap: 6px; }
  .editor-dock { width: 100%; padding: 8px 9px 0; }
  .dock-row { gap: 8px 12px; }
  .layout-actions { margin-left: 0; }
  .dock-help { gap: 6px; }
}
</style>
