<template>
  <RouterView v-if="$route.meta.public" />
  <!-- Nothing until the address is known: before that every page looked private and the sidebar flashed on /apply -->
  <AppShell v-else-if="$route.matched.length" />
  <ConfirmDialog />
</template>

<script>
import AppShell from './components/AppShell.vue';
import ConfirmDialog from './components/ConfirmDialog.vue';
export default { components: { AppShell, ConfirmDialog } };
</script>
