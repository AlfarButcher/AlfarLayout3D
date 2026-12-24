<script setup>
import { ref } from 'vue';
import ViewerTemplate from '../components/templates/ViewerTemplate.vue';
import FactoryViewer from '../components/organisms/FactoryViewer.vue';
import Abf3dViewer from '../components/organisms/Abf3dViewer.vue';

const activeAbf=ref(null);
const resumeArea=ref('ruang-ganti-apd');
const resumeView=ref('TPP');

function editAbf({roomKey,areaId,viewMode}){
  resumeArea.value=areaId;
  resumeView.value=viewMode;
  activeAbf.value=roomKey;
}
</script>

<template>
  <ViewerTemplate>
    <Abf3dViewer v-if="activeAbf" :initial-room="activeAbf" factory-mode @back-factory="activeAbf=null" />
    <FactoryViewer v-else :initial-area="resumeArea" :initial-view="resumeView" @edit-abf="editAbf" />
  </ViewerTemplate>
</template>
