<template>
  <!-- Portfolio > Guest QR > Ads (31 Dec 2026): the pictures guests see after a scan. `ads` is the page's own object: changed here, saved by the page's Save -->
  <div class="gs">
    <section class="card">
      <div class="gs-switch"><div><h2 id="gaOn">Ads after scanning</h2><p class="help">In every property, each time a guest opens the page. {{ ads.on ? ads.slides.length ? 'On now.' : 'Add a picture to start.' : 'Off now.' }}</p></div>
        <button type="button" class="toggle" :class="{ on: ads.on }" role="switch" :aria-checked="String(ads.on)" aria-labelledby="gaOn" @click="ads.on = !ads.on"></button></div>
      <div class="gs-two">
        <div class="field"><label for="gaSecs">Show for (seconds)</label><input class="input" type="number" id="gaSecs" min="3" :max="max.secs" :value="ads.secs" @change="time('secs', $event, 3, max.secs)"><span class="help">All pictures together{{ ads.slides.length > 1 ? `: ${each} seconds each` : '' }}.</span></div>
        <div class="field"><label for="gaSkip">Can skip after (seconds)</label><input class="input" type="number" id="gaSkip" min="0" :max="ads.secs" :value="ads.skip" @change="time('skip', $event, 0, ads.secs)"><span class="help">{{ ads.skip >= ads.secs ? 'Guests can\'t skip.' : ads.skip ? 'Before that they see a countdown.' : 'At once.' }}</span></div>
      </div>
    </section>
    <section class="card">
      <div class="card-head"><h2>Pictures</h2><button type="button" class="btn" :disabled="ads.slides.length >= max.slides" @click="dialog = { slide: null }">Add picture</button></div>
      <p class="help">{{ ads.slides.length ? `Shown one after another, ${max.slides} at most.` : 'No pictures yet.' }}</p>
      <ul class="gs-list" v-if="ads.slides.length"><li v-for="(s, i) in ads.slides" :key="s.id">
        <img :src="url(s.img)" alt="" width="56" height="56">
        <span class="gs-name"><b>{{ s.name }}</b><small>{{ s.go === 'shop' ? shopClosed ? `No button now: ${shopClosed}` : 'Opens the shop' : s.go || 'No button' }}</small></span>
        <span class="gs-acts">
          <button type="button" :disabled="!i" title="Move up" :aria-label="`Move ${s.name} up`" @click="up(i)"><Icon name="up" /></button>
          <button type="button" title="Edit" :aria-label="`Edit ${s.name}`" @click="dialog = { slide: s }"><Icon name="pencil" /></button>
          <button type="button" class="del" title="Delete" :aria-label="`Delete ${s.name}`" @click="remove(s)"><Icon name="trash" /></button></span></li></ul>
    </section>
    <SlideDialog v-if="dialog" :slide="dialog.slide" :shop-closed="shopClosed" :property-id="propertyId" @close="dialog = null" @done="keep" />
  </div>
</template>

<script>
import SlideDialog from './SlideDialog.vue';
import { imageUrl } from '@/lib/guest-qr.js';
import { MAX, newCode } from '@/lib/guest-page.js';
import { askConfirm } from '@/lib/confirm.js';

export default {
  components: { SlideDialog },
  props: { ads: { type: Object, required: true }, propertyId: { type: String, required: true }, shopClosed: { type: String, default: '' } },
  data: () => ({ dialog: null, max: MAX }),
  computed: { each() { return +(this.ads.secs / this.ads.slides.length).toFixed(1); } },
  methods: {
    url: imageUrl,
    // What was typed, brought inside the limits
    time(key, e, min, max) {
      const n = Math.round(Number(e.target.value));
      if (e.target.value !== '' && Number.isFinite(n)) this.ads[key] = Math.min(max, Math.max(min, n));
      if (this.ads.skip > this.ads.secs) this.ads.skip = this.ads.secs;
      e.target.value = this.ads[key];
    },
    keep(data) { if (this.dialog.slide) Object.assign(this.dialog.slide, data); else this.ads.slides.push({ id: newCode(), ...data }); this.dialog = null; },
    up(i) { const a = this.ads.slides; [a[i - 1], a[i]] = [a[i], a[i - 1]]; },
    async remove(s) { if (await askConfirm({ title: 'Delete this picture?', message: `Guests stop seeing "${s.name}" after you press Save.`, confirmText: 'Delete', danger: true })) this.ads.slides = this.ads.slides.filter(x => x !== s); }
  }
};
</script>
