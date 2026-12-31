<template>
  <main class="content ui">
    <!-- Stays in view while the units scroll -->
    <header class="ui-head" ref="head" :class="{ up: headUp }">
      <div class="ui-title">
        <h1>Unit Inspections</h1>
        <div class="ui-seg" role="group" aria-label="View">
          <button type="button" :aria-pressed="String(view === 'list')" @click="setView('list')">List</button>
          <button type="button" :aria-pressed="String(view === 'table')" @click="setView('table')">Table</button>
        </div>
        <button type="button" class="btn ui-export" :disabled="!shown.length || exporting" @click="exportExcel">{{ exporting ? 'Preparing…' : 'Export to Excel' }}</button>
      </div>
      <div class="ui-find">
        <OptionPicker v-model="propertyId" :options="propertyOptions" label="Property" searchable placeholder="Choose a property" @change="open" />
        <input class="input" type="search" v-model="search" aria-label="Find a unit" placeholder="Find a unit">
      </div>
      <div class="ui-chips" role="group" aria-label="Show">
        <button type="button" v-for="f in filters" :key="f.id" :aria-pressed="String(filter === f.id)" @click="setFilter(f.id)">{{ f.label }}</button>
      </div>
    </header>

    <div class="loading-bar" v-if="loading" role="status" aria-label="Loading"></div>
    <div class="notice error" v-if="error">{{ error }}</div>
    <p class="ui-none" v-else-if="!loading && !properties.length">No property is assigned to you. Ask a Director to add one on Staff Accounts.</p>
    <p class="ui-none" v-else-if="!loading && !units.length && offline">Units not saved on this device yet. Open this property once with internet before you go on site.</p>
    <p class="ui-none" v-else-if="!loading && propertyId && !units.length">This property has no units. Add them in Properties first.</p>
    <p class="ui-none" v-else-if="!loading && propertyId && !shown.length">No units match. Clear the search or choose All.</p>

    <template v-if="!error && shown.length">
      <ul class="ui-list card" v-if="view === 'list'">
        <li v-for="r in shown" :key="r.id">
          <router-link :to="linkOf(r)">
            <span class="ui-main"><b>{{ r.unit }}</b> <span class="ui-type">{{ r.type }}</span><span class="ui-next">{{ r.next }}</span></span>
            <span class="ui-due" :class="{ late: r.late, soon: r.soon }" v-if="r.due">{{ r.due }}</span>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>
          </router-link>
        </li>
      </ul>

      <!-- Not class="table": lib/card-tables.js would turn it into cards on a phone, and this one keeps its frozen headings -->
      <div class="ui-scroll card" v-else @scroll.passive="fold" tabindex="0" role="region" aria-label="Unit inspections table">
        <table class="ui-table">
          <thead><tr>
            <th scope="col" class="c-no">No</th><th scope="col" class="c-unit">Unit</th><th scope="col">Type</th><th scope="col">Inspected date</th><th scope="col">Defects</th><th scope="col" class="wide">Remarks</th>
            <th scope="col">Defects done</th><th scope="col">Inspector</th><th scope="col">Reno start</th><th scope="col">Reno completed</th><th scope="col">Reno checked</th><th scope="col" class="wide">Completion comment</th>
          </tr></thead>
          <tbody>
            <tr v-for="(r, i) in shown" :key="r.id">
              <td class="c-no">{{ i + 1 }}</td>
              <th scope="row" class="c-unit"><router-link :to="linkOf(r)">{{ r.unit }}</router-link></th>
              <td>{{ r.type || '–' }}</td><td>{{ r.date || '–' }}</td>
              <td><span class="pill" :class="r.tone">{{ r.status }}</span></td>
              <td class="wide">{{ r.remark || '–' }}</td>
              <td>{{ r.done || '–' }}<small :class="{ late: r.late, soon: r.soon }" v-if="r.daysOn === 'fix'">{{ r.due }}</small></td>
              <td>{{ r.by || '–' }}</td><td>{{ r.start || '–' }}</td>
              <td>{{ r.comp || '–' }}<small :class="{ late: r.late, soon: r.soon }" v-if="r.daysOn === 'reno'">{{ r.due }}</small></td>
              <td>{{ r.chk || '–' }}</td><td class="wide">{{ r.note || '–' }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>
  </main>
</template>

<script>
// Unit Inspections (31 Dec 2026): every unit of one property and what it waits for. Tap one to inspect it, recheck its
// fixes or record its renovation (UnitInspection.vue). What each line says is worked out in lib/unit-inspections.js.
import { loadProperties, loadUnits, friendlyError, loadXlsxLib, download } from '@/lib/finance-data.js';
import { lastProperty, rememberProperty } from '@/lib/last-property.js';
import { liveMixin } from '@/lib/use-live.js';
import { pwa } from '@/lib/pwa.js';
import { UI_PATH, FILTERS, inspectionsQuery, defectsQuery, byInspection, rowOf, inFilter, byUrgency, tableRows, TABLE_HEAD, today } from '@/lib/unit-inspections.js';
import OptionPicker from '@/components/OptionPicker.vue';

const KEEP = 'wb-unit-inspections';
const kept = () => { try { return JSON.parse(sessionStorage.getItem(KEEP)) || {}; } catch (_) { return {}; } };

export default {
  mixins: [liveMixin],
  components: { OptionPicker },
  data() {
    const k = kept();
    return { properties: [], propertyId: '', units: [], inspections: null, defects: null, unitsReady: false, error: '', search: '', exporting: false,
      filter: FILTERS.some(([id]) => id === k.filter) ? k.filter : 'all', view: k.view || 'list', day: today(), headUp: false, y: 0 };
  },
  computed: {
    offline() { return pwa.offline; },
    loading() { return !this.error && (!this.unitsReady || (!!this.propertyId && (!this.inspections || !this.defects))); },
    propertyOptions() { return this.properties.map(p => ({ value: p.id, label: p.name })); },
    rows() {
      if (this.loading) return [];
      const by = {}, defects = byInspection(this.defects || []);
      for (const i of this.inspections || []) (by[i.unitId] = by[i.unitId] || []).push(i);
      return this.units.map(u => rowOf(u, by[u.id], defects, this.day));
    },
    found() { const q = this.search.trim().toLowerCase(); return q ? this.rows.filter(r => String(r.unit).toLowerCase().includes(q)) : this.rows; },
    filters() { return FILTERS.map(([id, name]) => ({ id, label: `${name} ${this.found.filter(r => inFilter(r, id)).length}` })); },
    // List: most urgent first. Table: unit order, like the paper one.
    shown() { const l = this.found.filter(r => inFilter(r, this.filter)); return this.view === 'list' ? byUrgency(l) : l; }
  },
  mounted() {
    // What scrolls is a box around the page on some screens and the window on others
    let el = this.$el.parentElement;
    while (el && !(/auto|scroll/.test(getComputedStyle(el).overflowY) && el.scrollHeight >= el.clientHeight)) el = el.parentElement;
    this.scroller = el && el !== document.documentElement ? el : window;
    this.scroller.addEventListener('scroll', this.onScroll, { passive: true });
  },
  beforeUnmount() { this.scroller?.removeEventListener('scroll', this.onScroll); },
  async created() {
    import('./UnitInspection.vue').catch(() => {});   // fetched now, so opening a unit works with no connection
    try {
      this.properties = await loadProperties();
      const last = lastProperty();
      this.propertyId = this.properties.find(p => p.id === last)?.id || this.properties[0]?.id || '';
      if (this.propertyId) await this.open(); else this.unitsReady = true;
    } catch (e) { this.error = friendlyError(e, 'load your properties'); }
  },
  methods: {
    // Phone: only the filter buttons stay while scrolling down; scrolling up a little brings the whole heading back
    onScroll() {
      const y = Math.max(0, this.scroller === window ? window.scrollY : this.scroller.scrollTop);
      if (Math.abs(y - this.y) < 8) return;
      if (y < 120) this.headUp = false; else this.headUp = y < this.y;
      this.y = y;
    },
    // Phone, table view: the first scroll inside the table also moves the heading away, so the table gets the room
    fold(e) {
      if (e.target.scrollTop < 10 || window.innerWidth > 600) return;
      const el = this.scroller === window ? document.documentElement : this.scroller;
      if (el.scrollTop < el.scrollHeight - el.clientHeight - 2) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    },
    linkOf(r) { return { path: `${UI_PATH}/${r.id}`, query: { p: this.propertyId } }; },
    keep() { try { sessionStorage.setItem(KEEP, JSON.stringify({ filter: this.filter, view: this.view })); } catch (_) { /* no browser storage */ } },
    setView(v) { this.view = v; this.keep(); },
    setFilter(id) { this.filter = id; this.keep(); },
    async open() {
      const id = this.propertyId;
      rememberProperty(id);
      Object.assign(this, { units: [], unitsReady: false, inspections: null, defects: null, error: '', day: today() });
      const onError = e => { if (this.propertyId === id) this.error = e.friendly || friendlyError(e, 'load the inspections'); };
      this.live('inspections', inspectionsQuery(id), rows => { this.inspections = rows; }, { onError });
      this.live('defects', defectsQuery(id), rows => { this.defects = rows; }, { onError });
      try { const units = await loadUnits(id); if (this.propertyId === id) this.units = units; }
      catch (e) { onError(e); }
      if (this.propertyId === id) this.unitsReady = true;
    },
    async exportExcel() {
      this.exporting = true;
      try {
        const X = await loadXlsxLib(), wb = X.utils.book_new(), rows = tableRows(this.shown);
        const ws = X.utils.aoa_to_sheet([TABLE_HEAD, ...rows]);
        TABLE_HEAD.forEach((h, c) => { ws[X.utils.encode_cell({ r: 0, c })].s = { font: { bold: true }, fill: { fgColor: { rgb: 'EEF0F3' } }, alignment: { wrapText: true, vertical: 'top' } }; });
        rows.forEach((_, r) => { ws[X.utils.encode_cell({ r: r + 1, c: 5 })].s = { alignment: { wrapText: true, vertical: 'top' } }; });
        ws['!cols'] = [5, 12, 10, 14, 16, 38, 18, 18, 14, 16, 16, 38].map(wch => ({ wch }));
        X.utils.book_append_sheet(wb, ws, 'Unit Inspections');
        const name = this.properties.find(p => p.id === this.propertyId)?.name || 'property';
        download(`Unit Inspections ${name} ${this.day}.xlsx`.replace(/[\\/:*?"<>|]/g, '-'), X.write(wb, { bookType: 'xlsx', type: 'array' }), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      } catch (e) { this.error = friendlyError(e, 'make the Excel file'); }
      this.exporting = false;
    }
  }
};
</script>

<style scoped>
.ui-head { position: sticky; top: var(--topbar-h, 60px); z-index: 4; background: var(--bg); display: grid; gap: 10px; margin: -20px -16px 14px; padding: 16px 16px 10px; border-bottom: 1px solid var(--border); }
.ui-title { display: flex; align-items: center; gap: 12px; }
.ui-title h1 { margin: 0; font-size: 1.375rem; margin-right: auto; }
.ui-seg { display: flex; padding: 2px; border: 1px solid var(--border); border-radius: 10px; background: var(--surface); }
.ui-seg button { height: 38px; padding: 0 14px; border: 0; border-radius: 8px; background: none; color: var(--text-2); font-weight: 600; }
.ui-seg button[aria-pressed="true"] { background: var(--accent-soft); color: var(--accent); }
.ui-find { display: grid; grid-template-columns: minmax(0, 280px) minmax(0, 240px); gap: 10px; }
.ui-find .input, .ui-find :deep(.op), .ui-find :deep(.op .select) { width: 100%; min-width: 0; }
.ui-find :deep(.op-val) { display: block; max-width: 100%; }
.ui-chips { display: flex; gap: 8px; overflow-x: auto; scrollbar-width: none; margin: 0 -16px; padding: 2px 16px; }
.ui-chips::-webkit-scrollbar { display: none; }
.ui-chips button { flex: none; height: 38px; padding: 0 14px; border: 1px solid var(--border); border-radius: 999px; background: var(--surface); color: var(--text-2); font-weight: 600; font-size: .8125rem; }
.ui-chips button[aria-pressed="true"] { background: var(--accent); border-color: var(--accent); color: #fff; }
.ui-none { color: var(--muted); text-align: center; padding: 32px 12px; }
.ui-list { list-style: none; margin: 0; padding: 0; overflow: hidden; }
.ui-list li + li { border-top: 1px solid var(--line); }
.ui-list a { display: flex; align-items: center; gap: 12px; min-height: 66px; padding: 10px 14px; }
.ui-list a:active { background: var(--hover); }
.ui-list svg { flex: none; color: var(--muted); }
.ui-main { flex: 1; min-width: 0; font-size: .9375rem; }
.ui-type { color: var(--muted); font-size: .8125rem; }
.ui-next { display: block; color: var(--text-2); font-size: .875rem; margin-top: 2px; }
.ui-due { flex: none; font-size: .8125rem; font-weight: 600; color: var(--muted); }
.late { color: var(--red) !important; } .soon { color: var(--amber); }
.ui-scroll { overflow: auto; max-height: calc(100dvh - 270px); min-height: 260px; padding: 0; overscroll-behavior-x: contain; }
.ui-table { border-collapse: separate; border-spacing: 0; min-width: 1320px; width: 100%; font-size: .8125rem; }
.ui-table th, .ui-table td { text-align: left; padding: 11px 10px; border-bottom: 1px solid var(--line); background: var(--surface); vertical-align: top; }
.ui-table thead th { position: sticky; top: 0; z-index: 2; background: var(--head); color: var(--text-2); font-size: .75rem; font-weight: 600; white-space: nowrap; }
.ui-table .c-no { position: sticky; left: 0; z-index: 1; width: 44px; min-width: 44px; }
.ui-table .c-unit { position: sticky; left: 44px; z-index: 1; min-width: 96px; border-right: 1px solid var(--border); }
.ui-table thead .c-no, .ui-table thead .c-unit { z-index: 3; }
.ui-table .c-unit a { color: var(--accent); font-weight: 600; display: block; }
.ui-table .wide { min-width: 200px; }
.ui-table .pill { white-space: nowrap; }
.ui-table small { display: block; color: var(--muted); font-size: .75rem; }
@media (max-width: 600px) {
  .ui-find { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); }
  .ui-find .input { font-size: 16px; }
  .ui-export { display: none; }
  .ui-table .c-no { display: none; }
  .ui-table .c-unit { left: 0; }
  .ui { padding-bottom: 12px; }
  /* Title 44 + gap 8 + search 44 + gap 8 slide away under the top bar; the filter row (54) stays */
  .ui-head { top: calc(var(--topbar-h, 60px) - 104px); gap: 8px; padding: 8px 16px; transition: top .2s; }
  .ui-head.up { top: var(--topbar-h, 60px); }
  .ui-title { height: 44px; } .ui-find { height: 44px; }
  .ui-list a { min-height: 54px; padding: 7px 14px; gap: 8px; }
  .ui-main { display: flex; align-items: center; justify-content: space-between; gap: 4px 10px; flex-wrap: wrap; }
  .ui-main b { flex: none; } .ui-type { margin-right: auto; }
  .ui-next { margin: 0; font-size: .8125rem; text-align: right; }
  .ui-due { font-size: .75rem; }
  .ui-scroll { max-height: calc(100dvh - 202px - env(safe-area-inset-bottom, 0px)); }
}
@media (prefers-reduced-motion: reduce) { .ui-head { transition: none; } }
</style>
