<template>
  <!-- 29 Dec 2026 (Khairul): Housekeeping settings > Checklist. Edits the list in place; the popup's Save settings saves it. -->
  <section class="card hk-card">
    <h3 class="cl-title">Room checklist</h3>
    <p class="cl-soft">What housekeepers tap when they mark a cleaning as done. Set up the items and choices here so they do not have to type.
      "All good, nothing to report" is always first and cannot be changed.</p>

    <div class="cl-row" v-for="(r, i) in list" :key="r.id">
      <div class="cl-head">
        <span class="cl-move">
          <button type="button" class="cl-mv" :disabled="i === 0" @click="move(i, -1)" :aria-label="`Move ${r.label || 'row'} up`">▲</button>
          <button type="button" class="cl-mv" :disabled="i === list.length - 1" @click="move(i, 1)" :aria-label="`Move ${r.label || 'row'} down`">▼</button>
        </span>
        <input class="input cl-name" v-model="r.label" maxlength="60" placeholder="e.g. Missing item" :aria-label="`Row ${i + 1} name`">
        <span class="cl-chips" role="group" :aria-label="`What ${r.label || 'this row'} asks for`">
          <button type="button" class="cl-chip" v-for="s in SWITCHES" :key="s.key" :class="{ on: r[s.key] }" :aria-pressed="String(!!r[s.key])" @click="flip(r, s.key)">{{ s.label }}</button>
        </span>
        <button type="button" class="cl-bin" @click="list.splice(i, 1)" :aria-label="`Delete ${r.label || 'row'}`" title="Delete row"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/></svg></button>
      </div>

      <div class="cl-body" v-if="r.useItems">
        <div class="cl-item cl-labels" v-if="r.items.length"><span>Item</span><span>Price (RM)</span></div>
        <div class="cl-item" v-for="(it, j) in r.items" :key="j">
          <input class="input" v-model="it.name" maxlength="60" placeholder="e.g. Face towel" :aria-label="`Item ${j + 1} name`" @keydown.enter.prevent="addItem(r, i)">
          <input class="input" type="number" min="0" max="10000" step="0.01" v-model="it.price" placeholder="0.00" :aria-label="`Price of ${it.name || 'item ' + (j + 1)}`" @keydown.enter.prevent="addItem(r, i)">
          <button type="button" class="cl-x" @click="r.items.splice(j, 1)" :aria-label="`Remove ${it.name || 'item'}`">&times;</button>
        </div>
        <button type="button" class="cl-add" :ref="'addItem' + i" :disabled="r.items.length >= MAX_ITEMS" @click="addItem(r, i)">+ Add item</button>
      </div>

      <div class="cl-body" v-if="r.useChoices">
        <div class="cl-note">Choices the housekeeper can tap</div>
        <div class="cl-choices">
          <span class="cl-choice" v-for="(c, j) in r.choices" :key="c">{{ c }}
            <button type="button" class="cl-x" @click="r.choices.splice(j, 1)" :aria-label="`Remove ${c}`">&times;</button></span>
          <input class="input cl-new" v-if="r.choices.length < MAX_CHOICES" v-model="typed[r.id]" maxlength="60" placeholder="+ Add choice"
            :aria-label="`New choice for ${r.label || 'this row'}`" @keydown.enter.prevent="addChoice(r)" @blur="addChoice(r)">
        </div>
      </div>
    </div>

    <p class="cl-soft" v-if="!list.length">No rows. Housekeepers only get "All good, nothing to report".</p>
    <button type="button" class="btn" :disabled="list.length >= MAX_ROWS" @click="addRow">+ Add row</button>
  </section>
</template>

<script>
import { newRow, MAX_ROWS, MAX_ITEMS, MAX_CHOICES } from '@/lib/hk-checklist.js';

const SWITCHES = [{ key: 'useItems', label: 'Items with quantity' }, { key: 'useChoices', label: 'Quick choices' }, { key: 'photo', label: 'Photo required' }];

