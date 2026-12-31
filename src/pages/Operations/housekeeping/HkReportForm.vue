<template>
  <!-- 29 Dec 2026 (Khairul): the room checklist in Mark as done. Taps only; typing is never needed. Fills `answer` in place. -->
  <div class="rf" @change="bump">
    <div class="rf-list">
    <div class="rf-it" :class="{ on: answer.allGood }">
      <label class="rf-l"><input type="checkbox" :checked="answer.allGood" @change="allGood($event.target.checked)"><span>{{ ALL_GOOD }}</span></label>
    </div>
    <div class="rf-it" v-for="r in rows" :key="r.id" :class="{ on: at(r).on }">
      <label class="rf-l"><input type="checkbox" :checked="at(r).on" @change="tick(r, $event.target.checked)"><span>{{ r.label }}</span></label>

      <Transition name="rf-fold">
        <div class="rf-fold" v-if="at(r).on && ((r.useItems && r.items.length) || r.useChoices)"><div class="rf-fin">
          <div class="rf-body">
            <template v-if="r.useItems && r.items.length">
              <button type="button" class="rf-dd" aria-haspopup="dialog" @click="openPop(r, 'items')">
                <span>Add item</span><span class="rf-go" aria-hidden="true">&rsaquo;</span></button>
              <TransitionGroup name="rf-card">
                <div class="rf-cw" v-for="i in pickedItems(r)" :key="i.name"><div class="rf-cin">
                  <div class="rf-q">
                    <span class="rf-qn">{{ i.name }}<small>{{ rm(i.price) }}</small></span>
                    <button type="button" class="rf-step" :aria-label="'One less ' + i.name" @click="step(r, i, -1)">&minus;</button>
                    <b>{{ at(r).qty[i.name] || 0 }}</b>
                    <button type="button" class="rf-step plus" :aria-label="'One more ' + i.name" @click="step(r, i, 1)">+</button>
                  </div>
                </div></div>
              </TransitionGroup>
            </template>

            <button type="button" class="rf-dd" v-if="r.useChoices" aria-haspopup="dialog" @click="openPop(r, 'choices')">
              <span>{{ choiceText(r) || 'Select' }}</span><span class="rf-go" aria-hidden="true">&rsaquo;</span></button>
            <input class="input" v-if="r.useChoices && at(r).otherOn" :value="at(r).other" @input="ensure(r).other = $event.target.value" @keydown.enter.prevent maxlength="120" placeholder="What is it? (optional)" :aria-label="'Other, ' + r.label">
          </div>
        </div></div>
      </Transition>
    </div>
    </div>
    <div class="rf-tot" v-if="count"><span>Items recorded ({{ count }})</span><b>{{ rm(total) }}</b></div>

    <!-- 31 Dec 2026 (Khairul): the two lists open as a popup over the form. Picks are saved as they are tapped. -->
    <Teleport to="body">
      <div class="modal-back rf-back" v-if="pop" @click.self="closePop" @change="bump" v-esc="closePop">
        <div class="modal rf-pop" role="dialog" aria-modal="true" aria-labelledby="rfPopTitle">
          <div class="rf-head">
            <div><h3 id="rfPopTitle">{{ pop.r.label }}</h3><p>Tap all that apply</p></div>
            <button type="button" class="rf-x" aria-label="Close" @click="closePop">&#10005;</button>
          </div>
          <div class="rf-ops">
            <template v-if="pop.kind === 'items'">
              <div class="rf-op" v-for="i in pop.r.items" :key="i.name" :class="{ on: at(pop.r).qty[i.name] > 0 }">
                <label><input type="checkbox" :checked="at(pop.r).qty[i.name] > 0" @change="pickItem(pop.r, i, $event.target.checked)"><span>{{ i.name }}<small>{{ rm(i.price) }}</small></span></label>
                <Transition name="rf-pop">
                  <div class="rf-pill" v-if="at(pop.r).qty[i.name] > 0">
                    <button type="button" class="rf-step" :aria-label="'One less ' + i.name" @click="step(pop.r, i, -1)">&minus;</button>
                    <b>{{ at(pop.r).qty[i.name] || 0 }}</b>
                    <button type="button" class="rf-step plus" :aria-label="'One more ' + i.name" @click="step(pop.r, i, 1)">+</button>
                  </div>
                </Transition>
              </div>
            </template>
            <template v-else>
              <div class="rf-op" v-for="c in pop.r.choices" :key="c" :class="{ on: at(pop.r).picked.includes(c) }">
                <label><input type="checkbox" :checked="at(pop.r).picked.includes(c)" @change="pickChoice(pop.r, c, $event.target.checked)"><span>{{ c }}</span></label>
              </div>
              <div class="rf-op" :class="{ on: at(pop.r).otherOn }">
                <label><input type="checkbox" :checked="at(pop.r).otherOn" @change="ensure(pop.r).otherOn = $event.target.checked"><span>Other…</span></label>
              </div>
              <input class="input" v-if="at(pop.r).otherOn" :value="at(pop.r).other" @input="ensure(pop.r).other = $event.target.value" @keydown.enter.prevent="closePop" maxlength="120" placeholder="What is it? (optional)" :aria-label="'Other, ' + pop.r.label">
            </template>
          </div>
          <div class="rf-foot">
            <div class="rf-sum"><span>{{ popText }}</span><b v-if="pop.kind === 'items'">{{ rm(popTotal) }}</b></div>
            <button type="button" class="btn btn-primary" @click="closePop">Done</button>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<script>
