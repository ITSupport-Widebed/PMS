<template>
  <div class="modal-back" @click.self="close" v-esc="close">
    <div class="modal cw" role="dialog" aria-label="Who is ranked">
      <div class="cw-head">
        <span class="cw-ic" aria-hidden="true"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.6 3.2-5.4 6.5-5.4s5.9 1.8 6.5 5.4M16 4.8a3.5 3.5 0 010 6.4M18 14.9c1.9.8 3.1 2.5 3.5 5.1"/></svg></span>
        <div><h2>Who is ranked</h2><span class="muted">Applies to every month</span></div>
        <button type="button" class="cw-x" aria-label="Close" @click="close">×</button>
      </div>
      <div class="cw-search">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>
        <input v-model="q" type="search" placeholder="Search name or department" aria-label="Search name or department">
      </div>
      <div class="cw-filter">
        <button type="button" v-for="f in filters" :key="f.key" :class="{ on: show === f.key }" :aria-pressed="String(show === f.key)" @click="show = f.key">{{ f.label }}<i>{{ f.n }}</i></button>
      </div>
      <ul class="cw-list">
        <li v-for="p in shown" :key="p.uid" :class="{ off: draft.includes(p.uid) }">
          <label>
            <span class="cw-av" aria-hidden="true">{{ initials(p.name) }}</span>
            <span class="cw-who"><b>{{ p.name }}</b><small>{{ p.dept }}</small></span>
            <input type="checkbox" role="switch" :checked="!draft.includes(p.uid)" :aria-label="`Rank ${p.name}`" @change="toggle(p.uid)">
          </label>
        </li>
        <li class="cw-none muted" v-if="!shown.length">No one matches.</li>
      </ul>
      <div class="notice error cw-err" v-if="error" role="alert">{{ error }}</div>
      <div class="cw-foot">
        <span class="muted"><b>{{ people.length - leftOut }}</b>{{ ` of ${people.length} ranked` }}</span>
        <span class="cw-btns">
          <button type="button" class="btn" :disabled="busy" @click="close">Cancel</button>
          <button type="button" class="btn btn-primary" :disabled="busy || !changed" @click="$emit('save', draft)">{{ busy ? 'Saving…' : 'Save' }}</button>
        </span>
      </div>
    </div>
  </div>
</template>

<script>
// HR > Attendance > Monthly Champion > Who is ranked (28 Dec 2026). The parent saves; `out` = uids left off the board.
import { askConfirm } from '@/lib/confirm.js';

export default {
  props: { people: { type: Array, required: true }, out: { type: Array, required: true }, busy: Boolean, error: { type: String, default: '' } },
  emits: ['close', 'save'],
  // the draft starts from the saved list, so anyone not shown here (another branch, someone who left) stays as they were
  data() { return { draft: [...this.out], q: '', show: 'all' }; },
  computed: {
    leftOut() { return this.people.filter(p => this.draft.includes(p.uid)).length; },
    changed() { return [...this.draft].sort().join() !== [...this.out].sort().join(); },
    filters() {
      const all = this.people.length;
      return [{ key: 'all', label: 'All', n: all }, { key: 'in', label: 'Ranked', n: all - this.leftOut }, { key: 'out', label: 'Left out', n: this.leftOut }];
    },
    shown() {
      const q = this.q.trim().toLowerCase();
      return this.people.filter(p => (this.show === 'all' || this.draft.includes(p.uid) === (this.show === 'out'))
        && (!q || `${p.name} ${p.dept}`.toLowerCase().includes(q)));
    }
  },
  methods: {
    initials(name) { return String(name || '').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase(); },
    toggle(uid) { this.draft = this.draft.includes(uid) ? this.draft.filter(u => u !== uid) : [...this.draft, uid]; },
    async close() {
      if (this.busy) return;
      if (this.changed && !await askConfirm({ title: 'Discard your changes?', message: 'Who is ranked stays as it was.', confirmText: 'Discard', danger: true })) return;
      this.$emit('close');
    }
  }
};
</script>

