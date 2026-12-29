<template>
  <div>
    <div class="loading-bar" v-show="loading || busy"></div>
    <div class="notice error" v-if="error">{{ error }}</div>

    <div class="qr-bar">
      <input class="input qr-search" v-model="q" type="search" placeholder="Search unit" aria-label="Search unit">
      <span class="qr-sp"></span>
      <button type="button" class="btn" :disabled="busy || !withCode.length" @click="printAll">Print all (PDF)</button>
      <button type="button" class="btn btn-primary" v-if="without.length && ready" :disabled="busy" @click="createAll">{{ progress || `Create for all without one (${without.length})` }}</button>
    </div>

    <section class="card qr-table">
      <div class="qr-row qr-th"><span>QR</span><span>Unit</span><span>Created</span><span>Codes that scan</span><span></span></div>
      <div class="qr-empty" v-if="!rows.length">{{ loading ? 'Loading…' : 'No units to show.' }}</div>
      <div class="qr-row" v-for="r in rows" :key="r.unit.id">
        <button type="button" class="qr-open" v-if="r.current" :aria-label="'View QR code for ' + r.unit.unitCode" title="View" @click="openId = r.unit.id">
          <svg class="qr-thumb" :viewBox="`-2 -2 ${r.shape.size + 4} ${r.shape.size + 4}`" shape-rendering="crispEdges" aria-hidden="true"><path :d="r.shape.path" /></svg>
        </button>
        <span v-else class="qr-none"></span>
        <span class="qr-unit"><b>{{ r.unit.unitCode }}</b><small>{{ ownerName(r.unit) }}</small></span>
        <span class="qr-made" v-if="r.current">{{ day(r.current.createdAt) }}<small>by {{ r.current.createdByName }}</small></span>
        <span class="qr-made qr-soft" v-else>{{ r.all.length ? 'All codes disabled' : 'No code yet' }}</span>
        <span class="qr-n"><span class="pill green" v-if="r.live">{{ r.live + (r.live === 1 ? ' code' : ' codes') }}</span></span>
        <span class="qr-acts">
          <template v-if="r.current">
            <button type="button" class="btn btn-sm" @click="openId = r.unit.id">View</button>
            <button type="button" class="btn btn-sm" @click="print(r)">Print</button>
            <button type="button" class="btn btn-sm" :disabled="busy" @click="recreate(r)">Re-create</button>
          </template>
          <template v-else>
            <button type="button" class="btn btn-sm" v-if="r.all.length" @click="openId = r.unit.id">View</button>
            <button type="button" class="btn btn-sm btn-primary" :disabled="busy || !ready" @click="create(r)">Create QR</button>
          </template>
        </span>
      </div>
    </section>

    <Teleport to="body">
      <div class="modal-back" v-if="open" @click.self="openId = ''" v-esc="() => { openId = '' }">
        <div class="modal qr-pop" role="dialog" aria-modal="true" :aria-label="'QR code for ' + open.unit.unitCode">
          <div class="qr-ph">
            <div><h2>{{ open.unit.unitCode }}</h2><div class="qr-soft">{{ property.name }}<template v-if="open.current"> · current code, created {{ day(open.current.createdAt) }}</template></div></div>
            <button type="button" class="icon-btn" aria-label="Close" @click="openId = ''">×</button>
          </div>
          <template v-if="open.current">
            <div class="qr-big"><svg :viewBox="`-4 -4 ${open.shape.size + 8} ${open.shape.size + 8}`" shape-rendering="crispEdges" role="img" aria-label="QR code"><path :d="open.shape.path" /></svg></div>
            <div class="qr-btns">
              <button type="button" class="btn" @click="download(open)">Download</button>
              <button type="button" class="btn" @click="print(open)">Print</button>
              <button type="button" class="btn" :disabled="busy" @click="recreate(open)">Re-create</button>
            </div>
          </template>
          <template v-if="older.length">
            <h3>Older codes</h3>
            <div class="qr-old" v-for="c in older" :key="c.code">
              <svg class="qr-mini" :class="{ off: c.disabled }" :viewBox="`-2 -2 ${c.shape.size + 4} ${c.shape.size + 4}`" shape-rendering="crispEdges" aria-hidden="true"><path :d="c.shape.path" /></svg>
              <span class="qr-ot">{{ day(c.createdAt) }}<small>{{ c.disabled ? 'Disabled by ' + (c.disabledByName || 'someone') : 'Still scans' }}</small></span>
              <span class="pill grey" v-if="c.disabled">Disabled</span>
              <button type="button" class="btn btn-sm" v-else :disabled="busy" @click="disable(c)">Disable</button>
            </div>
          </template>
        </div>
      </div>
    </Teleport>
    <QrPrintDialog v-if="printing" :items="printing.items" :property="property.name || ''" :busy="making" @close="printing = null" @create="pdf" />
    <FileViewer ref="viewer" />
  </div>
