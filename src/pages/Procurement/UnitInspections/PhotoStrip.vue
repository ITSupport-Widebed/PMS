<template>
  <div class="ps" :class="{ all }" v-if="photos.length">
    <button type="button" v-for="(p, i) in (all ? photos : photos.slice(0, 1))" :key="p.id" :aria-label="`Open ${label || 'photo'}`" @click="$emit('open', photos, i)">
      <img v-if="src(p)" :src="src(p)" alt=""><span class="ps-wait" v-else>In Drive</span>
      <span class="ps-tag" v-if="label">{{ label }}</span>
      <span class="ps-more" v-if="!all && photos.length > 1">{{ photos.length }}</span>
    </button>
  </div>
</template>

<script>
// Small saved photos (UnitInspection.vue): the first one with how many there are, or every one with `all`.
// src(photo) gives the picture's data, '' while it is still coming from Google Drive.
export default {
  props: { photos: { type: Array, required: true }, src: { type: Function, required: true }, label: { type: String, default: '' }, all: { type: Boolean, default: false } },
  emits: ['open']
};
</script>

<style scoped>
.ps { display: flex; flex-wrap: wrap; gap: 8px; flex: none; }
.ps button { position: relative; width: 96px; height: 96px; padding: 0; border: 1px solid var(--border); border-radius: 10px; overflow: hidden; background: var(--hover); cursor: zoom-in; }
.ps img { width: 100%; height: 100%; object-fit: cover; display: block; }
.ps-wait { color: var(--muted); font-size: .75rem; }
.ps-tag, .ps-more { position: absolute; color: #fff; background: rgba(0, 0, 0, .6); border-radius: 5px; padding: 1px 6px; font-size: .75rem; }
.ps-tag { left: 4px; bottom: 4px; } .ps-more { right: 4px; top: 4px; }
</style>
