<template>
  <div class="df">
    <CameraPhotos :model-value="modelValue.photos" :max="4" required upload @update:model-value="put({ photos: $event })" />
    <div class="df-chips" role="group" aria-label="Room" ref="rooms">
      <button type="button" v-for="r in ROOMS" :key="r" :class="{ on: r === modelValue.room }" :aria-pressed="String(r === modelValue.room)" @click="put({ room: r })">{{ r }}</button>
    </div>
    <textarea class="input" :value="modelValue.remark" maxlength="500" aria-label="Remark" placeholder="What is wrong?" @input="put({ remark: $event.target.value })"></textarea>
    <div class="df-chips" role="group" aria-label="Common problems">
      <button type="button" v-for="w in WORDS" :key="w" @click="add(w)">{{ w }}</button>
    </div>
    <div class="df-hint" role="status" v-if="hint && !bare">{{ hint }}</div>
    <div class="df-two" v-if="!bare">
      <button type="button" class="btn" v-if="cancel" @click="$emit('cancel')">Cancel</button>
      <button type="button" class="btn btn-primary" @click="$emit('save')">Save defect</button>
    </div>
  </div>
</template>

<script>
// A new defect: photos, room, remark (UnitInspection.vue, on the Inspect and Fixes steps). v-model = { photos, room, remark }.
// bare: no buttons here, the page has them.
import { ROOMS, WORDS } from '@/lib/unit-inspections.js';
import CameraPhotos from '@/components/CameraPhotos.vue';

export default {
  components: { CameraPhotos },
  props: { modelValue: { type: Object, required: true }, hint: { type: String, default: '' }, cancel: { type: Boolean, default: false }, bare: { type: Boolean, default: false } },
  emits: ['update:modelValue', 'save', 'cancel'],
  data: () => ({ ROOMS, WORDS }),
  watch: { 'modelValue.room'() { this.$nextTick(this.showRoom); } },
  mounted() { this.showRoom(); },
  methods: {
    put(o) { this.$emit('update:modelValue', { ...this.modelValue, ...o }); },
    add(w) { const t = this.modelValue.remark.trim(); this.put({ remark: (t ? `${t}, ${w.toLowerCase()}` : w).slice(0, 500) }); },
    // The rooms don't fit on one line: bring the chosen one into view
    showRoom() { const row = this.$refs.rooms, on = row?.querySelector('.on'); if (on) row.scrollLeft = on.offsetLeft - row.offsetLeft - (row.clientWidth - on.offsetWidth) / 2; }
  }
};
</script>

<style scoped>
.df { display: grid; gap: 12px; min-width: 0; }
.df-chips { display: flex; gap: 8px; overflow-x: auto; scrollbar-width: none; margin: 0 -14px; padding: 2px 14px; }
.df-chips::-webkit-scrollbar { display: none; }
.df-chips button { flex: none; height: 42px; padding: 0 14px; border: 1px solid var(--border); border-radius: 999px; background: var(--surface); color: var(--text-2); font-weight: 600; font-size: .8125rem; }
.df-chips button.on { background: var(--text); border-color: var(--text); color: var(--surface); }
.df-hint { color: var(--red); font-weight: 600; font-size: .875rem; }
.df-two { display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; gap: 10px; }
.df-two .btn { min-height: 48px; }
</style>