</template>

<script>
// Portfolio > Properties > QR codes (29 Dec 2026, Khairul). Data and drawing: lib/unit-qr.js.
import FileViewer from '@/components/FileViewer.vue';
import QrPrintDialog from './QrPrintDialog.vue';
import { useSession } from '@/stores/session.js';
import { ownerLabel } from '@/lib/portfolio-data.js';
import { friendlyError } from '@/lib/finance-data.js';
import { askConfirm } from '@/lib/confirm.js';
import { toast } from '@/lib/toast.js';
import { loadCodes, createCode, disableCode, qrShape, qrPng, labelsPdf } from '@/lib/unit-qr.js';

const me = useSession();
const byCode = (a, b) => String(a.unitCode).localeCompare(String(b.unitCode), undefined, { numeric: true });

export default {
  components: { FileViewer, QrPrintDialog },
  props: { property: { type: Object, required: true }, units: { type: Array, default: () => [] }, owners: { type: Array, default: () => [] } },
  data() { return { codes: [], q: '', openId: '', loading: true, ready: false, busy: false, progress: '', error: '', printing: null, making: false }; },
  computed: {
    all() {
      return this.units.filter(u => u.propertyId === this.property.id).sort(byCode).map(unit => {
        const all = this.codes.filter(c => c.unitId === unit.id), current = all.find(c => !c.disabled) || null;
        return { unit, all, current, live: all.filter(c => !c.disabled).length, shape: current ? qrShape(current.code) : null };
      });
    },
    rows() { const q = this.q.trim().toLowerCase(); return q ? this.all.filter(r => String(r.unit.unitCode).toLowerCase().includes(q)) : this.all; },
    withCode() { return this.all.filter(r => r.current); },
    without() { return this.all.filter(r => !r.current); },
    open() { return this.all.find(r => r.unit.id === this.openId) || null; },
    older() { const o = this.open; return o ? o.all.filter(c => c !== o.current).map(c => ({ ...c, shape: qrShape(c.code) })) : []; }
  },
  watch: { 'property.id': { immediate: true, handler() { this.load(); } } },
  methods: {
    async load() {
      const id = this.property.id;
      this.loading = true; this.ready = false; this.error = ''; this.codes = []; this.openId = '';
      try {
        const codes = await loadCodes(id);
        if (id !== this.property.id) return;
        this.codes = codes; this.ready = true;
      } catch (e) { this.error = friendlyError(e, 'load the QR codes'); }
      this.loading = false;
    },
    day(t) { return (t?.toDate?.() || new Date(t?.toMillis?.() ?? Date.now())).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }); },
    ownerName(u) { return ownerLabel(this.owners, u.ownerId); },
    async create(r) {
      this.busy = true;
      try { this.codes.unshift(await createCode(this.property.id, r.unit, me)); toast.ok(`QR code made for ${r.unit.unitCode}`); }
      catch (e) { toast.error(friendlyError(e, 'make the code')); }
      this.busy = false;
    },
    async recreate(r) {
      if (!(await askConfirm({ title: `New QR code for ${r.unit.unitCode}?`, message: 'Stickers already printed keep working. You can disable old codes under View.', confirmText: 'Re-create' }))) return;
      await this.create(r);
    },
    // One at a time: a batch would pass the rules' limit on lookups
    async createAll() {
      const list = this.without.map(r => r.unit);
      if (!(await askConfirm({ title: `Create ${list.length} QR ${list.length === 1 ? 'code' : 'codes'}?`, message: 'One for each unit that has none.', confirmText: 'Create' }))) return;
      this.busy = true;
      let n = 0;
      try {
        for (const unit of list) { this.progress = `Creating ${n + 1} of ${list.length}…`; this.codes.unshift(await createCode(this.property.id, unit, me)); n++; }
        toast.ok(`${n} QR ${n === 1 ? 'code' : 'codes'} made`);
      } catch (e) { toast.error(`${n} of ${list.length} made. ` + friendlyError(e, 'make the rest')); }
      this.busy = false; this.progress = '';
    },
    async disable(c) {
      if (!(await askConfirm({ title: 'Disable this code?', message: 'Stickers with this code stop working. This cannot be undone.', confirmText: 'Disable', danger: true }))) return;
      this.busy = true;
      try {
        const data = await disableCode(c.code, me);
        this.codes = this.codes.map(x => (x.code === c.code ? { ...x, ...data } : x));
      } catch (e) { toast.error(friendlyError(e, 'disable the code')); }
      this.busy = false;
    },
    label(r) { return { code: r.current.code, unitCode: r.unit.unitCode, propertyName: this.property.name || '' }; },
    // Print asks for the size first (QrPrintDialog), then makes the PDF
    async pdf(size) {
      const job = this.printing;
      this.making = true;
      try {
        const blob = await labelsPdf(job.items, size);
        this.printing = null; this.openId = '';
        this.$refs.viewer.openLocal(blob, job.name);
      } catch (e) { toast.error(friendlyError(e, 'make the PDF')); }
      this.making = false;
    },
    print(r) { this.openId = ''; this.printing = { items: [this.label(r)], name: `QR ${r.unit.unitCode}.pdf` }; },
    printAll() { this.printing = { items: this.withCode.map(r => this.label(r)), name: `QR codes ${this.property.name || ''}.pdf` }; },
    async download(r) {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(await qrPng(r.current.code, r.unit.unitCode, this.property.name || ''));
      a.download = `QR ${r.unit.unitCode}.png`.replace(/[\\/:*?"<>|]/g, '-');
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    }
  }
};
</script>

