<template>
  <!-- 29 Dec 2026 (Khairul): Front desk. The units cleaned on a day and what was reported. Read only; a row opens a popup. -->
  <div class="fd">
    <div class="fd-bar">
      <button type="button" class="btn" @click="day = addDays(day, -1)">‹ Prev</button>
      <div class="fd-date"><DateInput :model-value="day" @update:modelValue="v => { if (v) day = v; }" aria-label="Day" /></div>
      <button type="button" class="btn" @click="day = addDays(day, 1)">Next ›</button>
      <button type="button" class="btn" v-if="day !== today" @click="day = today">Today</button>
      <OptionPicker class="fd-prop" v-model="propertyId" :options="propertyOptions" label="Property" searchable />
      <input class="input fd-search" type="search" v-model="search" placeholder="Search unit or housekeeper" aria-label="Search unit or housekeeper">
    </div>

    <div class="fd-kpis">
      <button type="button" class="card fd-kpi" v-for="c in cards" :key="c.key" :class="{ on: filter === c.key }" :aria-pressed="String(filter === c.key)" @click="filter = c.key">
        <span>{{ c.label }}</span><b>{{ c.n }}</b><small>{{ c.hint }}</small>
      </button>
    </div>

    <div class="card fd-list" v-if="groups.length">
      <div class="fd-row fd-th" aria-hidden="true"><span>Unit</span><span>Cleaned at</span><span>Cleaned by</span><span>Report</span><span>Status</span><span></span></div>
      <template v-for="g in groups" :key="g.name">
        <div class="fd-group">{{ g.name }}</div>
        <button type="button" class="fd-row" v-for="r in g.rows" :key="r.id" @click="openRow(r)">
          <span><b>{{ r.unitCode }}</b><small>{{ kindText(r) }}</small></span>
          <span class="fd-at">{{ timeOf(r) }}</span>
          <span class="fd-who">{{ r.assignedName || r.doneByName || '—' }}</span>
          <span class="fd-rep">{{ reportLine(r) }}<small v-if="r.report?.total">RM {{ Number(r.report.total).toFixed(2) }}</small></span>
          <span class="fd-state"><span class="pill" :class="stateOf(r).color">{{ stateOf(r).label }}</span></span>
          <span class="fd-go" aria-hidden="true">›</span>
        </button>
      </template>
    </div>
    <div class="card fd-empty" v-else>{{ search || propertyId || filter !== 'all' ? 'No cleaned units match.' : 'No units cleaned on ' + dayLabel(day) + '.' }}</div>

    <div class="modal-back" v-if="open" @click.self="close" v-esc="close">
      <div class="modal fd-pop" role="dialog" aria-modal="true" aria-labelledby="fdTitle">
        <div class="fd-head">
          <div class="fd-name">
            <h2 id="fdTitle">{{ open.unitCode }}</h2>
            <div class="fd-soft">{{ [open.propertyName, kindText(open), dayLabel(open.date)].filter(Boolean).join(' · ') }}</div>
          </div>
          <span class="pill" :class="stateOf(open).color">{{ stateOf(open).label }}</span>
          <button type="button" class="icon-btn" aria-label="Close" @click="close">&times;</button>
        </div>
        <div class="fd-facts">
          <div><small>Cleaned by</small><b>{{ open.assignedName || open.doneByName || '—' }}</b></div>
          <div><small>Cleaned at</small><b>{{ timeOf(open) }}</b></div>
        </div>
        <HkReport :report="open.report" />
        <p class="fd-soft" v-if="!open.report">No room report for this cleaning.</p>

        <h3 class="fd-h">Photos of the unit</h3>
        <p class="fd-soft" v-if="photos.loading">Loading photos…</p>
        <div class="notice error" v-else-if="photos.error">{{ photos.error }}</div>
        <p class="fd-soft" v-else-if="!photos.pics.length && !photos.others.length">No photos.</p>
        <div class="fd-thumbs" v-if="photos.pics.length">
          <button type="button" v-for="(p, i) in photos.pics" :key="p.id" :aria-label="'Open photo ' + (i + 1)" @click="photos.at = i"><img :src="p.data" alt=""></button>
        </div>
        <div v-for="f in photos.others" :key="f.id"><a :href="f.link" target="_blank" rel="noopener">{{ f.name }}</a></div>

        <template v-if="open.doneNote"><h3 class="fd-h">Note</h3><p class="fd-note">{{ open.doneNote }}</p></template>
        <div class="modal-foot"><button type="button" class="btn" @click="close">Close</button></div>
      </div>
    </div>
    <PhotoViewer :images="photos.pics" v-model="photos.at" />
  </div>
</template>