export default {
  props: { list: { type: Array, required: true } },
  data() { return { SWITCHES, MAX_ROWS, MAX_ITEMS, MAX_CHOICES, typed: {} }; },
  methods: {
    flip(r, key) { r[key] = !r[key]; },
    move(i, d) { const [r] = this.list.splice(i, 1); this.list.splice(i + d, 0, r); },
    addRow() {
      this.list.push(newRow());
      this.$nextTick(() => this.$el.querySelectorAll('.cl-name')[this.list.length - 1]?.focus());
    },
    addItem(r, i) {
      if (r.items.length >= MAX_ITEMS) return;
      r.items.push({ name: '', price: '' });
      this.$nextTick(() => this.$el.querySelectorAll('.cl-row')[i]?.querySelector('.cl-item:last-of-type input')?.focus());
    },
    // Enter, or leaving the box, adds what was typed
    addChoice(r) {
      const v = String(this.typed[r.id] || '').trim();
      if (v && !r.choices.includes(v) && r.choices.length < MAX_CHOICES) r.choices.push(v);
      this.typed[r.id] = '';
    }
  }
};
</script>

<style scoped>
.cl-title { margin: 0 0 4px; font-size: 15px; }
.cl-soft { color: var(--text-2); margin: 0 0 14px; }
.cl-row { border: 1px solid var(--border); border-radius: 12px; margin-bottom: 8px; overflow: hidden; }
.cl-head { display: flex; align-items: center; gap: 12px; padding: 10px 12px; }
.cl-move { display: flex; flex-direction: column; flex: none; }
.cl-mv { border: 0; background: none; color: var(--muted); font-size: 10px; line-height: 1; padding: 4px; cursor: pointer; }
.cl-mv:hover:not(:disabled) { color: var(--accent); }
.cl-mv:disabled { opacity: .3; cursor: default; }
.cl-name { flex: 0 1 290px; min-width: 0; }
.cl-chips { display: flex; flex-wrap: wrap; gap: 6px; flex: 1; }
.cl-chip { border: 1px solid var(--border); border-radius: 99px; background: var(--surface); color: var(--muted); font: inherit; font-size: 12px; font-weight: 600; padding: 6px 12px; cursor: pointer; transition: background var(--fast), border-color var(--fast), color var(--fast); }
.cl-chip:hover { border-color: var(--accent); }
.cl-chip.on { background: var(--accent-soft); border-color: var(--accent); color: var(--accent); }
.cl-bin { flex: none; width: 2.25rem; height: 2.25rem; display: inline-grid; place-items: center; border: 0; border-radius: 8px; background: none; color: var(--text-2); cursor: pointer; }
.cl-bin:hover { background: color-mix(in srgb, var(--accent) 10%, transparent); color: var(--accent); }
.cl-body { border-top: 1px solid var(--line); background: var(--head); padding: 12px 14px 14px 40px; }
.cl-item { display: grid; grid-template-columns: minmax(0, 330px) minmax(5rem, 150px) 2rem; gap: 10px; align-items: center; margin-bottom: 8px; }
.cl-labels { font-size: 12px; color: var(--muted); margin-bottom: 4px; }
.cl-x { border: 0; background: none; color: var(--text-2); font-size: 18px; line-height: 1; padding: 2px 6px; cursor: pointer; }
.cl-x:hover { color: var(--accent); }
.cl-add { border: 0; background: none; padding: 0; color: var(--accent); font: inherit; font-weight: 600; font-size: 13px; cursor: pointer; }
.cl-add:disabled { opacity: .4; cursor: default; }
.cl-note { font-size: 12px; color: var(--muted); margin-bottom: 8px; }
.cl-choices { display: flex; flex-wrap: wrap; gap: 7px; align-items: center; }
.cl-choice { display: inline-flex; align-items: center; gap: 2px; border: 1px solid var(--border); border-radius: 99px; background: var(--surface); padding: 4px 6px 4px 12px; font-size: 13px; overflow-wrap: anywhere; }
.cl-new { width: 11rem; border-radius: 99px; border-style: dashed; }
@media (max-width: 640px) {
  .cl-head { flex-wrap: wrap; gap: 8px; }
  .cl-name { flex: 1; }
  .cl-chips { order: 1; flex-basis: 100%; }
  .cl-body { padding-left: 12px; }
  .cl-item { grid-template-columns: minmax(0, 1fr) 6rem 2rem; gap: 6px; }
}
</style>