<style scoped>
.qr-bar { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; margin-bottom: 12px; }
.qr-search { max-width: 280px; }
.qr-sp { flex: 1; }
.qr-table { padding: 0; overflow: hidden; }
.qr-row { display: grid; grid-template-columns: minmax(96px, 1fr) minmax(0, 1.1fr) minmax(0, 1.1fr) minmax(0, .9fr) 250px; gap: 14px; align-items: center; padding: 11px 18px; border-top: 1px solid var(--border); }
.qr-th { border-top: 0; background: var(--head); color: var(--muted); font-size: 13px; }
.qr-empty { padding: 24px; text-align: center; color: var(--muted); border-top: 1px solid var(--border); }
.qr-row small, .qr-old small { display: block; color: var(--muted); font-size: 12.5px; }
.qr-soft { color: var(--muted); }
/* QR codes stay black on white in every theme, so a camera can read them */
.qr-thumb, .qr-mini, .qr-big svg { background: #fff; fill: #000; border-radius: 6px; }
.qr-thumb { display: block; width: 96px; height: 96px; }
.qr-open { justify-self: start; padding: 0; border: 2px solid transparent; border-radius: 8px; background: none; cursor: pointer; transition: border-color var(--fast); }
.qr-open:hover, .qr-open:focus-visible { border-color: var(--accent); }
.qr-none { width: 96px; height: 96px; border: 1.5px dashed var(--border); border-radius: 8px; }
.qr-acts { display: flex; gap: 8px; justify-content: flex-end; }
.qr-pop { max-width: 480px; }
.qr-ph { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; }
.qr-ph h2 { margin: 0; }
.qr-big { display: flex; justify-content: center; padding: 14px; margin: 14px 0; border: 1px solid var(--border); border-radius: 12px; background: #fff; }
.qr-big svg { width: 220px; height: 220px; }
.qr-btns { display: flex; gap: 8px; justify-content: center; flex-wrap: wrap; margin-bottom: 8px; }
.qr-pop h3 { font-size: 14px; margin: 14px 0 6px; }
.qr-old { display: flex; align-items: center; gap: 12px; padding: 10px 0; border-top: 1px solid var(--border); }
.qr-mini { width: 40px; height: 40px; }
.qr-mini.off { opacity: .25; }
.qr-ot { flex: 1; min-width: 0; }
@media (max-width: 700px) {
  .qr-th { display: none; }
  .qr-row { grid-template-columns: 96px minmax(0, 1fr) auto; row-gap: 8px; }
  .qr-made { grid-column: 2; grid-row: 2; font-size: 13px; }
  .qr-n { grid-column: 3; grid-row: 1; }
  .qr-acts { grid-column: 1 / -1; justify-content: flex-start; }
  .qr-search { max-width: none; }
}
</style>
