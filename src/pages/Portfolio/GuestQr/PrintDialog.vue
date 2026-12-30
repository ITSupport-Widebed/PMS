<template>
  <!-- Portfolio > Guest QR (29 Dec 2026): the A4 pages before printing. The frame holds the very document that is printed (lib/guest-qr.js). -->
  <div class="modal-back" @click.self="$emit('close')" v-esc="() => $emit('close')">
    <div class="modal pd" role="dialog" aria-modal="true" aria-label="Print preview">
      <div class="pd-head"><h2>Print preview</h2><span class="help">{{ cards.length }} {{ cards.length === 1 ? 'card' : 'cards' }}, {{ pages }} A4 {{ pages === 1 ? 'page' : 'pages' }}</span></div>
      <div class="notice warn" v-if="test">These codes open a test address, so guests can't use them. Print the real ones on the live PMS.</div>
      <iframe ref="frame" :srcdoc="html" title="Pages to print" @load="fit(); ready = true"></iframe>
      <div class="modal-foot"><button type="button" class="btn" @click="$emit('close')">Cancel</button><button type="button" class="btn btn-primary" ref="go" :disabled="!ready" @click="print">Print</button></div>
    </div>
  </div>
</template>

<script>
import { cardsHtml, PER_PAGE, isTestAddress } from '@/lib/guest-qr.js';

export default {
  props: { cards: { type: Array, required: true } },   // [{ property, unit, code, wifi }]
  emits: ['close'],
  data() { return { ready: false, html: cardsHtml(this.cards), pages: Math.ceil(this.cards.length / PER_PAGE), test: isTestAddress() }; },
  watch: { ready() { this.$nextTick(() => this.$refs.go?.focus()); } },
  mounted() { this.opener = document.activeElement; window.addEventListener('resize', this.fit); },
  unmounted() { window.removeEventListener('resize', this.fit); this.opener?.focus?.(); },
  methods: {
    // A page (226 mm with its grey edges) as wide as the frame
    fit() { const d = this.$refs.frame?.contentDocument?.documentElement; if (d) d.style.setProperty('--fit', d.clientWidth / (226 * 96 / 25.4)); },
    print() { const w = this.$refs.frame.contentWindow; w.focus(); w.print(); }
  }
};
</script>

<style scoped>
.pd { max-width: 40rem; }
.pd-head { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 0.25rem 1rem; margin-bottom: 0.75rem; }
.pd-head h2 { margin: 0; }
.pd iframe { display: block; width: 100%; height: min(40rem, 58vh); border: 1px solid var(--border); border-radius: 0.625rem; background: #E5E7EB; }
</style>
