<template>
  <!-- Portfolio > Guest QR > Paste Wi-Fi (30 Dec 2026): paste the unit and Wi-Fi columns from Excel, check which unit each row goes to, save. Reading and matching: lib/wifi-paste.js. -->
  <div class="modal-back" v-esc="close">
    <div class="modal wd" role="dialog" aria-modal="true" aria-label="Paste Wi-Fi">
      <h2>Paste Wi-Fi from Excel</h2>
      <div class="notice error" v-if="error" role="alert">{{ error }}</div>

      <template v-if="!rows.length">
        <ol class="wd-how"><li>In Excel, select the table with its header row, from Property Name to WiFi Passcode.</li><li>Copy it, then click the box below and paste.</li></ol>
        <textarea ref="box" class="input wd-box" rows="4" value="" :disabled="!!busy" aria-label="Paste the cells here" :placeholder="busy || 'Paste here (Ctrl + V)'" autocomplete="off" spellcheck="false" @paste.prevent="paste" @input="$event.target.value = ''"></textarea>
        <p class="help">Nothing is saved until you check the list and press Save. Other columns, such as the mailbox passcode, are ignored.</p>
        <div class="modal-foot"><button type="button" class="btn" @click="close">Cancel</button></div>
      </template>

      <template v-else>
        <div class="wd-bar">
          <div class="wd-sum"><span class="pill" v-for="s in summary" :key="s.label" :class="s.color">{{ s.label }}: {{ s.n }}</span></div>
          <button type="button" class="btn btn-sm" :aria-pressed="String(show)" @click="show = !show">{{ show ? 'Hide passwords' : 'Show passwords' }}</button>
        </div>
        <div class="wd-scroll">
          <table class="table">
            <thead><tr><th><span class="wd-sr">Save</span></th><th>Unit in Excel</th><th>Unit in the PMS</th><th>Wi-Fi name in Excel</th><th>Password</th><th>What happens</th></tr></thead>
            <tbody><tr v-for="v in view" :key="v.r.line">
              <td data-label="Save"><input type="checkbox" :checked="v.can && v.r.on" @change="v.r.on = $event.target.checked" :disabled="!v.can || !!busy" :aria-label="`Save ${v.r.unit}`"></td>
              <td data-label="Unit in Excel"><span><b>{{ v.r.unit }}</b><small>{{ v.r.property }}</small></span></td>
              <td data-label="Unit in the PMS"><span v-if="v.r.found"><b>{{ v.unit.unitCode }}</b><small>{{ v.unit.property }}</small></span>
                <OptionPicker v-else :model-value="v.r.unitId" :options="options" :label="`Unit for ${v.r.unit}`" placeholder="Choose a unit" searchable :disabled="!!busy" @update:model-value="choose(v.r, $event)" /></td>
              <td data-label="Wi-Fi name in Excel">{{ v.r.name || (v.r.noWifi ? 'No Wi-Fi' : '-') }}</td>
              <td data-label="Password" class="wd-pw">{{ !v.r.password ? '-' : show ? v.r.password : '••••••••' }}</td>
              <td data-label="What happens"><span class="pill" :class="v.color">{{ v.label }}</span></td>
            </tr></tbody>
          </table>
        </div>
        <p class="help">A Wi-Fi name is added only where the unit has no Wi-Fi text yet. Guests see the password only after they sign in under My stay.</p>
        <div class="modal-foot">
          <button type="button" class="btn wd-again" :disabled="!!busy" @click="restart">Paste again</button>
          <button type="button" class="btn" :disabled="saving" @click="close">{{ saved ? 'Close' : 'Cancel' }}</button>
          <button type="button" class="btn btn-primary" :disabled="!ready.length || !!busy" @click="save">{{ busy || `Save ${ready.length} ${ready.length === 1 ? 'unit' : 'units'}` }}</button>
        </div>
      </template>
    </div>
  </div>
</template>

<script>
import OptionPicker from '@/components/OptionPicker.vue';
import { loadUnits, friendlyError } from '@/lib/finance-data.js';
import { guestCall } from '@/lib/guest-qr.js';
import { blankPage, cleanPage } from '@/lib/guest-page.js';
import { readRows, unitFinder, planOf, applyPlan, cutShort } from '@/lib/wifi-paste.js';
import { askConfirm } from '@/lib/confirm.js';
import { toast } from '@/lib/toast.js';

// state: [words, colour, order in the list]. The ones that need a person come first
const STATES = {
  find: ['Choose the unit', 'red', 0], twice: ['Two passwords for this unit', 'red', 1], cut: ['Shortened by Excel', 'red', 2], replace: ['Replaces the old password', 'amber', 3],
  new: ['Adds the password', 'blue', 4], text: ['Adds the Wi-Fi text', 'blue', 5], none: ['Nothing to add', 'grey', 6], same: ['Already saved', 'green', 7], saved: ['Saved', 'green', 7]
};
const SAVES = ['new', 'replace', 'text'];

