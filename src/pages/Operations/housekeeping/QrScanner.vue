<template>
  <!-- 29 Dec 2026: the camera, reading unit QR codes (lib/unit-qr.js). Emits found(text) once. -->
  <Teleport to="body">
    <div class="qs" role="dialog" aria-modal="true" aria-label="Scan unit QR" v-esc="() => { $emit('close') }">
      <div class="qs-head"><b>Scan unit QR</b><button type="button" class="qs-x" aria-label="Close" @click="$emit('close')">×</button></div>
      <div class="qs-frame" v-show="!error"><video ref="video" autoplay muted playsinline></video></div>
      <div class="qs-help">{{ error || 'Point the camera at the sticker in the unit' }}</div>
    </div>
  </Teleport>
</template>

<script>
import jsQR from 'jsqr';

export default {
  emits: ['found', 'close'],
  data() { return { error: '' }; },
  async mounted() {
    this.stopped = false;
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('none');
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
      if (this.stopped) { stream.getTracks().forEach(t => t.stop()); return; }   // closed while the phone was asking
      this.stream = stream;
      const v = this.$refs.video;
      v.srcObject = stream;
      await v.play();
      this.canvas = document.createElement('canvas');
      this.tick();
    } catch (e) {
      this.error = e.name === 'NotAllowedError' ? 'The camera is blocked. Allow the camera for this site, then try again.' : 'Could not open the camera on this device.';
    }
  },
  beforeUnmount() {
    this.stopped = true;
    clearTimeout(this.timer);
    this.stream?.getTracks().forEach(t => t.stop());
  },
  methods: {
    tick() {
      if (this.stopped) return;
      const v = this.$refs.video, c = this.canvas;
      if (v?.videoWidth) {
        const k = Math.min(1, 640 / v.videoWidth);
        c.width = Math.round(v.videoWidth * k); c.height = Math.round(v.videoHeight * k);
        const g = c.getContext('2d', { willReadFrequently: true });
        g.drawImage(v, 0, 0, c.width, c.height);
        const hit = jsQR(g.getImageData(0, 0, c.width, c.height).data, c.width, c.height, { inversionAttempts: 'dontInvert' });
        if (hit?.data) { this.stopped = true; navigator.vibrate?.(80); this.$emit('found', hit.data); return; }
      }
      this.timer = setTimeout(() => this.tick(), 150);
    }
  }
};
</script>

<style scoped>
.qs { position: fixed; inset: 0; z-index: 1200; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 24px; padding: 24px; background: #14161a; color: #fff; }
.qs-head { position: absolute; top: 0; left: 0; right: 0; display: flex; justify-content: space-between; align-items: center; padding: max(16px, env(safe-area-inset-top)) 20px 16px; }
.qs-x { border: 0; background: none; color: #fff; font-size: 28px; line-height: 1; cursor: pointer; padding: 4px 8px; }
.qs-frame { width: min(80vw, 340px); aspect-ratio: 1; border: 3px solid var(--accent); border-radius: 20px; overflow: hidden; background: #000; }
.qs-frame video { width: 100%; height: 100%; object-fit: cover; }
.qs-help { max-width: 320px; text-align: center; color: #c9ccd2; font-size: 14px; }
</style>
