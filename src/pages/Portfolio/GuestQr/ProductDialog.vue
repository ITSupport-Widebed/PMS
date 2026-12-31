<template>
  <!-- Add or edit one product of the shop on Portfolio > Guest QR. The page keeps it until Save -->
  <div class="modal-back" @click.self="$emit('close')" v-esc="() => $emit('close')">
    <form class="modal gs-dialog" role="dialog" aria-modal="true" :aria-label="heading" novalidate @submit.prevent="done">
      <h2>{{ heading }}</h2>
      <PicField ref="pic" :img="item?.img" :property-id="propertyId" hint="JPG or PNG. A square photo looks best." />
      <div class="field"><label for="pdName">Name</label><input class="input" id="pdName" ref="name" v-model="f.name" :maxlength="max.name" placeholder="e.g. Widebed T-shirt" :aria-invalid="!!errors.name || null"><span class="gs-bad" v-if="errors.name" role="alert">{{ errors.name }}</span></div>
      <div class="field"><label for="pdPrice">Price (RM)</label><input class="input" id="pdPrice" ref="price" v-model="f.price" inputmode="decimal" placeholder="e.g. 39.90" :aria-invalid="!!errors.price || null"><span class="gs-bad" v-if="errors.price" role="alert">{{ errors.price }}</span></div>
      <div class="field"><label for="pdOpts">Sizes or colours (optional)</label><input class="input" id="pdOpts" v-model="f.opts" placeholder="e.g. S, M, L, XL"><span class="help">With a comma between them. All have the same price.</span></div>
      <div class="field"><label for="pdAbout">Description (optional)</label><textarea class="input" id="pdAbout" rows="3" v-model="f.about" :maxlength="max.about"></textarea></div>
      <label class="gs-check"><input type="checkbox" v-model="f.out">Sold out</label>
      <div class="notice error" v-if="errors.all" role="alert">{{ errors.all }}</div>
      <div class="modal-foot"><button type="button" class="btn" @click="$emit('close')">Cancel</button><button class="btn btn-primary" :disabled="busy">{{ busy ? 'Adding the picture…' : item ? 'Update' : 'Add' }}</button></div>
    </form>
  </div>
</template>

<script>
import PicField from './PicField.vue';
import { MAX, cleanOpts, senOf } from '@/lib/guest-page.js';
export default {
  components: { PicField },
  props: { item: { type: Object, default: null }, propertyId: { type: String, required: true } },
  emits: ['close', 'done'],
  data() { const i = this.item; return { f: { name: i?.name || '', price: i ? (i.price / 100).toFixed(2) : '', opts: i?.opts.join(', ') || '', about: i?.about || '', out: !!i?.out }, errors: {}, busy: false, max: MAX }; },
  computed: { heading() { return this.item ? 'Edit product' : 'Add product'; } },
  watch: { f: { deep: true, handler() { this.errors = {}; } } },
  mounted() { this.opener = document.activeElement; this.$refs.name.focus(); },
  unmounted() { this.opener?.focus?.(); },
  methods: {
    async done() {
      if (this.busy) return;
      const name = this.f.name.trim(), price = senOf(this.f.price);
      this.errors = { name: name ? '' : 'Write a name.', price: price > 0 ? '' : 'Write a price, such as 39.90.' };
      if (this.errors.name) return this.$refs.name.focus();
      if (this.errors.price) return this.$refs.price.focus();
      this.busy = true;
      try { this.$emit('done', { name, price, opts: cleanOpts(this.f.opts), about: this.f.about.trim(), out: this.f.out, img: await this.$refs.pic.keep() }); }
      catch (e) { this.errors = { all: e.message }; }
      this.busy = false;
    }
  }
};
</script>