export default {
  components: { OptionPicker },
  props: { properties: { type: Array, required: true } },
  emits: ['close', 'saved'],
  data: () => ({ rows: [], units: [], pages: {}, order: [], show: false, busy: '', saving: false, saved: false, error: '' }),
  computed: {
    options() { return this.units.map(u => ({ value: u.id, label: `${u.unitCode}, ${u.property}` })); },
    view() {
      const list = this.rows.map(r => {
        const unit = this.units.find(u => u.id === r.unitId), page = unit && this.pages[unit.propertyId], plan = page ? planOf(r, r.unitId, page) : null;
        const twice = unit && r.password && this.rows.some(x => x !== r && x.unitId === r.unitId && x.password && x.password !== r.password);
        const state = r.done ? 'saved' : !unit || !plan ? 'find' : twice ? 'twice' : cutShort(r.password) ? 'cut' : plan.state;
        return { r, unit, plan, state, label: STATES[state][0], color: STATES[state][1], can: SAVES.includes(state) };
      });
      // The order stays as it was first shown, so a row does not jump away while its unit is being chosen
      return this.order.length ? this.order.map(line => list.find(v => v.r.line === line)) : list;
    },
    summary() { return Object.values(STATES).map(([label, color]) => ({ label, color, n: this.view.filter(v => v.label === label).length })).filter(s => s.n); },
    ready() { return this.view.filter(v => v.can && v.r.on); }
  },
  mounted() { this.opener = document.activeElement; this.$refs.box.focus(); },
  unmounted() { this.opener?.focus?.(); },
  methods: {
    async close() {
      if (this.saving) return;
      if (this.ready.length && !(await askConfirm({ title: 'Close without saving?', message: `${this.ready.length} ${this.ready.length === 1 ? 'unit is' : 'units are'} not saved yet.`, confirmText: 'Close', danger: true }))) return;
      this.$emit('close');
    },
    restart() { this.rows = []; this.order = []; this.show = false; this.error = ''; this.$nextTick(() => this.$refs.box.focus()); },
    // Read straight from the clipboard: the passwords are never shown in the box
    async paste(e) {
      const { rows, error } = readRows(e.clipboardData.getData('text/plain'));
      this.error = error;
      if (error) return;
      this.busy = 'Finding the units…';
      try {
        this.units = (await Promise.all(this.properties.map(async p => (await loadUnits(p.id)).map(u => ({ id: u.id, unitCode: u.unitCode, propertyId: p.id, property: p.name }))))).flat();
        const find = unitFinder(this.units), list = rows.map(r => { const u = find(r); return { ...r, unitId: u?.id || '', found: !!u, on: true, done: false }; });
        this.pages = {};
        await this.loadPages(list.map(r => r.unitId));
        this.rows = list;
        this.order = [...this.view].sort((a, b) => STATES[a.state][2] - STATES[b.state][2] || a.r.line - b.r.line).map(v => v.r.line);
      } catch (err) { this.rows = []; this.order = []; this.error = friendlyError(err, 'check these units'); }
      this.busy = '';
    },
    // The guest pages of these units' properties, a few at a time
    async loadPages(unitIds) {
      const want = [...new Set(this.units.filter(u => unitIds.includes(u.id)).map(u => u.propertyId))].filter(id => !this.pages[id]);
      const next = async () => { for (let id = want.shift(); id; id = want.shift()) this.pages[id] = { ...blankPage(), ...(await guestCall('load', { propertyId: id })).page }; };
      await Promise.all(Array.from({ length: 5 }, next));
    },
    async choose(row, unitId) {
      this.busy = 'Checking…'; this.error = '';
      try { await this.loadPages([unitId]); row.unitId = unitId; } catch (e) { this.error = e.message; }
      this.busy = '';
    },
    // One save per property. One that fails does not stop the others: its rows stay ready to save
    async save() {
      const todo = this.ready, old = todo.filter(v => v.state === 'replace').length;
      if (old && !(await askConfirm({ title: `Replace ${old} ${old === 1 ? 'password' : 'passwords'}?`, message: 'The old ones are not kept.', confirmText: 'Replace', danger: true }))) return;
      this.saving = true; this.error = '';
      const ids = [...new Set(todo.map(v => v.unit.propertyId))], failed = [];
      let done = 0;
      for (const [i, id] of ids.entries()) {
        this.busy = `Saving ${i + 1} of ${ids.length}…`;
        const mine = todo.filter(v => v.unit.propertyId === id), page = JSON.parse(JSON.stringify(this.pages[id]));
        for (const v of mine) applyPlan(page, v.r.unitId, v.plan);
        try {
          this.pages[id] = { ...blankPage(), ...(await guestCall('save', { propertyId: id, rev: page.rev, page: cleanPage(page) })).page };
          for (const v of mine) v.r.done = true;
          done += mine.length; this.saved = true;
        } catch (e) { failed.push(`${mine[0].unit.property}: ${e.message}`); }
      }
      this.busy = ''; this.saving = false;
      if (done) { toast.ok(`Wi-Fi saved for ${done} ${done === 1 ? 'unit' : 'units'}.`); this.$emit('saved', ids); }
      if (failed.length) this.error = `Not saved. ${failed.join(' ')} Press Paste again to retry.`;
    }
  }
};
</script>

<style scoped>
.wd { max-width: 68rem; }
.wd-how { margin: 0 0 1rem; padding-left: 1.25rem; line-height: 1.7; }
.wd-box { width: 100%; height: auto; padding: 0.75rem; resize: none; }
.wd-bar { display: flex; align-items: center; justify-content: space-between; gap: 0.75rem; margin-bottom: 0.75rem; }
.wd-bar .btn { flex: none; }
.wd-sum { display: flex; flex-wrap: wrap; gap: 0.375rem; }
.wd-scroll { max-height: calc(100vh - 19rem); min-height: 18rem; overflow: auto; border: 1px solid var(--border); border-radius: var(--radius); }
.wd-scroll th { position: sticky; top: 0; z-index: 2; }
.wd-scroll td { padding-block: 0.5rem; }
.wd-scroll small { display: block; color: var(--muted); }
.wd-scroll :deep(.op) { width: 13rem; max-width: 100%; }
.wd-scroll :deep(.op-btn), .wd-scroll :deep(.op-input) { width: 100%; max-width: none; }
.wd-pw { font-family: ui-monospace, Consolas, monospace; overflow-wrap: anywhere; }
.wd-again { margin-right: auto; }
.wd-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
</style>
