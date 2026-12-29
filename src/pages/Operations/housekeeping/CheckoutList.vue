<template>
  <!-- Without manage (My Cleaning Tasks) it looks like the Assigned cleanings card there: one card per unit -->
  <section class="card co">
    <div class="co-head">
      <h2>Check-outs and make ups</h2>
      <span class="co-sum" v-if="manage && !loading && !error && rows.length">{{ summary }}</span>
      <span class="co-count" v-if="!manage && rows.length">{{ rows.length }}</span>
      <div class="co-tools">
        <div class="co-date" v-if="!date"><DateInput v-model="own" /></div>
        <button type="button" class="btn btn-sm" @click="load" :disabled="loading">Refresh</button>
      </div>
    </div>
    <div class="notice error" v-if="error">{{ error }}</div>
    <div class="co-empty" v-else-if="loading">Loading…</div>
    <div class="co-empty" v-else-if="!rows.length">No check-outs or make ups on this day. The list is only as current as the last eZee upload.</div>
    <template v-else-if="!manage">
      <article class="co-task" v-for="c in rows" :key="c.key">
        <div class="co-day" aria-hidden="true"><span>{{ dayPart('weekday') }}</span><b>{{ +day.slice(8, 10) }}</b><span>{{ dayPart('month') }}</span></div>
        <div class="co-body">
          <div class="co-unit">{{ c.unitCode }} <span>· {{ c.propertyName }}</span></div>
          <span class="pill co-tag" :class="c.kind === 'makeup' ? 'blue' : 'grey'">{{ c.kind === 'makeup' ? 'Make up · check-in tomorrow' : 'Check-out' }}</span>
        </div>
        <span class="pill co-status" :class="c.status === 'done' ? 'green' : c.status ? 'blue' : 'grey'">{{ c.status === 'done' ? 'Done · ' + c.assignedName : c.status ? c.assignedName : 'Not assigned' }}</span>
      </article>
    </template>
    <div class="co-prop" v-for="g in (manage ? groups : [])" :key="g.id">
      <div class="co-ph"><b>{{ g.name }}</b><span>{{ g.rows.length + (g.rows.length === 1 ? ' unit' : ' units') }}</span></div>
      <div class="co-row" v-for="c in g.rows" :key="c.key">
        <b class="co-u">{{ c.unitCode }}</b>
        <span class="pill co-tag" :class="c.kind === 'duty' ? 'green' : c.kind === 'makeup' ? 'blue' : 'grey'">{{ c.kind === 'duty' ? 'Assigned' : c.kind === 'makeup' ? 'Make up · check-in tomorrow' : 'Check-out' }}</span>
        <!-- A roster cleaning is changed on the duty itself, so only the name shows here -->
        <select v-if="c.status !== 'done' && c.kind !== 'duty'" class="input co-sel" :value="c.uid" :disabled="!!busy || (!g.staff.length && !c.uid)"
          :aria-label="'Housekeeper for ' + c.unitCode" @change="assign(g, c, $event.target)">
          <option value="" disabled>{{ g.staff.length ? 'Choose housekeeper' : 'Nobody on duty here' }}</option>
          <option v-if="c.uid && !g.staff.some(p => p.uid === c.uid)" :value="c.uid">{{ c.assignedName }}</option>
          <option v-for="p in g.staff" :key="p.uid" :value="p.uid">{{ p.name }}</option>
        </select>
        <span v-else class="co-st">
          <span class="pill" :class="c.status === 'done' ? 'green' : c.status ? 'blue' : 'grey'">{{ c.status === 'done' ? 'Done · ' + c.assignedName : c.status ? c.assignedName : 'Not assigned' }}</span>
        </span>
      </div>
    </div>
  </section>
</template>

<script>
// 10 Dec 2026 (Khairul): check-outs and make ups. manage = the PIC on Housekeeping > Today (picking a housekeeper on
// duty at that property in a unit's drop-down saves at once). Without it: the read-only list on My Cleaning Tasks (own date box).
import DateInput from '@/components/DateInput.vue';
import { useSession } from '@/stores/session.js';
import { friendlyError } from '@/lib/finance-data.js';
import { toast } from '@/lib/toast.js';
import { myDay } from '@/lib/cleaning.js';
import { loadCheckouts, assignCheckout } from '@/lib/checkouts.js';

const me = useSession();

