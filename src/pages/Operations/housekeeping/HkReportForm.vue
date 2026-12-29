<template>
  <!-- 29 Dec 2026 (Khairul): the room checklist in Mark as done. Taps only; typing is never needed. Fills `answer` in place. -->
  <div class="rf">
    <div class="rf-list">
    <div class="rf-it" :class="{ on: answer.allGood }">
      <label class="rf-l"><input type="checkbox" :checked="answer.allGood" @change="allGood($event.target.checked)"><span>{{ ALL_GOOD }}</span></label>
    </div>
    <div class="rf-it" v-for="r in rows" :key="r.id" :class="{ on: at(r).on }">
      <label class="rf-l"><input type="checkbox" :checked="at(r).on" @change="tick(r, $event.target.checked)"><span>{{ r.label }}</span></label>

      <div class="rf-body" v-if="at(r).on && ((r.useItems && r.items.length) || r.useChoices)">
        <template v-if="r.useItems && r.items.length">
          <button type="button" class="rf-dd" :class="{ open: open === r.id + ':items' }" :aria-expanded="String(open === r.id + ':items')" @click="toggle(r.id + ':items')">
            <span>{{ pickedItems(r).length ? pickedItems(r).length + ' selected' : 'Select items' }}</span><span aria-hidden="true">{{ open === r.id + ':items' ? '▴' : '▾' }}</span></button>
          <div class="rf-menu" v-if="open === r.id + ':items'">
            <label class="rf-op" v-for="i in r.items" :key="i.name"><input type="checkbox" :checked="at(r).qty[i.name] > 0" @change="pickItem(r, i, $event.target.checked)"><span>{{ i.name }}</span><em>{{ rm(i.price) }}</em></label>
          </div>
          <div class="rf-q" v-for="i in pickedItems(r)" :key="i.name">
            <span class="rf-qn">{{ i.name }}<small>{{ rm(i.price) }}</small></span>
            <button type="button" class="rf-step" :aria-label="'One less ' + i.name" @click="step(r, i, -1)">&minus;</button>
            <b>{{ at(r).qty[i.name] }}</b>
            <button type="button" class="rf-step plus" :aria-label="'One more ' + i.name" @click="step(r, i, 1)">+</button>
          </div>
        </template>

        <template v-if="r.useChoices">
          <button type="button" class="rf-dd" :class="{ open: open === r.id + ':choices' }" :aria-expanded="String(open === r.id + ':choices')" @click="toggle(r.id + ':choices')">
            <span>{{ choiceText(r) || 'Select' }}</span><span aria-hidden="true">{{ open === r.id + ':choices' ? '▴' : '▾' }}</span></button>
          <div class="rf-menu" v-if="open === r.id + ':choices'">
            <label class="rf-op" v-for="c in r.choices" :key="c"><input type="checkbox" :checked="at(r).picked.includes(c)" @change="pickChoice(r, c, $event.target.checked)"><span>{{ c }}</span></label>
            <label class="rf-op"><input type="checkbox" :checked="at(r).otherOn" @change="ensure(r).otherOn = $event.target.checked"><span>Other…</span></label>
          </div>
          <input class="input" v-if="at(r).otherOn" :value="at(r).other" @input="ensure(r).other = $event.target.value" @keydown.enter.prevent maxlength="120" placeholder="What is it? (optional)" :aria-label="'Other, ' + r.label">
        </template>
      </div>
    </div>
    </div>
    <div class="rf-tot" v-if="count"><span>Items recorded ({{ count }})</span><b>{{ rm(total) }}</b></div>
  </div>
</template>

<script>
import { ALL_GOOD, rowAnswer } from '@/lib/hk-checklist.js';

const NONE = Object.freeze(rowAnswer());

