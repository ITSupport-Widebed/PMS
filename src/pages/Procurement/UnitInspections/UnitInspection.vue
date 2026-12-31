<template>
  <main class="content ux">
    <!-- Stays in view: which unit, and which of the 3 steps -->
    <header class="ux-head">
      <div class="ux-top">
        <router-link class="ux-back" :to="listPath" aria-label="Back to units"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg></router-link>
        <div class="ux-name"><h1>{{ unit?.unitCode || insp?.unitCode || 'Unit' }}</h1><div>{{ subtitle }}</div></div>
      </div>
      <nav class="ux-steps" aria-label="Steps" v-if="ready">
        <button type="button" v-for="s in steps" :key="s.id" :disabled="s.locked" :class="{ on: s.id === tab, done: s.done }" :aria-current="s.id === tab ? 'step' : null" @click="go(s.id)">
          <svg v-if="s.done" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>{{ s.label }}
        </button>
      </nav>
    </header>

    <div class="loading-bar" v-if="!ready && !error" role="status" aria-label="Loading"></div>
    <div class="notice error" v-if="error">{{ error }}</div>

    <div class="ux-cols" v-if="ready && !error">
      <div class="ux-work">
        <div class="notice warn" v-if="insp?.status === 'cancelled'">Cancelled: {{ insp.cancelReason }}</div>
        <div class="notice warn" v-if="old">You are looking at an earlier inspection. <router-link :to="unitPath()">Open the latest</router-link></div>
        <div class="notice warn" v-if="twin">Another inspection of this unit is not finished yet. <router-link :to="unitPath(twin.id)">Open it</router-link></div>
        <div class="notice" v-if="!canEdit && !insp">Not inspected yet.</div>

        <!-- ========== 1 Inspect ========== -->
        <template v-if="tab === 'inspect'">
          <section class="card ux-form" aria-label="New defect" v-if="canEdit && step === 'inspect'">
            <DefectForm v-model="draft" bare />
          </section>

          <section class="card ux-over" v-if="step !== 'inspect' && insp">
            <h2>{{ st.total ? 'Inspection finished' : `No defects in ${insp.unitCode}` }}</h2>
            <p v-if="st.total">{{ `Fix all defects by ${sayDate(insp.fixDue) || 'no date'}. When a fix is ready, open this unit and take an after photo.` }}</p>
            <p v-else>{{ `Inspected by ${insp.inspectedByName} on ${sayDate(insp.inspectedOn)}. Renovation can start.` }}</p>
            <template v-if="st.total">
              <button type="button" class="btn" v-if="canEdit && !insp.sentOn && step === 'fix'" @click="sent">Mark as sent to developer</button>
              <p class="ux-ok" v-else-if="insp.sentOn">Sent to developer on {{ sayDate(insp.sentOn) }}</p>
            </template>
          </section>

          <template v-if="defects.length">
            <div class="ux-line"><h2>{{ plural(defects.length, 'defect') }}</h2><span role="status">{{ uploadText }}</span></div>
            <ul class="ux-defects">
              <li class="card" v-for="d in defects" :key="d.id">
                <div class="ux-defect">
                  <PhotoStrip :photos="photosOf(d.id, 'before')" :src="srcOf" @open="look" />
                  <div class="ux-text"><b>{{ d.remark }}</b><span>{{ d.room }}</span></div>
                  <button type="button" class="btn ux-small" v-if="canEdit && step === 'inspect' && editing?.id !== d.id" @click="editing = { id: d.id, room: d.room, remark: d.remark, hint: '' }">Edit</button>
                </div>
                <div class="ux-edit" v-if="editing?.id === d.id">
                  <OptionPicker v-model="editing.room" :options="rooms" label="Room" />
                  <textarea class="input" v-model="editing.remark" maxlength="500" aria-label="Remark"></textarea>
                  <div class="ux-hint" role="status" v-if="editing.hint">{{ editing.hint }}</div>
                  <div class="ux-two"><button type="button" class="btn" @click="editing = null">Cancel</button><button type="button" class="btn btn-primary" @click="saveEdit(d)">Save</button></div>
                </div>
              </li>
            </ul>
          </template>
          <p class="ux-tip" v-else-if="canEdit && step === 'inspect'">Save each problem you find. If the unit is fine, press No defects found.</p>
        </template>

        <!-- ========== 2 Fixes ========== -->
        <template v-if="tab === 'fix' && insp">
          <section class="card ux-facts">
            <div><span>Fix by</span><b>{{ sayDate(insp.fixDue) || 'Not set' }} <small v-if="!st.cleared && insp.fixDue" :class="{ late: fixLeft < 0, soon: fixLeft <= 7 }">({{ sayDays(fixLeft) }})</small></b></div>
            <div><span>Sent to developer</span><b v-if="insp.sentOn">{{ sayDate(insp.sentOn) }}</b><button type="button" class="btn ux-small" v-else-if="canEdit && step === 'fix'" @click="sent">Mark as sent</button><b v-else>Not yet</b></div>
          </section>
          <article class="card ux-fix" v-for="d in fixOrder" :key="d.id">
            <div class="ux-line"><div class="ux-text"><b>{{ d.remark }}</b><span>{{ d.room }}</span></div><span class="pill" :class="DEFECT[d.status][1]">{{ DEFECT[d.status][0] }}</span></div>
            <div class="ux-pair">
              <PhotoStrip label="Before" :photos="photosOf(d.id, 'before')" :src="srcOf" @open="look" />
              <PhotoStrip label="After" :photos="photosOf(d.id, 'after')" :src="srcOf" @open="look" />
              <label class="ux-shoot" :class="{ off: shooting }" v-if="canEdit && step === 'fix' && d.status !== 'accepted' && photosOf(d.id, 'after').length < 8">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3z"/><circle cx="12" cy="13" r="3"/></svg>
                <span>{{ shooting === d.id ? 'Preparing…' : 'After photo' }}</span>
                <input type="file" accept="image/*" capture="environment" :disabled="!!shooting" :aria-label="`After photo: ${d.remark}`" @change="afterPhoto(d, $event)">
              </label>
              <label class="ux-shoot" :class="{ off: shooting }" v-if="canEdit && step === 'fix' && d.status !== 'accepted' && photosOf(d.id, 'after').length < 8">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12"/></svg>
                <span>Upload photo</span>
                <input type="file" accept="image/*" :disabled="!!shooting" :aria-label="`Upload after photo: ${d.remark}`" @change="afterPhoto(d, $event, true)">
              </label>
            </div>
            <div class="ux-backnote" v-if="d.recheckRemark && d.status !== 'accepted'">Sent back: {{ d.recheckRemark }}</div>
            <template v-if="canEdit && step === 'fix' && d.status === 'recheck'">
              <template v-if="back?.id === d.id">
                <textarea class="input" v-model="back.why" maxlength="150" aria-label="What is still wrong?" placeholder="What is still wrong?"></textarea>
                <div class="ux-hint" role="status" v-if="back.hint">{{ back.hint }}</div>
                <div class="ux-two"><button type="button" class="btn" @click="back = null">Cancel</button><button type="button" class="btn btn-primary" @click="sendBack(d)">Send back</button></div>
              </template>
              <div class="ux-two" v-else><button type="button" class="btn" @click="back = { id: d.id, why: '', hint: '' }">Send back</button><button type="button" class="btn btn-primary" @click="accept(d)">Accept fix</button></div>
            </template>
          </article>
          <template v-if="canEdit && !insp.renoStart && !adding"><button type="button" class="btn ux-add" @click="adding = true">Add another defect</button></template>
          <section class="card ux-form" aria-label="New defect" v-if="adding"><DefectForm v-model="draft" :hint="hint" cancel @save="saveDefect" @cancel="adding = false; draft = blank()" /></section>
        </template>

        <!-- ========== 3 Renovation ========== -->
        <template v-if="tab === 'reno' && insp">
          <section class="card ux-dates" aria-label="Renovation dates">
            <div class="field"><label for="uxStart">Started</label><DateInput id="uxStart" v-model="reno.renoStart" :disabled="!canEdit || step === 'done'" @change="saveReno" /></div>
            <div class="field"><label for="uxDue">Expected completion <small v-if="insp.renoDue && !insp.renoDone" :class="{ late: renoLeft < 0, soon: renoLeft <= 7 }">{{ sayDays(renoLeft) }}</small></label><DateInput id="uxDue" v-model="reno.renoDue" :min="reno.renoStart" :disabled="!canEdit || step === 'done'" @change="saveReno" /></div>
            <div class="field" v-if="insp.renoDone"><label for="uxDone">Completed</label><DateInput id="uxDone" v-model="reno.renoDone" :min="reno.renoStart" :disabled="!canEdit || step === 'done'" @change="saveReno" /></div>
          </section>
          <div class="ux-hint" role="status" v-if="hint && !(insp.renoDone && step === 'reno')">{{ hint }}</div>
          <p class="ux-tip" v-if="!insp.renoStart">{{ st.total ? `All ${plural(st.total, 'defect')} accepted. Renovation can start.` : 'No defects. Renovation can start.' }}</p>
          <p class="ux-tip" v-else-if="!insp.renoDone">Press Completed today once the contractor has finished.</p>
          <section class="card ux-form" v-if="canEdit && insp.renoDone && step === 'reno'" aria-label="Check the work">
            <h2>Check the work</h2>
            <CameraPhotos v-model="check.photos" :max="4" required upload />
            <textarea class="input" v-model="check.comment" maxlength="1000" aria-label="Comment" placeholder="Comment"></textarea>
            <div class="ux-hint" role="status" v-if="hint">{{ hint }}</div>
          </section>
          <section class="card ux-over" v-if="step === 'done'">
            <h2>{{ insp.unitCode }} is done</h2>
            <p>Checked by {{ insp.renoCheckedByName }} on {{ sayDate(insp.renoChecked) }}.</p>
            <p v-if="insp.renoComment">{{ insp.renoComment }}</p>
          </section>
          <PhotoStrip v-if="photosOf(null, 'renovation').length" :photos="photosOf(null, 'renovation')" :src="srcOf" all @open="look" />
        </template>
      </div>

      <!-- Dates and history: beside the work on a computer, folded under it on a phone -->
      <aside class="ux-side" v-if="insp || earlier.length">
        <details class="card" :open="wide" v-if="insp"><summary>Dates</summary>
          <dl><div v-for="f in facts" :key="f[0]"><dt>{{ f[0] }}</dt><dd>{{ f[1] || 'Not yet' }}</dd></div></dl>
          <div class="field ux-fixdue" v-if="canEdit && step === 'fix'"><label for="uxFix">Change the fix date</label><DateInput id="uxFix" :model-value="insp.fixDue || ''" :min="insp.inspectedOn" @update:model-value="setFixDue" /></div>
        </details>
        <details class="card" :open="wide" v-if="insp"><summary>History</summary>
          <ol><li v-for="l in history" :key="l.id"><b>{{ l.text }}</b><span>{{ stampText(l.at) }}, {{ l.byName }}</span></li></ol>
        </details>
        <details class="card" v-if="earlier.length"><summary>{{ plural(earlier.length, 'other inspection') }}</summary>
          <ol><li v-for="e in earlier" :key="e.id"><router-link :to="unitPath(e.id)">{{ sayDate(e.inspectedOn) }}, {{ e.inspectedByName }}</router-link><span v-if="e.status === 'cancelled'">Cancelled</span></li></ol>
        </details>
        <button type="button" class="btn" v-if="canEdit && step === 'done' && !old" @click="fresh">Inspect this unit again</button>
        <ConfirmReason ref="why" v-if="mayCancel && cancelling" title="Cancel this inspection?" text="It stays on record, and the unit can be inspected again." confirm-text="Cancel inspection" label="Reason" danger v-model="cancelWhy" @confirm="cancel" @cancel="cancelling = false" />
        <button type="button" class="btn ux-cancel" v-else-if="mayCancel" @click="askCancel">Cancel this inspection</button>
      </aside>
    </div>

    <!-- The next thing to do, always under the thumb -->
    <footer class="ux-foot" v-if="ready && !error && canEdit && footer">
      <template v-if="footer === 'inspect'">
        <!-- A defect being written: Save takes the place of Finish, so it is always in reach and never covered -->
        <div class="ux-hint" role="status" v-if="hint">{{ hint }}</div>
        <button type="button" class="btn btn-primary" v-if="drafting" @click="saveDefect">Save defect</button>
        <button type="button" class="btn btn-primary" v-else-if="!defects.length" @click="noDefects">No defects found</button>
        <button type="button" class="btn btn-primary" v-else @click="askFinish">Finish inspection</button>
      </template>
      <template v-else-if="footer === 'finish'">
        <div class="field"><label for="uxFixBy">Fix all defects by</label><DateInput id="uxFixBy" v-model="fixDue" :min="today()" /></div>
        <div class="ux-hint" role="status" v-if="hint">{{ hint }}</div>
        <div class="ux-two"><button type="button" class="btn" @click="asking = false">Keep inspecting</button><button type="button" class="btn btn-primary" @click="finishNow">Finish with {{ plural(defects.length, 'defect') }}</button></div>
      </template>
      <template v-else-if="footer === 'over'">
        <div class="ux-two"><button type="button" class="btn" v-if="canReopen" @click="reopen">Undo</button><router-link class="btn btn-primary" :to="listPath">Next unit</router-link></div>
      </template>
      <div class="ux-wait" v-else-if="footer === 'wait'">{{ `${plural(st.left, 'fix', 'fixes')} to accept before renovation can start` }}</div>
      <button type="button" class="btn btn-primary" v-else-if="footer === 'toReno'" @click="go('reno')">Go to renovation</button>
      <button type="button" class="btn btn-primary" v-else-if="footer === 'start'" @click="startReno">Start renovation</button>
      <button type="button" class="btn btn-primary" v-else-if="footer === 'complete'" @click="completeReno">Completed today</button>
      <div class="ux-two" v-else-if="footer === 'check'"><button type="button" class="btn" @click="notCompleted">Not completed yet</button><button type="button" class="btn btn-primary" @click="markChecked">Mark as checked</button></div>
      <div class="ux-two" v-else-if="footer === 'done'"><button type="button" class="btn" @click="undoCheck">Undo</button><router-link class="btn btn-primary" :to="listPath">Next unit</router-link></div>
    </footer>

    <PhotoViewer :images="viewer" v-model="viewAt" />
  </main>