export default {
  components: { DateInput },
  props: { date: { type: String, default: '' }, manage: Boolean, requests: { type: Array, default: () => [] }, entries: { type: Array, default: () => [] }, housekeepers: { type: Array, default: () => [] }, cfg: { type: Object, default: null } },
  emits: ['open'],
  data() { return { own: myDay(), list: [], loading: true, busy: '', error: '' }; },
  computed: {
    day() { return this.date || this.own; },
    // On the PIC page the live requests win over what the server said, so an assign shows at once
    rows() {
      if (!this.manage) return this.list.map(c => ({ ...c, key: c.kind + '|' + c.propertyId + '|' + (c.unitId || c.unitCode) }));
      const today = this.requests.filter(r => r.date === this.day);
      const unitOf = x => x.propertyId + '|' + (x.unitId || x.unitCode);
      // Given out by the duty roster (lib/duty-jobs.js), for a unit with no check-out or make up
      const duty = r => r.slotId === 'duty' && ['assigned', 'done'].includes(r.status);
      const out = this.list.map(c => {
        const unit = unitOf(c), mine = today.filter(r => r.slotId === c.kind && unitOf(r) === unit);
        const job = mine.find(r => ['assigned', 'done', 'pending'].includes(r.status)) || mine[0] || null;
        const shown = (job && ['assigned', 'done'].includes(job.status) ? job : null) || today.find(r => duty(r) && unitOf(r) === unit) || null;
        return { ...c, key: c.kind + '|' + unit, job: shown || job, status: shown?.status || '', uid: shown?.assignedUid || '', assignedName: shown?.assignedName || '' };
      });
      const listed = new Set(this.list.map(unitOf));
      for (const r of today.filter(x => duty(x) && !listed.has(unitOf(x)))) {
        out.push({ key: 'duty|' + r.id, kind: 'duty', propertyId: r.propertyId, propertyName: r.propertyName, unitId: r.unitId, unitCode: r.unitCode,
          job: r, status: r.status, uid: r.assignedUid, assignedName: r.assignedName });
      }
      return out;
    },
    groups() {
      const by = new Map();
      for (const c of this.rows) {
        if (!by.has(c.propertyId)) {
          const on = new Set(this.entries.filter(e => e.propertyId === c.propertyId).map(e => e.uid));
          by.set(c.propertyId, { id: c.propertyId, name: c.propertyName, rows: [], staff: this.housekeepers.filter(h => on.has(h.uid)) });
        }
        by.get(c.propertyId).rows.push(c);
      }
      const list = [...by.values()].sort((a, b) => String(a.name).localeCompare(String(b.name)));
      for (const g of list) g.rows.sort((a, b) => String(a.unitCode).localeCompare(String(b.unitCode), undefined, { numeric: true }));
      return list;
    },
    open() { return this.rows.filter(c => !c.status).length; },
    summary() {
      const n = k => this.rows.filter(c => c.kind === k).length, out = n('checkout'), up = n('makeup'), duty = n('duty');
      return `${out} check-out${out === 1 ? '' : 's'} · ${up} make up${up === 1 ? '' : 's'}${duty ? ` · ${duty} assigned` : ''} · ${this.open} not assigned`;
    }
  },
  watch: {
    day() { this.load(); },
    open(n) { this.$emit('open', n); }
  },
  created() { this.load(); },
  methods: {
    dayPart(part) { return new Date(this.day + 'T00:00:00Z').toLocaleDateString('en-GB', { [part]: 'short', timeZone: 'UTC' }); },
    async load() {
      const day = this.day;
      this.loading = true; this.error = ''; this.list = [];
      try { const list = await loadCheckouts(day); if (day === this.day) this.list = list; }
      catch (e) { if (day === this.day) this.error = e.message; }
      if (day === this.day) this.loading = false;
    },
    async assign(g, c, box) {
      const who = g.staff.find(p => p.uid === box.value);
      if (!who) return;
      this.busy = c.key;
      try {
        await assignCheckout(c, this.day, who, c.job, this.cfg, me);
        toast(`${c.unitCode} given to ${who.name}`);
      } catch (e) {
        box.value = c.uid;   // not saved: show who had it before
        toast(e.code ? friendlyError(e, 'assign this unit') : e.message);
      }
      this.busy = '';
    }
  }
};
</script>

<style scoped>
.co { margin-bottom: 16px; }
.co-head { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.co-head h2 { margin: 0; font-size: 16px; }
.co-sum { color: var(--text-2); font-size: 14px; }
.co-tools { display: flex; align-items: center; gap: 8px; margin-left: auto; }
.co-date { width: 170px; }
.co-count { min-width: 22px; padding: 1px 8px; border-radius: 999px; background: var(--head, #eef0f2); color: var(--text-2); font-size: 12px; font-weight: 700; text-align: center; }
.co-task { display: grid; grid-template-columns: 64px minmax(0, 1fr) auto; gap: 16px; align-items: center; margin-top: 10px; padding: 16px; border: 1px solid var(--border); border-left-width: 3px; border-radius: 12px; }
.co-day { display: flex; flex-direction: column; align-items: center; justify-content: center; height: 64px; border-radius: 10px; background: var(--head, #f3f4f6); line-height: 1.1; }
.co-day span { font-size: 11px; color: var(--text-2); }
.co-day b { font-size: 22px; }
.co-body { display: grid; gap: 6px; min-width: 0; }
.co-unit { font-size: 15px; font-weight: 700; overflow-wrap: anywhere; }
.co-unit span { font-weight: 400; color: var(--text-2); }
.co-empty { padding: 16px 0 4px; color: var(--text-2); font-size: 14px; }
.co-prop { margin-top: 14px; border: 1px solid var(--border); border-radius: 12px; }
.co-ph { display: flex; align-items: baseline; gap: 10px; padding: 12px 16px; background: var(--head, #f7f8f9); border-radius: 12px 12px 0 0; }
.co-ph span { color: var(--text-2); font-size: 13px; }
.co-row { display: grid; grid-template-columns: 140px minmax(0, 1fr) 260px; gap: 12px; align-items: center; min-height: 60px; padding: 8px 16px; border-top: 1px solid var(--border); font-size: 14px; }
.co-u { overflow-wrap: anywhere; }
.co-tag { justify-self: start; }
.co-sel { width: 100%; }
.co-st { justify-self: end; }
@media (max-width: 600px) {
  .co-row { grid-template-columns: minmax(0, 1fr) auto; }
  .co-sel, .co-st { grid-column: 1 / -1; justify-self: stretch; }
  .co-task { grid-template-columns: 56px minmax(0, 1fr); gap: 12px; padding: 14px; }
  .co-day { height: 56px; }
  .co-status { grid-column: 1 / -1; justify-self: start; }
}
</style>
