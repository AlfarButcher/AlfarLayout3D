<script setup>
import BaseButton from '../atoms/BaseButton.vue';

defineProps({ room: { type: Object, required: true } });
</script>

<template>
  <BaseButton :title="`${room.p} × ${room.l} × ${room.t} m`">
    {{ room.name }}
  </BaseButton>
</template>