<script>
import { addDays, dayLabel, myDay } from '@/lib/cleaning.js';
import { reportLabels } from '@/lib/hk-checklist.js';
import { listFiles, fileBlob } from '@/lib/drive.js';
import DateInput from '@/components/DateInput.vue';
import OptionPicker from '@/components/OptionPicker.vue';
import PhotoViewer from '@/components/PhotoViewer.vue';
import HkReport from './HkReport.vue';

const noPhotos = () => ({ loading: false, error: '', pics: [], others: [], at: null });
const toData = async url => {
  const blob = await (await fetch(url)).blob();
  URL.revokeObjectURL(url);
  return new Promise((ok, no) => { const fr = new FileReader(); fr.onload = () => ok(fr.result); fr.onerror = no; fr.readAsDataURL(blob); });
};
const millis = r => (r.doneAt?.toMillis ? r.doneAt.toMillis() : r.doneAt ? Date.parse(r.doneAt) || 0 : 0);
// The day it was really cleaned, in Malaysia time (a save still on its way has no time yet: today)
const doneDay = r => (millis(r) ? new Date(millis(r) + 8 * 3600e3).toISOString().slice(0, 10) : myDay());
// 'attention' = something was ticked; 'ready' = All good; 'plain' = cleaned before the checklist
const stateKey = r => (!r.report ? 'plain' : r.report.allGood ? 'ready' : 'attention');
const STATES = { ready: { label: 'Ready', color: 'green' }, attention: { label: 'Needs attention', color: 'red' }, plain: { label: 'Cleaned', color: 'grey' } };

export default {
  components: { DateInput, OptionPicker, PhotoViewer, HkReport },
  props: { requests: { type: Array, required: true } },
  data() { const today = myDay(); return { today, day: today, propertyId: '', search: '', filter: 'all', open: null, photos: noPhotos() }; },
  computed: {
    cleaned() { return this.requests.filter(r => r.status === 'done' && doneDay(r) === this.day); },
    propertyOptions() {
      const names = new Map(this.cleaned.map(r => [r.propertyId, r.propertyName || 'Property']));
      return [{ value: '', label: 'All properties' }, ...[...names].sort((a, b) => a[1].localeCompare(b[1])).map(([value, label]) => ({ value, label }))];
    },
    // Property and search apply to the cards' numbers too
    matched() {
      const q = this.search.trim().toLowerCase();
      return this.cleaned.filter(r => (!this.propertyId || r.propertyId === this.propertyId)
        && (!q || [r.unitCode, r.assignedName, r.doneByName].some(x => String(x || '').toLowerCase().includes(q))));
    },
    cards() {
      const n = key => this.matched.filter(r => stateKey(r) === key).length;
      return [{ key: 'all', label: 'Cleaned units', n: this.matched.length, hint: 'All cleaned this day' },
        { key: 'ready', label: 'Ready', n: n('ready'), hint: 'Nothing to report' },
        { key: 'attention', label: 'Needs attention', n: n('attention'), hint: 'Something reported' }];
    },
    groups() {
      const list = this.matched.filter(r => this.filter === 'all' || stateKey(r) === this.filter);
      const by = new Map();
      for (const r of list.sort((a, b) => millis(b) - millis(a))) { const name = r.propertyName || 'Property'; if (!by.has(name)) by.set(name, []); by.get(name).push(r); }
      return [...by].sort((a, b) => a[0].localeCompare(b[0])).map(([name, rows]) => ({ name, rows }));
    }
  },
  watch: { day() { this.propertyId = ''; } },
  methods: {
    addDays, dayLabel,
    stateOf: r => STATES[stateKey(r)],
    timeOf: r => (millis(r) ? new Date(millis(r)).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kuala_Lumpur' }) : 'just now'),
    kindText(r) {
      if (r.slotId === 'checkout') return 'Check-out';
      if (r.slotId === 'makeup') return 'Make up';
      return (r.source === 'staff' ? 'Added by staff' : 'Tenant request') + (r.slotLabel ? ' · ' + r.slotLabel : '');
    },
    reportLine: r => (!r.report ? '—' : r.report.allGood ? 'All good' : reportLabels(r.report)),
    close() { this.open = null; this.photos = noPhotos(); },
    // Photos are read from Drive only when a unit is opened
    async openRow(r) {
      this.open = r;
      this.photos = { ...noPhotos(), loading: true };
      const mine = () => this.open?.id === r.id;
      try {
        const { files } = await listFiles('cleaning-photos', r.id, `${r.unitCode} ${r.date}`);
        const pics = [], others = [];
        for (const f of files) {
          if (!String(f.mimeType || '').startsWith('image/')) { others.push(f); continue; }
          try { pics.push({ id: f.id, data: await toData(await fileBlob('cleaning-photos', f.id, r.id, 600)) }); }
          catch (e) { console.warn('Unit photo:', e); others.push(f); }
          if (!mine()) return;
        }
        if (mine()) this.photos = { ...noPhotos(), pics, others };
      } catch (e) { if (mine()) this.photos = { ...noPhotos(), error: e.message }; }
    }
  }
};
</script>

<style scoped>
.fd-bar { display: flex; flex-wrap: wrap; align-items: center; gap: 9px; margin-bottom: 12px; }
.fd-date { width: 11rem; }
/* The picker button sizes to its text by default: keep it and its list the same width */
.fd-prop { flex: none; width: 14rem; max-width: 100%; }
.fd-prop :deep(.op-btn), .fd-prop :deep(.op-pop) { width: 100%; max-width: none; }
.fd-prop :deep(.op-val) { max-width: none; display: block; }
.fd-search { margin-left: auto; width: 16rem; }
.fd-kpis { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px; margin-bottom: 12px; }
.fd-kpi { display: block; margin: 0; padding: 14px 16px; font: inherit; color: var(--text); text-align: left; cursor: pointer; }
.fd-kpi.on { border-color: var(--accent); box-shadow: inset 0 0 0 1px var(--accent); }
.fd-kpi span, .fd-kpi b, .fd-kpi small { display: block; }
.fd-kpi b { margin-top: 6px; font-size: 28px; }
.fd-kpi small { color: var(--muted); font-size: 12.5px; }
.fd-list { padding: 0; overflow: hidden; }
.fd-row { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)) 24px; gap: 12px; align-items: center; width: 100%; padding: 13px 16px; border: 0; border-top: 1px solid var(--line);
  background: none; font: inherit; font-size: 14px; color: var(--text); text-align: left; }
