<template>
  <!-- Add or edit one picture of the ads on Portfolio > Guest QR. The page keeps it until Save -->
  <div class="modal-back" @click.self="$emit('close')" v-esc="() => $emit('close')">
    <form class="modal gs-dialog" role="dialog" aria-modal="true" :aria-label="heading" novalidate @submit.prevent="done">
      <h2>{{ heading }}</h2>
      <PicField ref="pic" tall :img="slide?.img" :property-id="propertyId" hint="JPG or PNG. Best upright, 1080 x 1920, like a phone story." />
      <span class="gs-bad" v-if="errors.img" role="alert">{{ errors.img }}</span>
      <div class="field"><label for="sdName">Name</label><input class="input" id="sdName" ref="name" v-model="f.name" :maxlength="max.name" placeholder="e.g. Raya promotion" :aria-invalid="!!errors.name || null"><span class="gs-bad" v-if="errors.name" role="alert">{{ errors.name }}</span><span class="help" v-else>Guests don't see it. Screen readers read it out.</span></div>
      <div class="field"><label>Button on the picture</label><OptionPicker v-model="f.go" :options="ways" label="Button on the picture" /><span class="gs-bad" v-if="f.go === 'shop' && shopClosed" role="status">Guests don't see this button yet: {{ shopClosed }}. Fix it in the Shop tab.</span></div>
      <div class="field" v-if="f.go === 'web'"><label for="sdUrl">Web address</label><input class="input" id="sdUrl" ref="url" v-model="f.url" :maxlength="max.link" placeholder="https://…" :aria-invalid="!!errors.url || null"><span class="gs-bad" v-if="errors.url" role="alert">{{ errors.url }}</span></div>
      <div class="notice error" v-if="errors.all" role="alert">{{ errors.all }}</div>
      <div class="modal-foot"><button type="button" class="btn" @click="$emit('close')">Cancel</button><button class="btn btn-primary" :disabled="busy">{{ busy ? 'Adding the picture…' : slide ? 'Update' : 'Add' }}</button></div>
    </form>
  </div>
</template>

<script>
import OptionPicker from '@/components/OptionPicker.vue';
import PicField from './PicField.vue';
import { MAX, webLink } from '@/lib/guest-page.js';
export default {
  components: { OptionPicker, PicField },
  props: { slide: { type: Object, default: null }, propertyId: { type: String, required: true }, shopClosed: { type: String, default: '' } },
  emits: ['close', 'done'],
  data() {
    const go = this.slide?.go || '', web = go && go !== 'shop';
    return { f: { name: this.slide?.name || '', go: web ? 'web' : go, url: web ? go : '' }, errors: {}, busy: false, max: MAX,
      ways: [{ value: '', label: 'No button' }, { value: 'shop', label: 'Open the shop' }, { value: 'web', label: 'Open a web page' }] };
  },
  computed: { heading() { return this.slide ? 'Edit picture' : 'Add picture'; } },
  watch: { f: { deep: true, handler() { this.errors = {}; } } },
  mounted() { this.opener = document.activeElement; this.$refs.name.focus(); },
  unmounted() { this.opener?.focus?.(); },
  methods: {
    async done() {
      if (this.busy) return;
      const name = this.f.name.trim(), url = webLink(this.f.url);
      this.errors = { img: this.$refs.pic.shown ? '' : 'Choose a picture.', name: name ? '' : 'Write a name.', url: this.f.go === 'web' && !url ? 'Write the full address, starting with https://' : '' };
      if (this.errors.img) return;
      if (this.errors.name) return this.$refs.name.focus();
      if (this.errors.url) return this.$refs.url.focus();
      this.busy = true;
      try { this.$emit('done', { name, go: this.f.go === 'web' ? url : this.f.go, img: await this.$refs.pic.keep() }); }
      catch (e) { this.errors = { all: e.message }; }
      this.busy = false;
    }
  }
};
</script>
