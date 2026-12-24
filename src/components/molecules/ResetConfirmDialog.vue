<script setup>
import { ref, onMounted, onBeforeUnmount } from 'vue';
import BaseButton from '../atoms/BaseButton.vue';

defineProps({
  roomName: { type: String, required: true },
  count: { type: Number, required: true },
  evaporatorCount: { type: Number, default: 0 },
});
defineEmits(['cancel', 'confirm']);

const dialog = ref(null);

onMounted(() => dialog.value.showModal());
onBeforeUnmount(() => dialog.value?.close());
</script>

<template>
  <dialog
    ref="dialog"
    class="reset-dialog"
    aria-labelledby="reset-title"
    aria-describedby="reset-description"
    @cancel.prevent="$emit('cancel')"
  >
    <h2 id="reset-title">Reset isi {{ roomName }}?</h2>
    <p id="reset-description">
      Seluruh {{ count }} keranjang dan {{ evaporatorCount }} evaporator di ruangan ini akan dihapus dari layout dan penyimpanan lokal.
    </p>
    <div class="dialog-actions">
      <BaseButton autofocus @click="$emit('cancel')">Batal</BaseButton>
      <BaseButton variant="danger" @click="$emit('confirm')">Reset Isi</BaseButton>
    </div>
  </dialog>
</template>

<style scoped>
.reset-dialog {
  box-sizing: border-box;
  width: min(420px, calc(100% - 2rem));
  padding: 1.5rem;
  border: 1px solid #334155;
  border-radius: 16px;
  background: #1e293b;
  color: #f8fafc;
}

.reset-dialog::backdrop {
  background: rgba(15, 23, 42, 0.75);
  backdrop-filter: blur(4px);
}

.reset-dialog h2 {
  margin: 0 0 0.75rem;
  font-size: 1.25rem;
}

.reset-dialog p {
  color: #cbd5e1;
  line-height: 1.5;
  margin: 0 0 1.5rem;
}

.dialog-actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.75rem;
}
</style>
