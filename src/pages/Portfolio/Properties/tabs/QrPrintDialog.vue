<template>
  <!-- 29 Dec 2026 (Khairul): choose the QR square's real size before printing (lib/qr-layout.js) -->
  <Teleport to="body">
    <div class="modal-back" @click.self="$emit('close')" v-esc="() => { $emit('close') }">
      <form class="modal qp" role="dialog" aria-modal="true" aria-labelledby="qpTitle" @submit.prevent="create">
        <h2 id="qpTitle">Print QR {{ items.length === 1 ? 'code' : 'codes' }}</h2>
        <div class="qp-soft">{{ items.length === 1 ? items[0].unitCode : items.length + ' codes' }} · {{ property }}</div>
        <div class="qp-cols">
          <div>
            <label class="qp-l" for="qpW">QR size (width × height)</label>
            <div class="qp-row">
              <input class="input qp-n" id="qpW" type="number" inputmode="decimal" step="any" v-model="width" aria-label="Width">
              <span aria-hidden="true">×</span>
              <input class="input qp-n" type="number" inputmode="decimal" step="any" v-model="height" aria-label="Height">
              <span class="qp-seg" role="group" aria-label="Unit">
                <button type="button" v-for="u in ['cm', 'mm']" :key="u" :class="{ on: unit === u }" :aria-pressed="String(unit === u)" @click="setUnit(u)">{{ u }}</button>
              </span>
            </div>
            <div class="notice error qp-note" v-if="!ok">Width and height: {{ show(MIN) }} to {{ show(MAX) }} {{ unit }}.</div>
            <div class="qp-note qp-info" v-else><b>{{ layout.per }} per A4 page</b> · {{ pages }} {{ pages === 1 ? 'page' : 'pages' }}<br>Print at <b>100%</b> (actual size) so the measurement is right.</div>
            <div class="notice warn qp-note" v-if="ok && w !== h">Width and height differ, so the code is stretched and may not scan. Test one first.</div>
          </div>
          <div>
            <div class="qp-l">Preview</div>
            <svg class="qp-page" :viewBox="`0 0 ${A4.w} ${A4.h}`" role="img" aria-label="First page">
              <template v-if="ok">
                <g v-for="p in preview" :key="p.code" :transform="`translate(${p.x} ${p.y})`">
                  <rect :width="layout.cw" :height="layout.ch" fill="none" stroke="#c9cdd3" stroke-width="0.4" />
                  <path :transform="`translate(${(layout.cw - w) / 2} ${layout.top}) scale(${w / p.shape.size} ${h / p.shape.size})`" :d="p.shape.path" fill="#000" shape-rendering="crispEdges" />
                  <text :x="layout.cw / 2" :y="layout.top + h + 6" text-anchor="middle" font-size="4.5" font-weight="700">{{ p.unitCode }}</text>
                  <text :x="layout.cw / 2" :y="layout.top + h + 11" text-anchor="middle" font-size="3">{{ property }}</text>
                </g>
              </template>
            </svg>
          </div>
        </div>
        <div class="modal-foot">
          <button type="button" class="btn" @click="$emit('close')">Cancel</button>
          <button class="btn btn-primary" :disabled="!ok || busy">{{ busy ? 'Making…' : 'Create PDF' }}</button>
        </div>
      </form>
    </div>
  </Teleport>
</template>

<script>
import { qrShape } from '@/lib/unit-qr.js';
import { A4, MIN_MM, MAX_MM, validSize, qrLayout, cellAt } from '@/lib/qr-layout.js';

const KEY = 'wb.qrLabelSize';   // the last size, on this computer
// Default 3 x 3 cm: small enough for the corner of a door, still easy to scan up close
const DEFAULT = { w: 30, h: 30, unit: 'cm' };
const saved = () => { try { const s = JSON.parse(localStorage.getItem(KEY)); return s && validSize(s.w) && validSize(s.h) ? s : null; } catch (_) { return null; } };

export default {
  // items = [{ code, unitCode, propertyName }]
  props: { items: { type: Array, required: true }, property: { type: String, default: '' }, busy: Boolean },
  emits: ['close', 'create'],
  data() {
    const s = saved() || DEFAULT, per = s.unit === 'mm' ? 1 : 10;
    return { A4, MIN: MIN_MM, MAX: MAX_MM, unit: s.unit === 'mm' ? 'mm' : 'cm', width: s.w / per, height: s.h / per };
  },
  computed: {
    w() { return this.toMm(this.width); },
    h() { return this.toMm(this.height); },
    ok() { return validSize(this.w) && validSize(this.h); },
    layout() { return this.ok ? qrLayout(this.w, this.h) : qrLayout(DEFAULT.w, DEFAULT.h); },
    pages() { return Math.ceil(this.items.length / this.layout.per); },
    preview() { return this.items.slice(0, this.layout.per).map((it, i) => ({ ...it, ...cellAt(this.layout, i), shape: qrShape(it.code) })); }
  },
  methods: {
    toMm(v) { return v === '' ? NaN : Math.round(Number(v) * (this.unit === 'cm' ? 10 : 1) * 10) / 10; },
    show(mm) { return this.unit === 'cm' ? mm / 10 : mm; },
    // Switching cm / mm keeps the same real size
    setUnit(u) {
      if (u === this.unit) return;
      const w = this.w, h = this.h;
      this.unit = u;
      if (Number.isFinite(w)) this.width = this.show(w);
      if (Number.isFinite(h)) this.height = this.show(h);
    },
    create() {
      if (!this.ok) return;
      try { localStorage.setItem(KEY, JSON.stringify({ w: this.w, h: this.h, unit: this.unit })); } catch (_) { /* not remembered */ }
      this.$emit('create', { w: this.w, h: this.h });
    }
  }
};
</script>

<style scoped>
.qp { max-width: 660px; }
.qp h2 { margin: 0; }
.qp-soft { color: var(--muted); }
.qp-cols { display: grid; grid-template-columns: minmax(0, 1fr) 240px; gap: 24px; margin-top: 18px; }
.qp-l { display: block; margin-bottom: 6px; font-weight: 600; font-size: 14px; color: var(--text-2); }
.qp-row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.qp-row .qp-n { width: 84px; }
.qp-seg { display: flex; gap: 4px; padding: 4px; border-radius: 10px; background: var(--head, #f1f2f4); }
.qp-seg button { padding: 6px 12px; border: 0; border-radius: 7px; background: none; font: inherit; font-weight: 600; color: var(--text-2); cursor: pointer; }
.qp-seg button.on { background: var(--surface); color: var(--text); box-shadow: 0 1px 3px rgba(0,0,0,.14); }
.qp-note { margin-top: 14px; }
.qp-info { padding: 11px 13px; border-radius: 10px; background: var(--head, #f7f8fa); color: var(--text-2); font-size: 14px; }
/* The page stays white in every theme: it is paper */
.qp-page { display: block; width: 100%; background: #fff; border: 1px solid var(--border); box-shadow: 0 4px 14px rgba(0,0,0,.08); }
@media (max-width: 600px) { .qp-cols { grid-template-columns: 1fr; } .qp-page { max-width: 240px; margin: 0 auto; } }
</style>
