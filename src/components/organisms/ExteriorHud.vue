<script setup>
import BaseButton from '../atoms/BaseButton.vue';

defineProps({ room: { type: Object, required: true }, factoryMode: Boolean });
defineEmits(['back', 'enter']);
</script>

<template>
  <div class="hud-container">
    <div class="hud-top">
      <BaseButton @click="$emit('back')">{{ factoryMode ? '← Kembali ke produksi' : '← Ganti Ruangan' }}</BaseButton>
      <div class="badge">
        Tampak Luar: <strong>{{ room.name }}</strong>
        ({{ room.p }}m × {{ room.l }}m × {{ room.t }}m)
      </div>
    </div>
    <div class="hud-bottom">
      <p class="hint">Geser layar ke kiri/kanan untuk memutar ruangan secara horizontal</p>
      <BaseButton variant="primary" @click="$emit('enter')">Masuk ke Dalam Ruangan →</BaseButton>
    </div>
  </div>
</template>
