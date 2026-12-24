<script setup>
import BaseButton from '../atoms/BaseButton.vue';
import { CRATE_SPECS } from '../../config/abf.js';

defineProps({ selectedType: { type: String, required: true } });
defineEmits(['change']);
</script>

<template>
  <div class="type-selector">
    <BaseButton
      v-for="(spec, key) in CRATE_SPECS"
      :key="key"
      variant="type"
      :class="{ active: selectedType === key }"
      :aria-pressed="selectedType === key"
      @click="$emit('change', key)"
    >
      {{ spec.label }} (T: {{ spec.t * 100 }}cm)
    </BaseButton>
  </div>
</template>