import { ALL_GOOD, rowAnswer } from '@/lib/hk-checklist.js';

const NONE = Object.freeze(rowAnswer());

export default {
  props: { rows: { type: Array, required: true }, answer: { type: Object, required: true } },
  data() { return { ALL_GOOD, open: null }; },
  computed: {
    // The list that is open: { r, kind: 'items' | 'choices' }, or null
    pop() { const r = this.open && this.rows.find(x => x.id === this.open.id); return r ? { r, kind: this.open.kind } : null; },
    popText() {
      const { r, kind } = this.pop, x = this.at(r);
      const n = kind === 'items' ? this.pickedItems(r).reduce((s, i) => s + x.qty[i.name], 0) : r.choices.filter(c => x.picked.includes(c)).length + (x.otherOn ? 1 : 0);
      return n ? n + (kind === 'items' ? (n === 1 ? ' item' : ' items') : ' selected') : 'Nothing selected';
    },
    popTotal() { return this.pickedItems(this.pop.r).reduce((s, i) => s + i.price * this.at(this.pop.r).qty[i.name], 0); },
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
    // The tick pops when someone taps it (not when a list opens with ticks already on)
    bump(e) {
      const el = e.target;
      if (el.type !== 'checkbox' || !el.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      el.animate([{ transform: 'scale(.7)' }, { transform: 'scale(1.25)' }, { transform: 'scale(1)' }], { duration: 260, easing: 'ease-out' });
    },
    openPop(r, kind) { this.open = { id: r.id, kind }; },
    closePop() { this.open = null; },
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
.rf-body { display: grid; padding: 0 12px 12px 43px; }
.rf-dd { display: flex; justify-content: space-between; align-items: center; gap: 10px; min-height: 46px; padding: 8px 12px; border: 1px solid var(--border); border-radius: 10px; background: var(--surface);
  color: var(--text-2); font: inherit; font-size: 14px; text-align: left; cursor: pointer; }
.rf-go { font-size: 22px; line-height: 1; color: var(--accent); }
.rf-q { display: flex; align-items: center; gap: 4px; padding: 6px 6px 6px 12px; border: 1px solid var(--accent); border-radius: 10px; background: var(--surface); }
.rf-qn { flex: 1; min-width: 0; font-size: 14px; overflow-wrap: anywhere; }
.rf-qn small { display: block; font-size: 12px; color: var(--muted); }
.rf-q b { width: 28px; text-align: center; }
.rf-step { width: 40px; height: 40px; flex: none; border: 0; border-radius: 9px; background: var(--chip); color: var(--text-2); font: inherit; font-size: 20px; cursor: pointer; }
.rf-step.plus { background: var(--accent); color: #fff; }
.rf-tot { display: flex; justify-content: space-between; margin-top: 10px; padding: 11px 12px; border-radius: 10px; background: var(--head); font-size: 14px; }
.rf-body > .rf-dd:not(:first-child), .rf-body > .input { margin-top: 6px; }
.rf-cw .rf-q { margin-top: 6px; }
@media (max-width: 400px) { .rf-body { padding-left: 12px; } }

/* 31 Dec 2026 (Khairul): a row unfolds and folds; an item card grows in, and slides out when removed */
.rf-it, .rf-op { transition: background-color .3s, border-color .3s; }
.rf-fold, .rf-cw { display: grid; grid-template-rows: 1fr; }
.rf-fin, .rf-cin { min-height: 0; overflow: hidden; }
.rf-fold-enter-active, .rf-fold-leave-active { transition: grid-template-rows .3s ease, opacity .3s ease; }
.rf-card-enter-active { transition: grid-template-rows .3s ease, opacity .3s ease; }
.rf-card-leave-active { transition: grid-template-rows .25s ease .1s, opacity .25s ease, transform .25s ease; pointer-events: none; }
.rf-fold-enter-from, .rf-fold-leave-to, .rf-card-enter-from { grid-template-rows: 0fr; opacity: 0; }
.rf-card-leave-to { grid-template-rows: 0fr; opacity: 0; transform: translateX(-100%); }
.rf-pop-enter-active, .rf-pop-leave-active { transition: opacity .25s ease, transform .25s ease; }
.rf-pop-enter-from, .rf-pop-leave-to { opacity: 0; transform: scale(.7); }
@media (prefers-reduced-motion: reduce) {
  .rf-it, .rf-op, .rf-fold-enter-active, .rf-fold-leave-active, .rf-card-enter-active, .rf-card-leave-active, .rf-pop-enter-active, .rf-pop-leave-active { transition: none; }
}

/* The popup. app.css makes every .modal a full screen sheet on phones; this one stays a centred box. */
.rf-back.modal-back { z-index: 60; align-items: center; padding: 16px; overflow: hidden; }
.rf-back > .modal.rf-pop { display: flex; flex-direction: column; width: 100% !important; max-width: 420px !important; min-height: 0; max-height: 100%; padding: 0; border-radius: 22px; overflow: hidden; box-shadow: 0 24px 60px rgba(0,0,0,.35); }
.rf-head { display: flex; justify-content: space-between; gap: 12px; padding: 20px 18px 12px; }
.rf-head h3 { margin: 0; font-size: 19px; overflow-wrap: anywhere; }
.rf-head p { margin: 3px 0 0; font-size: 13.5px; color: var(--muted); }
.rf-x { width: 36px; height: 36px; flex: none; border: 0; border-radius: 50%; background: var(--chip); color: var(--text-2); cursor: pointer; }
.rf-ops { display: flex; flex-direction: column; gap: 8px; min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding: 4px 12px 12px; }
.rf-ops > * { flex: none; }
.rf-op { display: flex; align-items: center; gap: 8px; padding-right: 8px; border: 1.5px solid var(--border); border-radius: 14px; }
.rf-op.on { border-color: var(--accent); background: color-mix(in srgb, var(--accent-soft) 35%, var(--surface)); }
.rf-op label { flex: 1; min-width: 0; display: flex; align-items: center; gap: 12px; min-height: 54px; margin: 0; padding: 8px 4px 8px 12px; font-size: 15px; font-weight: 600; color: var(--text); cursor: pointer; }
.rf-op input { width: 22px; height: 22px; flex: none; margin: 0; accent-color: var(--accent); cursor: pointer; }
.rf-op span { min-width: 0; overflow-wrap: anywhere; }
.rf-op small { display: block; font-size: 12px; font-weight: 400; color: var(--muted); }
.rf-pill { display: flex; align-items: center; flex: none; padding: 3px; border: 1px solid var(--border); border-radius: 999px; background: var(--surface); }
.rf-pill .rf-step { width: 36px; height: 36px; border-radius: 50%; }
.rf-pill b { width: 30px; text-align: center; }
.rf-foot { padding: 12px 16px 16px; border-top: 1px solid var(--line); }
.rf-sum { display: flex; justify-content: space-between; margin-bottom: 10px; font-size: 14px; color: var(--text-2); }
.rf-foot .btn { width: 100%; justify-content: center; height: 48px; border-radius: 14px; }
</style>