button.fd-row { cursor: pointer; transition: background var(--fast), box-shadow var(--fast); }
/* Hover and keyboard focus, in the theme colour */
button.fd-row:hover, button.fd-row:focus-visible { background: var(--accent-soft); box-shadow: inset 3px 0 0 var(--accent); }
button.fd-row:hover b, button.fd-row:hover .fd-go, button.fd-row:focus-visible b, button.fd-row:focus-visible .fd-go { color: var(--accent); }
button.fd-row:hover .pill, button.fd-row:focus-visible .pill { background: var(--surface); }
.fd-row > span { min-width: 0; overflow-wrap: anywhere; }
.fd-row small { display: block; margin-top: 2px; font-size: 12px; color: var(--muted); }
.fd-state > .pill { display: inline-block; }
.fd-th { border-top: 0; background: var(--head); color: var(--muted); font-size: 13px; }
.fd-group { padding: 9px 16px; border-top: 1px solid var(--line); background: color-mix(in srgb, var(--head) 50%, var(--surface)); font-size: 13px; font-weight: 600; color: var(--text-2); }
.fd-go { color: var(--muted); }
@media (prefers-reduced-motion: reduce) { button.fd-row { transition: none; } }
.fd-empty { padding: 28px; text-align: center; color: var(--text-2); }
.fd-pop { max-width: 600px; }
.fd-head { display: flex; align-items: flex-start; gap: 12px; padding-bottom: 14px; margin-bottom: 12px; border-bottom: 1px solid var(--border); }
.fd-name { flex: 1; min-width: 0; }
.fd-head h2 { margin: 0; }
.fd-head .pill { margin-top: 4px; }
.fd-soft { color: var(--text-2); font-size: 14px; }
.fd-facts { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 14px; }
.fd-facts small { display: block; font-size: 12px; color: var(--muted); }
.fd-h { margin: 14px 0 8px; font-size: 14px; }
.fd-thumbs { display: flex; flex-wrap: wrap; gap: 8px; }
.fd-thumbs button { width: 92px; height: 92px; padding: 0; border: 1px solid var(--border); border-radius: 10px; overflow: hidden; background: var(--hover); cursor: zoom-in; }
.fd-thumbs img { display: block; width: 100%; height: 100%; object-fit: cover; }
.fd-note { overflow-wrap: anywhere; }
@media (max-width: 700px) {
  .fd-search { margin-left: 0; width: 100%; }
  .fd-prop { flex: 1; width: auto; }
  .fd-kpis { gap: 8px; }
  .fd-kpi { padding: 10px; }
  .fd-kpi small, .fd-th, .fd-go { display: none; }
  /* Phones: unit and status on top, then the time and who, then the report */
  .fd-row { grid-template-columns: 1fr auto; gap: 6px 10px; }
  .fd-row .fd-state { grid-column: 2; grid-row: 1; text-align: right; }
  .fd-row .fd-at, .fd-row .fd-who, .fd-row .fd-rep { font-size: 13px; color: var(--text-2); }
  .fd-row .fd-who { text-align: right; }
  .fd-row .fd-rep { grid-column: 1 / -1; }
}
</style>