export default {
  props: { rows: { type: Array, required: true }, answer: { type: Object, required: true } },
  data() { return { ALL_GOOD, open: '' }; },
  computed: {
    count() { return this.rows.reduce((n, r) => n + (this.at(r).on && r.useItems ? this.pickedItems(r).reduce((s, i) => s + this.at(r).qty[i.name], 0) : 0), 0); },
    total() { return this.rows.reduce((n, r) => n + (this.at(r).on && r.useItems ? this.pickedItems(r).reduce((s, i) => s + i.price * this.at(r).qty[i.name], 0) : 0), 0); }
  },
  methods: {
    rm(n) { return 'RM ' + Number(n || 0).toFixed(2); },
    at(r) { return this.answer.rows[r.id] || NONE; },
    ensure(r) { if (!this.answer.rows[r.id]) this.answer.rows[r.id] = rowAnswer(); return this.answer.rows[r.id]; },
    // "All good" and the other rows never go together
    allGood(on) { this.answer.allGood = on; if (on) Object.values(this.answer.rows).forEach(x => { x.on = false; }); },
    tick(r, on) { this.ensure(r).on = on; if (on) this.answer.allGood = false; },
    toggle(key) { this.open = this.open === key ? '' : key; },
    pickedItems(r) { return r.items.filter(i => this.at(r).qty[i.name] > 0); },
    pickItem(r, i, on) { const x = this.ensure(r); if (on) x.qty[i.name] = 1; else delete x.qty[i.name]; },
    // Minus on 1 takes the item off
    step(r, i, d) { const x = this.ensure(r), n = Math.min(99, (x.qty[i.name] || 0) + d); if (n > 0) x.qty[i.name] = n; else delete x.qty[i.name]; },
    pickChoice(r, c, on) { const x = this.ensure(r); x.picked = on ? [...x.picked, c] : x.picked.filter(v => v !== c); },
    choiceText(r) { const x = this.at(r); return [...r.choices.filter(c => x.picked.includes(c)), ...(x.otherOn ? ['Other'] : [])].join(', '); }
  }
};
</script>

<style scoped>
.rf-list { border: 1px solid var(--border); border-radius: 12px; overflow: hidden; }
.rf-it + .rf-it { border-top: 1px solid var(--line); }
.rf-it.on { background: color-mix(in srgb, var(--accent-soft) 35%, var(--surface)); }
.rf-l { display: flex; align-items: center; gap: 11px; padding: 13px 12px; margin: 0; font-weight: 500; font-size: 14px; color: var(--text); cursor: pointer; }
.rf input[type=checkbox] { width: 20px; height: 20px; flex: none; margin: 0; accent-color: var(--accent); cursor: pointer; }
.rf-body { display: grid; gap: 6px; padding: 0 12px 12px 43px; }
.rf-dd { display: flex; justify-content: space-between; align-items: center; gap: 10px; min-height: 46px; padding: 8px 12px; border: 1px solid var(--border); border-radius: 10px; background: var(--surface);
  color: var(--text-2); font: inherit; font-size: 14px; text-align: left; cursor: pointer; }
.rf-dd.open { border-color: var(--accent); color: var(--text); }
.rf-menu { border: 1px solid var(--accent); border-radius: 10px; background: var(--surface); max-height: 260px; overflow-y: auto; }
.rf-op { display: flex; align-items: center; gap: 11px; padding: 12px; margin: 0; border-top: 1px solid var(--line); font-size: 14px; color: var(--text); cursor: pointer; }
.rf-op:first-child { border-top: 0; }
.rf-op span { min-width: 0; overflow-wrap: anywhere; }
.rf-op em { margin-left: auto; flex: none; font-style: normal; font-size: 12.5px; color: var(--muted); }
.rf-q { display: flex; align-items: center; gap: 4px; padding: 6px 6px 6px 12px; border: 1px solid var(--accent); border-radius: 10px; background: var(--surface); }
.rf-qn { flex: 1; min-width: 0; font-size: 14px; overflow-wrap: anywhere; }
.rf-qn small { display: block; font-size: 12px; color: var(--muted); }
.rf-q b { width: 28px; text-align: center; }
.rf-step { width: 40px; height: 40px; flex: none; border: 0; border-radius: 9px; background: var(--chip); color: var(--text-2); font: inherit; font-size: 20px; cursor: pointer; }
.rf-step.plus { background: var(--accent); color: #fff; }
.rf-tot { display: flex; justify-content: space-between; margin-top: 10px; padding: 11px 12px; border-radius: 10px; background: var(--head); font-size: 14px; }
@media (max-width: 400px) { .rf-body { padding-left: 12px; } }
</style>