<style scoped>
.modal.cw { max-width: 30rem; padding: 0; overflow: hidden; display: flex; flex-direction: column; max-height: 84vh; }
.cw-head { display: flex; align-items: center; gap: 0.875rem; padding: 1.375rem 1.5rem 1rem; }
.cw-head h2 { margin: 0; }
.cw-ic { flex: none; width: 2.75rem; height: 2.75rem; border-radius: 0.75rem; display: grid; place-items: center; background: var(--accent-soft); color: var(--accent); }
.cw-x { margin-left: auto; align-self: flex-start; border: 0; background: transparent; font-size: 1.5rem; line-height: 1; color: var(--muted); cursor: pointer; padding: 0 0.25rem; }
.cw-search { display: flex; align-items: center; gap: 0.5rem; margin: 0 1.5rem 0.75rem; padding: 0 0.75rem; border: 1px solid var(--border); border-radius: 0.625rem; background: var(--head); color: var(--muted); }
.cw-search:focus-within { border-color: var(--accent); }
.cw-search input { flex: 1; min-width: 0; border: 0; outline: 0; background: transparent; font: inherit; color: var(--text); padding: 0.625rem 0; }
.cw-filter { display: flex; margin: 0 1.5rem 0.5rem; padding: 3px; border-radius: 0.625rem; background: var(--chip); }
.cw-filter button { flex: 1; border: 0; background: transparent; border-radius: 0.5rem; padding: 0.375rem; font: inherit; font-size: 0.8125rem; font-weight: 600; color: var(--muted); cursor: pointer; }
.cw-filter button.on { background: var(--surface); color: var(--text); box-shadow: 0 1px 3px rgba(0,0,0,.12); }
.cw-filter i { font-style: normal; font-weight: 400; margin-left: 0.3125rem; color: var(--muted); }
.cw-list { list-style: none; margin: 0; padding: 0 0.875rem 0.5rem; overflow-y: auto; min-height: 8rem; flex: 1 1 auto; }
.cw-list li { border-radius: 0.75rem; }
.cw-list li:nth-child(even) { background: var(--head); }
.cw-list label { display: flex; align-items: center; gap: 0.75rem; padding: 0.5625rem 0.625rem; cursor: pointer; }
.cw-av { flex: none; width: 2.375rem; height: 2.375rem; border-radius: 50%; display: grid; place-items: center; background: var(--accent-soft); color: var(--accent); font-weight: 700; font-size: 0.8125rem; }
.cw-who { display: grid; flex: 1; min-width: 0; overflow-wrap: anywhere; }
.cw-who small { color: var(--muted); font-size: 0.75rem; }
.cw-list li.off .cw-av { background: var(--chip); color: var(--muted); }
.cw-list li.off .cw-who b { color: var(--muted); }
.cw-list input { appearance: none; flex: none; position: relative; width: 2.5rem; height: 1.4375rem; margin: 0; border-radius: 99px; background: var(--border); cursor: pointer; transition: background var(--fast); }
.cw-list input::after { content: ''; position: absolute; top: 3px; left: 3px; width: 1.0625rem; height: 1.0625rem; border-radius: 50%; background: #fff; box-shadow: 0 1px 2px rgba(0,0,0,.3); transition: transform var(--fast); }
.cw-list input:checked { background: var(--accent); }
.cw-list input:checked::after { transform: translateX(1.0625rem); }
.cw-list input:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.cw-none { padding: 1rem; text-align: center; }
.cw-err { margin: 0.5rem 1.5rem 0; }
.cw-foot { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.5rem; padding: 0.875rem 1.5rem; border-top: 1px solid var(--border); }
.cw-foot b { color: var(--text); }
.cw-btns { display: flex; gap: 0.5rem; margin-left: auto; }
</style>
