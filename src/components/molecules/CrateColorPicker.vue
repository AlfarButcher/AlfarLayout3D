<script setup>
import { crateColors } from '../../config/abf.js';

defineProps({ selectedColor: { type: String, required: true } });
defineEmits(['change']);
</script>

<template>
  <div class="color-picker">
    <span>Warna:</span>
    <button
      v-for="color in crateColors"
      :key="color.name"
      type="button"
      :style="{ backgroundColor: color.hex }"
      :class="['color-dot', { selected: selectedColor === color.hex }]"
      :title="color.name"
      :aria-label="color.name"
      :aria-pressed="selectedColor === color.hex"
      @click="$emit('change', color.hex)"
    ></button>
  </div>
</template>