</template>

<script>
// One unit's inspection (31 Dec 2026): Inspect, Fixes, Renovation. Made for a phone on site with a weak or no connection:
// nothing here waits for the server. Every save shows at once and uploads by itself (lib/unit-inspections.js).
// The address holds the unit id; ?p= its property, ?i= an earlier inspection.
import { doc, getDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase.js';
import { useSession } from '@/stores/session.js';
import { loadUnits, loadProperties, friendlyError } from '@/lib/finance-data.js';
import { liveMixin } from '@/lib/use-live.js';
import { askConfirm } from '@/lib/confirm.js';
import { watchDraft } from '@/lib/pending-writes.js';
import { toast } from '@/lib/toast.js';
import { pwa } from '@/lib/pwa.js';
import { shrinkImage } from '@/lib/image-shrink.js';
import { fileBlob } from '@/lib/drive.js';
import * as ui from '@/lib/unit-inspections.js';
import CameraPhotos from '@/components/CameraPhotos.vue';
import PhotoViewer from '@/components/PhotoViewer.vue';
import ConfirmReason from '@/components/ConfirmReason.vue';
import OptionPicker from '@/components/OptionPicker.vue';
import DateInput from '@/components/DateInput.vue';
import DefectForm from './DefectForm.vue';
import PhotoStrip from './PhotoStrip.vue';

const me = useSession();
const ROOM = 'wb-ui-room';
const lastRoom = () => { try { return sessionStorage.getItem(ROOM) || ''; } catch (_) { return ''; } };
const blank = () => ({ photos: [], room: lastRoom(), remark: '' });
const ms = t => (t?.toMillis ? t.toMillis() : 0);
const clock = () => new Date().toLocaleTimeString('en-MY', { hour: '2-digit', minute: '2-digit', hour12: false });

export default {
  mixins: [liveMixin],
  components: { CameraPhotos, PhotoViewer, ConfirmReason, OptionPicker, DateInput, DefectForm, PhotoStrip },
  data() {
    return { DEFECT: ui.DEFECT, unit: null, property: null, all: null, allMeta: {}, defects: [], photos: [], log: [], waiting: {}, loadedFor: '', error: '',
      startNew: false, tab: 'inspect', picked: false, draft: blank(), hint: '', editing: null, asking: false, fixDue: '', back: null, adding: false, shooting: '', leaving: false,
      reno: { renoStart: '', renoDue: '', renoDone: '' }, check: { photos: [], comment: '' }, viewer: [], viewAt: null, drive: {}, cancelling: false, cancelWhy: '', slow: false,
      wide: typeof matchMedia !== 'undefined' && matchMedia('(min-width: 1025px)').matches };
  },
  computed: {
    propertyId() { return this.unit?.propertyId || ''; },
    canEdit() { return !!this.propertyId && ui.canInspect(me, this.propertyId) && !this.old && this.insp?.status !== 'cancelled'; },
    latest() { return this.startNew ? null : ui.currentOf(this.all || []); },
    insp() { const id = this.$route.query.i; return (id && (this.all || []).find(x => x.id === id)) || this.latest; },
    old() { return !!this.$route.query.i && !!this.insp && this.insp.id !== this.latest?.id && this.insp.status === 'finished'; },
    twin() { return ui.liveInspections(this.all || []).find(x => x.id !== this.insp?.id && x.status === 'inspecting' && this.insp?.status === 'inspecting') || null; },
    earlier() { return (this.all || []).filter(x => x.id !== this.insp?.id).sort((a, b) => ms(b.createdAt) - ms(a.createdAt)); },
    // With internet, wait for the server's answer (4 s at most), so nobody starts a second inspection on an empty saved copy
    ready() { return !!this.unit && !!this.all && (this.all.length > 0 || !this.allMeta.fromCache || pwa.offline || this.slow) && (!this.insp || this.loadedFor === this.insp.id); },
    st() { return ui.stateOf(this.insp, this.defects); },
    step() { return this.st.step; },
    steps() {
      const at = { inspect: 0, fix: 1, reno: 2, done: 3 }[this.step];
      return [['inspect', 'Inspect'], ['fix', 'Fixes'], ['reno', 'Renovation']].map(([id, label], i) => ({ id, label, done: at > i, locked: i > at || (id === 'fix' && at > 1 && !this.st.total) }));
    },
    rooms() { return ui.ROOMS.map(r => ({ value: r, label: r })); },
    subtitle() {
      const type = this.unit?.info?.type || this.insp?.unitType || '';
      const by = this.insp ? `inspected by ${this.insp.inspectedByName} on ${ui.sayDate(this.insp.inspectedOn)}` : 'not inspected yet';
      return [this.property?.name, type, by].filter(Boolean).join(', ');
    },
    // Recheck first, then still open, then accepted
    fixOrder() { const o = { recheck: 0, open: 1, accepted: 2 }; return [...this.defects].sort((a, b) => o[a.status] - o[b.status] || ms(a.createdAt) - ms(b.createdAt)); },
    fixLeft() { return ui.daysLeft(this.insp?.fixDue); },
    renoLeft() { return ui.daysLeft(this.insp?.renoDue); },
    uploadText() {
      const n = this.photos.filter(p => ui.uploads.photos[p.id]).length;
      return n ? `${ui.plural(n, 'photo')} to upload` : Object.values(this.waiting).some(Boolean) ? 'Waiting to upload' : 'All uploaded';
    },
    footer() {
      if (this.insp?.status === 'cancelled') return '';
      if (this.tab === 'inspect') return this.step === 'inspect' ? (this.asking ? 'finish' : 'inspect') : this.step === 'done' ? '' : 'over';
      if (this.tab === 'fix') return this.step === 'fix' ? 'wait' : this.step === 'reno' ? 'toReno' : '';
      return this.step === 'done' ? 'done' : this.step !== 'reno' ? '' : !this.insp.renoStart ? 'start' : !this.insp.renoDone ? 'complete' : 'check';
    },
    canReopen() { return !this.insp?.renoStart && !this.insp?.sentOn && this.defects.every(d => d.status === 'open' && !d.sentBack); },
    mayCancel() { return !!this.insp && this.canEdit && ui.canCancel(me); },
    drafting() { return this.draft.photos.length > 0 || !!this.draft.remark.trim(); },
    dirty() { return this.drafting || this.check.photos.length > 0 || !!this.check.comment.trim(); },
    history() { return [...this.log].sort((a, b) => ms(b.at) - ms(a.at)); },
    facts() {
      const i = this.insp, d = ui.sayDate;
      return [['Inspected date', d(i.inspectedOn)], ['Inspected by', i.inspectedByName], ...(this.st.total ? [['Fix by', d(i.fixDue)], ['Sent to developer', d(i.sentOn)], ['Defects fixed', d(this.st.clearedOn)]] : []),
        ['Renovation started', d(i.renoStart)], ['Expected completion', d(i.renoDue)], ['Completed', d(i.renoDone)], ['Checked', i.renoChecked ? `${d(i.renoChecked)}, ${i.renoCheckedByName}` : '']];
    },
    listPath() { return ui.UI_PATH; }
  },
  watch: {
    'insp.id'(id) { this.follow(id); },
    // The page follows the work until the person picks a step themselves
    step(s) { if (!this.picked) this.tab = s === 'done' ? 'reno' : s; },
    insp(i) { if (i) for (const k of ['renoStart', 'renoDue', 'renoDone']) if ((this.before?.[k] || '') !== (i[k] || '') || !this.before) this.reno[k] = i[k] || ''; this.before = i; },
    draft: { deep: true, handler() { this.hint = ''; } },
    photos(list) { for (const p of list) if (p.driveId && !p.data && !(p.id in this.drive)) this.fromDrive(p); }
  },
  async created() {
    window.addEventListener('beforeunload', this.warnUnload);
    watchDraft({ dirty: () => this.dirty, discard: () => { this.draft = blank(); this.check = { photos: [], comment: '' }; } });
    this.slowTimer = setTimeout(() => { this.slow = true; }, 4000);
    try {
      const id = this.$route.params.id, p = this.$route.query.p;
      this.unit = (p && (await loadUnits(p)).find(u => u.id === id)) || await getDoc(doc(db, 'units', id)).then(s => (s.exists() ? { id, ...s.data() } : null));
      if (!this.unit) { this.error = 'This unit was not found.'; return; }
      this.property = (await loadProperties()).find(x => x.id === this.unit.propertyId) || { id: this.unit.propertyId, name: '' };
      this.live('all', ui.unitInspectionsQuery(this.unit.propertyId, id), (rows, meta) => { this.all = rows; this.allMeta = meta; this.waiting.all = meta.hasPendingWrites; }, { includeMeta: true, onError: this.fail });
    } catch (e) { this.error = e.code === 'unavailable' ? 'This unit is not saved on this device. Open its property once with internet first.' : friendlyError(e, 'open this unit'); }
  },
  beforeUnmount() { watchDraft(null); clearTimeout(this.slowTimer); window.removeEventListener('beforeunload', this.warnUnload); },
  async beforeRouteLeave() { return !this.dirty || await askConfirm({ title: 'Leave without saving?', message: 'The photos and text you have not saved will be lost.', confirmText: 'Leave', danger: true }); },
  methods: {
    blank, plural: ui.plural, sayDate: ui.sayDate, sayDays: ui.sayDays, today: () => ui.today(),
    warnUnload(e) { if (this.dirty) e.preventDefault(); },
    fail(e) { this.error = e.friendly || friendlyError(e, 'load this inspection'); },
    unitPath(i) { return { path: `${ui.UI_PATH}/${this.unit.id}`, query: { p: this.propertyId, ...(i ? { i } : {}) } }; },
    go(id) { this.tab = id; this.picked = true; this.hint = ''; this.asking = false; },
    // The work moved on by our own hand: show the step it is on now, or stay to show the result
    stay(tab) { this.tab = tab; this.picked = true; this.hint = ''; },
    // Defects, photos and history of the inspection on screen
    follow(id) {
      for (const k of ['defects', 'photos', 'log']) this.stopLive(k);
      Object.assign(this, { defects: [], photos: [], log: [] });
      if (!id) return;
      const pid = this.insp.propertyId, opts = key => ({ includeMeta: true, onError: this.fail, key });
      this.live('defects', ui.inspectionDefectsQuery(pid, id), (rows, m) => {
        this.defects = rows.sort((a, b) => ms(a.createdAt) - ms(b.createdAt)); this.waiting.defects = m.hasPendingWrites;
        const first = this.loadedFor !== id; this.loadedFor = id;
        if (first && !this.picked) this.tab = this.step === 'done' ? 'reno' : this.step;
      }, opts('defects'));
      this.live('photos', ui.photosQuery(pid, id), (rows, m) => {
        this.photos = rows.sort((a, b) => ms(a.at) - ms(b.at)); this.waiting.photos = m.hasPendingWrites;
        if (!m.fromCache && !m.hasPendingWrites && this.step === 'done' && this.canEdit) ui.movePhotosToDrive(this.insp, rows);
      }, opts('photos'));
      this.live('log', ui.logQuery(pid, id), rows => { this.log = rows; }, { onError: this.fail });
    },

    // ---------- photos ----------
    photosOf(defectId, kind) { return this.photos.filter(p => p.defectId === defectId && p.kind === kind); },
    srcOf(p) { return p.data || this.drive[p.id] || ''; },
    async fromDrive(p) {
      this.drive[p.id] = '';
      try {
        const url = await fileBlob(ui.DRIVE_KIND, p.driveId, p.inspectionId, 1600), blob = await (await fetch(url)).blob();
        URL.revokeObjectURL(url);
        this.drive[p.id] = await new Promise(done => { const r = new FileReader(); r.onload = () => done(r.result); r.readAsDataURL(blob); });
      } catch (e) { console.warn('Photo not loaded from Drive:', e.message); }
    },
    look(list, i) { const shown = list.filter(p => this.srcOf(p)); this.viewer = shown.map(p => ({ data: this.srcOf(p) })); this.viewAt = Math.max(0, shown.indexOf(list[i])); },
    stampText(t) { const d = t?.toDate?.(); return d ? `${ui.sayDate(ui.today(d))}, ${new Date(d.getTime() + 8 * 3600e3).toISOString().slice(11, 16)}` : ''; },

    // ---------- 1 Inspect ----------
    saveDefect() {
      this.hint = ui.defectProblem(this.draft);
      if (this.hint) return;
      const { room, remark, photos } = this.draft;
      ui.saveDefect(me, { insp: this.insp, unit: this.unit, property: this.property, room, remark, photos });
      this.startNew = false;
      try { sessionStorage.setItem(ROOM, room); } catch (_) { /* no browser storage */ }
      this.draft = blank();
      toast.ok(pwa.offline ? 'Defect saved on this device' : 'Defect saved');
      if (this.adding) { this.adding = false; this.stay('fix'); }
    },
    saveEdit(d) {
      const e = this.editing;
      if (!e.remark.trim()) { e.hint = 'Write what is wrong.'; return; }
      if (e.room !== d.room || e.remark.trim() !== d.remark) ui.editDefect(me, this.insp, d, e);
      this.editing = null;
    },
    unsaved() { this.hint = this.drafting ? 'You have an unsaved defect. Save it first.' : ''; return !!this.hint; },
    async noDefects() {
      if (this.unsaved()) return;
      ui.noDefects(me, { insp: this.insp, unit: this.unit, property: this.property });
      this.startNew = false; this.stay('inspect');
    },
    askFinish() { if (this.unsaved()) return; this.fixDue = ui.addDays(ui.today(), ui.FIX_DAYS); this.asking = true; },
    finishNow() {
      this.hint = !this.fixDue ? 'Choose the date.' : ui.dateProblem(this.insp, { fixDue: this.fixDue });
      if (this.hint) return;
      ui.finishInspection(me, this.insp, this.defects.length, this.fixDue);
      this.asking = false; this.stay('inspect');
    },
    reopen() { ui.reopenInspection(me, this.insp); this.stay('inspect'); },
    sent() { ui.markSent(me, this.insp); },
    fresh() { this.startNew = true; this.stay('inspect'); },

    // ---------- 2 Fixes ----------
    async afterPhoto(d, e, uploaded = false) {
      const f = e.target.files?.[0]; e.target.value = '';
      if (!f || this.shooting) return;
      this.shooting = d.id;
      try { const p = await shrinkImage(f); p.takenAt = clock() + (uploaded ? ' uploaded' : ''); ui.addAfterPhoto(me, this.insp, this.defects.find(x => x.id === d.id) || d, p); }
      catch (err) { toast.error(err.message); }
      this.shooting = '';
    },
    accept(d) { ui.acceptFix(me, this.insp, d, this.st.left); this.picked = true; },
    sendBack(d) {
      if (!this.back.why.trim()) { this.back.hint = 'Write what is still wrong first.'; return; }
      ui.sendBack(me, this.insp, d, this.back.why); this.back = null;
    },
    setFixDue(v) { if (v) { const bad = ui.dateProblem(this.insp, { fixDue: v }); if (bad) toast.warn(bad); else ui.setDates(me, this.insp, this.st, { fixDue: v }); } },

    // ---------- 3 Renovation ----------
    startReno() { this.reno.renoStart ||= ui.today(); this.putReno({ renoStart: this.reno.renoStart, renoDue: this.reno.renoDue }); },
    // Dates picked before Start is pressed wait for it; after that each change saves by itself
    saveReno() { this.hint = ui.dateProblem(this.insp, this.reno); if (!this.hint && this.insp.renoStart && this.reno.renoStart) this.putReno({ ...this.reno }); },
    putReno(fields) {
      this.hint = ui.dateProblem(this.insp, fields);
      if (!this.hint) ui.setDates(me, this.insp, this.st, fields);
    },
    completeReno() { this.putReno({ renoDone: ui.today() }); },
    notCompleted() { if (this.check.photos.length) { this.hint = 'Remove the photos first.'; return; } this.putReno({ renoDone: null }); },
    markChecked() {
      if (!this.check.photos.length) { this.hint = 'Add a photo first.'; return; }
      ui.checkRenovation(me, this.insp, this.check.photos, this.check.comment);
      this.check = { photos: [], comment: '' }; this.stay('reno');
    },
    undoCheck() { ui.uncheckRenovation(me, this.insp); },
    async askCancel() { this.cancelling = true; await this.$nextTick(); this.$refs.why?.$el.scrollIntoView({ block: 'center' }); },
    cancel() { ui.cancelInspection(me, this.insp, this.cancelWhy); this.cancelling = false; this.cancelWhy = ''; this.picked = false; this.tab = 'inspect'; toast('Inspection cancelled'); }
  }
};
</script>

<style scoped>
.ux { padding-bottom: 0; display: flex; flex-direction: column; }
.ux-head { position: sticky; top: var(--topbar-h, 60px); z-index: 4; background: var(--bg); margin: -20px -16px 14px; padding: 10px 16px; border-bottom: 1px solid var(--border); display: grid; gap: 8px; }
.ux-top { display: flex; align-items: center; gap: 6px; min-width: 0; }
.ux-back { flex: none; width: 44px; height: 44px; margin-left: -10px; display: grid; place-items: center; color: var(--accent); }
.ux-name { min-width: 0; } .ux-name h1 { margin: 0; font-size: 1.25rem; line-height: 1.25; }
.ux-name div { color: var(--muted); font-size: .8125rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ux-steps { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; max-width: 520px; }
.ux-steps button { height: 40px; display: flex; align-items: center; justify-content: center; gap: 5px; border: 0; border-bottom: 3px solid var(--border); background: none; color: var(--muted); font-weight: 600; font-size: .8125rem; padding: 0; }
.ux-steps button.done { color: var(--green); border-color: var(--green); }
.ux-steps button.on { color: var(--accent); border-color: var(--accent); }
.ux-steps button:disabled { cursor: default; }
.ux-cols { flex: 1; display: grid; gap: 16px; align-content: start; padding-bottom: 20px; }
.ux-work, .ux-side { display: grid; gap: 12px; align-content: start; min-width: 0; }
.ux .card { margin: 0; padding: 14px; }
.ux h2 { margin: 0; font-size: 1rem; }
.ux textarea.input { width: 100%; height: auto; min-height: 76px; padding: 10px 12px; font-size: 16px; resize: vertical; }
.ux-form, .ux-over, .ux-edit, .ux-fix { display: grid; gap: 12px; }
.ux-over p { margin: 0; color: var(--text-2); } .ux-ok { color: var(--green) !important; font-weight: 600; }
.ux-line { display: flex; align-items: center; justify-content: space-between; gap: 12px; } .ux-line > span:not(.pill) { color: var(--muted); font-size: .8125rem; }
.ux-defects { list-style: none; margin: 0; padding: 0; display: grid; gap: 10px; }
.ux-defect { display: flex; align-items: center; gap: 12px; } .ux-edit { margin-top: 12px; }
.ux-text { flex: 1; min-width: 0; overflow-wrap: anywhere; } .ux-text b { display: block; font-size: .9375rem; } .ux-text span { color: var(--muted); font-size: .8125rem; }
.ux-tip { margin: 0; color: var(--muted); text-align: center; padding: 8px 12px; }
.ux-hint { color: var(--red); font-weight: 600; font-size: .875rem; }
.ux-facts { display: grid; gap: 10px; } .ux-facts > div { display: flex; justify-content: space-between; align-items: center; gap: 12px; } .ux-facts span { color: var(--muted); }
small { font-weight: 500; color: var(--muted); } .soon { color: var(--amber); } .late { color: var(--red); }
.ux-pair { display: flex; flex-wrap: wrap; gap: 10px; align-items: flex-end; }
.ux-shoot { position: relative; width: 96px; height: 96px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; border: 1.5px dashed var(--accent); border-radius: 10px; background: var(--accent-soft); color: var(--accent); font-weight: 600; font-size: .75rem; cursor: pointer; }
.ux-shoot input { position: absolute; inset: 0; opacity: 0; width: 100%; height: 100%; cursor: pointer; } .ux-shoot.off { opacity: .55; } .ux-shoot:focus-within { outline: 2px solid var(--accent); outline-offset: 2px; }
.ux-backnote { background: var(--red-soft); color: var(--red); border-radius: 8px; padding: 8px 10px; font-size: .8125rem; overflow-wrap: anywhere; }
.ux-two { display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; gap: 10px; }
.ux .btn { min-height: 44px; } .ux .ux-small { min-height: 40px; padding: 0 12px; font-size: .8125rem; }
.ux-add { justify-self: start; }
.ux-dates { display: grid; gap: 12px; } .ux-dates .field { margin: 0; }
.ux-side summary { font-weight: 600; font-size: .9375rem; min-height: 28px; cursor: pointer; }
.ux-side dl, .ux-side ol { margin: 8px 0 0; padding: 0; list-style: none; display: grid; gap: 10px; }
.ux-side dl div { display: flex; justify-content: space-between; gap: 12px; } .ux-side dt { color: var(--muted); } .ux-side dd { margin: 0; font-weight: 600; text-align: right; }
.ux-side li b { display: block; font-weight: 600; overflow-wrap: anywhere; } .ux-side li span { color: var(--muted); font-size: .8125rem; }
.ux-fixdue { margin: 12px 0 0; } .ux-cancel { color: var(--danger); }
.ux-foot { position: sticky; bottom: 0; z-index: 4; margin: 0 -16px; padding: 10px 16px; background: var(--surface); border-top: 1px solid var(--border); display: grid; gap: 10px; }
.ux-foot .field { margin: 0; } .ux-foot .btn { width: 100%; min-height: 50px; font-size: .9375rem; }
.ux-wait { text-align: center; color: var(--text-2); font-weight: 600; padding: 8px 0; }
@media (min-width: 1025px) {
  .ux-cols { grid-template-columns: minmax(0, 1fr) 320px; }
  .ux-foot { justify-items: end; } .ux-foot > * { width: min(100%, 460px); }
}
@media (max-width: 600px) {
  .ux-head { margin-bottom: 10px; padding: 5px 16px 0; gap: 0; }
  .ux-foot { padding-bottom: calc(10px + env(safe-area-inset-bottom, 0px)); }
}
</style>

<style>
/* Phone: one unit is one job, so the tab bar steps aside. The top bar stays, like every page. The back arrow returns to the list. */
@media (max-width: 600px) {
  body:has(.content.ux) .app .tabbar { display: none; }
  body:has(.content.ux) .app .main { padding-bottom: 0; }
}
</style>
