<template>
  <!-- The picture in ProductDialog and SlideDialog. Shrunk here; kept on the server only when the dialog is confirmed (keep()) -->
  <div><div class="gs-pic" :class="{ tall }">
    <img v-if="shown" :src="shown" alt=""><span v-else class="gs-none"><Icon name="image" /></span>
    <div><button type="button" class="btn" :disabled="reading" @click="$refs.file.click()">{{ reading ? 'Reading…' : shown ? 'Change picture' : 'Choose picture' }}</button><span class="help">{{ hint }}</span></div>
    <input ref="file" type="file" accept="image/*" hidden @change="pick"></div>
    <span class="gs-bad" v-if="error" role="alert">{{ error }}</span></div>
</template>

<script>
import { shrinkImage } from '@/lib/image-shrink.js';
import { imageUrl, keepImage } from '@/lib/guest-qr.js';
export default {
  props: { img: { type: String, default: '' }, propertyId: { type: String, required: true }, hint: { type: String, default: '' }, tall: Boolean },
  data: () => ({ data: '', reading: false, error: '' }),
  computed: { shown() { return this.data || (this.img ? imageUrl(this.img) : ''); } },
  methods: {
    async pick(e) {
      const file = e.target.files[0]; e.target.value = '';
      if (!file) return;
      this.reading = true; this.error = '';
      try { this.data = (await shrinkImage(file)).data; } catch (x) { this.error = x.message; }
      this.reading = false;
    },
    // The id of the picture to save; '' = none
    async keep() { return this.data ? keepImage(this.propertyId, this.data) : this.img; }
  }
};
</script>
