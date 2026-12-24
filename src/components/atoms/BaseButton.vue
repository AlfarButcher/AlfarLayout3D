<script setup>
defineProps({
  variant: { type: String, default: 'secondary' },
});
</script>

<template>
  <button type="button" :class="'btn-' + variant">
    <slot />
  </button>
</template>
