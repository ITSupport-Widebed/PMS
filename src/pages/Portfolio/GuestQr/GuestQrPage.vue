<template>
  <main class="content gq">
    <div class="loading-bar" v-show="loading || busy"></div>
    <div class="page-head">
      <div><h1>Guest QR</h1><div class="sub">Choose a property and unit, make its QR code, and set what guests see after scanning.</div></div>
      <div class="head-tools">
        <span class="help" v-if="dirty">Not saved yet</span>
        <button type="button" class="btn btn-primary" :disabled="!dirty || !!busy" @click="save">{{ busy === 'save' ? 'Saving…' : 'Save' }}</button>
      </div>
    </div>
    <div class="notice error" v-if="error" role="alert">{{ error }}</div>
    <div class="notice warn" v-if="!guestUrl">Codes can't be shown or printed yet: the hostel app's address (VITE_GUEST_URL) is not set for this site.</div>

    <div class="gq-pick">
      <div class="field"><label>Property</label><PropertyPicker block :model-value="propertyId" :properties="properties" :disabled="!!busy" @update:model-value="pickProperty" /></div>
      <div class="field"><label>Unit</label><OptionPicker :model-value="unitId" :options="unitOptions" label="Unit" searchable :disabled="!units.length || !!busy" @update:model-value="unitId = $event" /></div>
    </div>
    <p class="help" v-if="!loading && !error && !properties.length">You have no properties yet. Ask a Director to add you to one.</p>
    <p class="help" v-else-if="page && !units.length">This property has no active units. Add them on Properties first.</p>

    <div class="gq-cols" v-if="page && unit">
      <div>
        <nav class="tabs" aria-label="Guest QR sections"><button v-for="t in tabs" :key="t.key" type="button" :class="{ on: tab === t.key }" :aria-current="tab === t.key || null" @click="tab = t.key">{{ t.label }}</button></nav>

        <div :key="tab" class="loaded-in">
        <template v-if="tab === 'qr'">
          <section class="card">
            <div class="gq-code">
              <figure v-if="code && guestUrl" :key="code" class="gq-pop" v-html="qr"></figure><figure v-else>{{ code ? 'Address not set yet' : 'No code for this unit yet' }}</figure>
              <div>
                <h2>{{ property.name }}, {{ unit.unitCode }} <span class="pill" :class="code ? 'green' : 'grey'">{{ code ? 'Active' : 'No code' }}</span></h2>
                <p class="gq-link" v-if="code && guestUrl">{{ link(code) }}</p>
                <div class="notice warn" v-if="testAddress">This is a test address. Make the codes you will print on the live PMS.</div>
                <div class="gq-row" v-if="code && guestUrl">
                  <button type="button" class="btn btn-primary" @click="print([unit])">Print card</button>
                  <button type="button" class="btn" @click="png">Download PNG</button>
                  <button type="button" class="btn" @click="copy">Copy link</button>
                  <button type="button" class="btn" :disabled="!!busy" @click="replace">Replace code</button>
                </div>
                <button v-else-if="!code" type="button" class="btn btn-primary" :disabled="!!busy" @click="makeCodes([unitId])">Generate QR code</button>
                <p class="help">You can change the information at any time. The printed code stays the same.</p>
              </div>
            </div>
          </section>
          <section class="card">
            <div class="card-head"><h2>Units in {{ property.name }}</h2>
              <div class="gq-row">
                <button type="button" class="btn" v-if="missing.length" :disabled="!!busy" @click="makeCodes(missing.map(u => u.id))">Generate {{ missing.length }} missing</button>
                <button type="button" class="btn" v-if="withCode.length && guestUrl" @click="print(withCode)">Print {{ withCode.length }} {{ withCode.length === 1 ? 'card' : 'cards' }}</button>
              </div></div>
            <ul class="gq-list"><li v-for="u in units" :key="u.id"><b>{{ u.unitCode }}</b><span class="pill" :class="page.codes[u.id] ? 'green' : 'grey'">{{ page.codes[u.id] ? 'Active' : 'No code' }}</span>
              <button type="button" class="btn btn-sm" :disabled="u.id === unitId" :aria-label="`Select unit ${u.unitCode}`" @click="unitId = u.id">{{ u.id === unitId ? 'Selected' : 'Select' }}</button></li></ul>
          </section>
        </template>

        <template v-else-if="tab === 'info'">
          <div class="gq-pick">
            <div class="field"><label for="gqFor">Applies to</label><select id="gqFor" class="input" v-model="scope"><option value="">Whole property</option><option value="unit">Only unit {{ unit.unitCode }}</option></select></div>
            <div class="field"><label for="gqLang">Language</label><select id="gqLang" class="input" v-model="lang"><option v-for="l in page.langs" :key="l" :value="l">{{ langs[l] }}</option></select></div>
          </div>
          <section class="card">
            <h2>Everyone who scans can read this</h2>
            <p class="help">{{ scope ? 'Leave a box empty to use the property text for this unit.' : 'Every unit shows this unless it has its own text.' }} A missing translation shows English.</p>
            <div class="field" v-for="f in infoFields" :key="f.key"><label :for="'gq-' + f.key">{{ f.label }}</label>
              <textarea class="input gq-area" :id="'gq-' + f.key" rows="3" :maxlength="max.info" :value="textOf(f.key)" :placeholder="hint(f.key)" @input="setText(f.key, $event.target.value)"></textarea></div>
          </section>
          <section class="card">
            <h2>Only after sign-in</h2>
            <p class="help">Shown under My stay when the tenant signs in with their tenant portal login, from check-in day to check-out day. Same text in every language.</p>
            <div class="field" v-for="f in privateFields" :key="f.key"><label :for="'gq-' + f.key">{{ f.label }}</label>
              <input class="input" :id="'gq-' + f.key" autocomplete="off" :maxlength="max.priv" :value="privOf(f.key)" :placeholder="scope ? page.priv[f.key] || '' : ''" @input="setPriv(f.key, $event.target.value)"></div>
          </section>
        </template>

        <section class="card" v-else-if="tab === 'langs'">
          <h2>Languages guests can choose</h2>
          <p class="help">English is always on, because it fills any missing translation.</p>
          <ul class="gq-list"><li v-for="(name, l) in langs" :key="l"><label class="gq-check"><input type="checkbox" :checked="page.langs.includes(l)" :disabled="l === 'en'" @change="setLang(l, $event.target.checked)"><b>{{ name }}</b></label>
            <span class="pill" :class="translated(l) === infoFields.length ? 'green' : 'amber'">{{ translated(l) }} of {{ infoFields.length }} written</span></li></ul>
        </section>

        <section class="card" v-else-if="tab === 'contacts'">
          <h2>Contact numbers for {{ property.name }}</h2>
          <p class="help">Shown in the Contact us popup. A contact without a number is left out.</p>
          <fieldset class="gq-contact" v-for="c in contacts" :key="c.key"><legend>{{ c.label }}</legend>
            <div class="field"><label :for="'gq-no-' + c.key">Phone number</label><input class="input" type="tel" :id="'gq-no-' + c.key" :maxlength="max.phone" v-model="page.contacts[c.key].no" placeholder="e.g. 012-345 6789">
              <span class="gq-bad" v-if="badPhone(c.key)">This does not look like a phone number.</span></div>
            <div class="field"><label :for="'gq-hrs-' + c.key">Hours</label><input class="input" :id="'gq-hrs-' + c.key" :maxlength="max.hours" v-model="page.contacts[c.key].hrs" placeholder="e.g. Daily, 9 am to 9 pm"></div>
            <label class="gq-check"><input type="checkbox" v-model="page.contacts[c.key].wa">Also on WhatsApp</label></fieldset>
        </section>

        <template v-else>
          <form class="card" novalidate @submit.prevent="addMedia">
            <h2>Add a YouTube link</h2><p class="help">Use official uploads only.</p>
            <div class="field"><label for="gqUrl">Link</label><input class="input" id="gqUrl" ref="url" v-model="add.url" placeholder="https://www.youtube.com/watch?v=…" :aria-invalid="!!addError || null"><span class="gq-bad" v-if="addError" role="alert">{{ addError }}</span></div>
            <div class="field"><label for="gqTitle">Title</label><input class="input" id="gqTitle" v-model="add.title" :maxlength="max.title" placeholder="Name guests will see"></div>
            <div class="gq-pick"><div class="field"><label for="gqType">List</label><select class="input" id="gqType" v-model="add.type" @change="add.cat = ''"><option v-for="t in mediaTypes" :key="t.key" :value="t.key">{{ t.label }}</option></select></div>
              <div class="field"><label for="gqCat">Category</label><select class="input" id="gqCat" ref="cat" v-model="add.cat" :aria-invalid="!!catError || null"><option value="" disabled>Choose a category</option><option v-for="c in cats[add.type]" :key="c.key" :value="c.key">{{ c.label }}</option></select><span class="gq-bad" v-if="catError" role="alert">{{ catError }}</span></div></div>
            <button class="btn">Add link</button>
          </form>
          <input v-if="page.media.length" class="input gq-find" type="search" v-model="find" aria-label="Search songs and movies" placeholder="Search by title or category">
          <section class="card" v-for="t in mediaTypes" :key="t.key"><h2>{{ t.label }}</h2>
            <p class="help" v-if="!mediaOf(t.key).length">No links yet. Guests don't see this button until you add one.</p>
            <p class="help" v-else-if="!rowsOf(t.key).length">Nothing matches your search.</p>
            <TransitionGroup tag="ul" name="gq-row" class="gq-list gq-rows"><li v-for="r in rowsOf(t.key)" :key="r.key" :class="{ 'gq-cat': r.head }">
              <h3 v-if="r.head">{{ r.head }}</h3>
              <template v-else><span class="gq-m"><b>{{ r.m.title }}</b><small>youtu.be/{{ r.m.id }}</small></span>
                <select class="input gq-catpick" :id="'gq-cat-' + r.key" :value="r.cat" :aria-label="`Category of ${r.m.title}`" @change="setCat(r, $event.target.value)"><option v-for="c in cats[t.key]" :key="c.key" :value="c.key">{{ c.label }}</option></select>
                <button type="button" class="btn btn-sm" v-if="!find.trim()" :disabled="!r.above" :aria-label="`Move ${r.m.title} up`" @click="moveUp(r)">Up</button>
                <button type="button" class="btn btn-sm" :aria-label="`Remove ${r.m.title}`" @click="page.media = page.media.filter(x => x !== r.m)">Remove</button></template></li></TransitionGroup></section>
        </template>
        </div>
      </div>

      <aside class="gq-see" aria-label="Guest phone preview">
        <div class="gq-phone"><iframe v-if="guestUrl" ref="phone" :src="guestUrl + '/preview'" title="What guests see"></iframe><p v-else>The hostel app's address is not set yet.</p></div>
        <p class="help" v-if="guestUrl && !previewReady">The preview opens when the hostel app at {{ guestUrl }} answers.</p>
        <p class="help" v-else-if="guestUrl">{{ dirty ? 'Preview with your unsaved changes.' : 'What guests see now.' }} In My stay here, Sign in works without a login.</p>
        <button type="button" class="btn btn-sm" v-if="previewReady" @click="again++">Scan again</button>
      </aside>
    </div>
  </main>
</template>

<script>
// Portfolio > Guest QR (29 Dec 2026): one QR code per unit and the page guests open with it. Data and rules: lib/guest-page.js;
// saving and codes: api/guest.js.
// The page guests see is the separate widebedHostelApp. The phone here shows that app's /preview in a frame and sends it the page being edited.
// Codes are saved at once. Everything else waits for Save.
import PropertyPicker from '@/components/PropertyPicker.vue';
import OptionPicker from '@/components/OptionPicker.vue';
import { loadProperties, loadUnits, friendlyError } from '@/lib/finance-data.js';
import { askConfirm } from '@/lib/confirm.js';
import { toast } from '@/lib/toast.js';
import { GUEST_URL, guestCall, guestLink, isTestAddress, qrSvg, downloadPng, printCards } from '@/lib/guest-qr.js';
import { LANGS, INFO, PRIVATE, CONTACTS, MEDIA, CATS, catOf, MAX, blankPage, cleanPage, youtubeId, phoneDigits, pageProblem } from '@/lib/guest-page.js';

const leaveMsg = { title: 'Leave without saving?', message: 'Your changes to this guest page will be lost.', confirmText: 'Leave', danger: true };
const TABS = [{ key: 'qr', label: 'QR code' }, { key: 'info', label: 'Property info' }, { key: 'langs', label: 'Languages' }, { key: 'contacts', label: 'Contacts' }, { key: 'media', label: 'Songs and movies' }];
const same = p => JSON.stringify(cleanPage(p));

export default {
  components: { PropertyPicker, OptionPicker },
  data: () => ({ properties: [], units: [], propertyId: '', unitId: '', page: null, savedAs: '', tab: 'qr', scope: '', lang: 'en', loading: true, busy: '', error: '', again: 0, previewReady: false, guestUrl: GUEST_URL, add: { url: '', title: '', type: 'songs', cat: '' }, addError: '', catError: '', find: '',
    tabs: TABS, langs: LANGS, infoFields: INFO, privateFields: PRIVATE, contacts: CONTACTS, mediaTypes: MEDIA, cats: CATS, max: MAX, testAddress: isTestAddress() }),
  computed: {
    property() { return this.properties.find(p => p.id === this.propertyId) || {}; },
    unit() { return this.units.find(u => u.id === this.unitId); },
    unitOptions() { return this.units.map(u => ({ value: u.id, label: u.unitCode })); },
    code() { return this.page?.codes[this.unitId] || ''; },
    qr() { return qrSvg(this.code); },
    withCode() { return this.units.filter(u => this.page.codes[u.id]); },
    missing() { return this.units.filter(u => !this.page.codes[u.id]); },
    dirty() { return !!this.page && same(this.page) !== this.savedAs; },
    // As text, so the watcher below fires only on a real change; null while no unit is open
    preview() { return this.page && this.unit ? JSON.stringify({ type: 'guest-preview', key: `${this.unitId}:${this.again}`, page: cleanPage(this.page), unitId: this.unitId, unit: this.unit.unitCode, property: this.property.name }) : null; }
  },
  watch: { preview() { this.sendPreview(); }, unit(u) { if (!u) this.previewReady = false; } },
  async created() {
    try {
      this.properties = await loadProperties();
      const want = this.$route.query.property;
      const first = this.properties.find(p => p.id === want) || this.properties[0];
      if (first) await this.open(first.id);
    } catch (e) { this.error = friendlyError(e, 'load the properties'); }
    this.loading = false;
  },
  mounted() { window.addEventListener('beforeunload', this.warn); window.addEventListener('message', this.fromPreview); },
  unmounted() { window.removeEventListener('beforeunload', this.warn); window.removeEventListener('message', this.fromPreview); },
  async beforeRouteLeave() { return !this.dirty || askConfirm(leaveMsg); },
  methods: {
    link: guestLink,
    fromPreview(e) { if (e.source === this.$refs.phone?.contentWindow && e.origin === new URL(GUEST_URL).origin && e.data?.type === 'guest-preview-ready') { this.previewReady = true; this.sendPreview(); } },
    // Only to the hostel app's own address: it holds the Wi-Fi password being typed
    sendPreview() { if (this.previewReady && this.preview) this.$refs.phone?.contentWindow.postMessage(JSON.parse(this.preview), new URL(GUEST_URL).origin); },
    warn(e) { if (this.dirty) { e.preventDefault(); e.returnValue = ''; } },
    async open(id) {
      this.loading = true; this.error = ''; this.propertyId = id; this.page = null; this.units = []; this.scope = ''; this.lang = 'en'; this.find = '';
      try {
        const [units, { page }] = await Promise.all([loadUnits(id), guestCall('load', { propertyId: id })]);
        if (this.propertyId !== id) return;   // another property was picked meanwhile
        this.units = units; this.unitId = units[0]?.id || ''; this.take(page);
      } catch (e) { if (this.propertyId === id) this.error = friendlyError(e, 'open this guest page'); }
      if (this.propertyId === id) this.loading = false;
    },
    take(page) { this.page = { ...blankPage(), ...page }; this.savedAs = same(this.page); },
    async pickProperty(id) {
      if (id === this.propertyId || (this.dirty && !(await askConfirm(leaveMsg)))) return;
      await this.open(id);
    },
    async save() {
      const problem = pageProblem(cleanPage(this.page));
      if (problem) { this.tab = 'contacts'; toast.error(problem); return; }
      this.busy = 'save'; this.error = '';
      const sent = same(this.page);
      try {
        const { page } = await guestCall('save', { propertyId: this.propertyId, rev: this.page.rev, page: JSON.parse(sent) });
        // Typed while it was saving: keep that, still waiting for Save
        if (same(this.page) === sent) this.take(page); else { this.page.rev = page.rev; this.savedAs = sent; }
        toast.ok('Saved. Guests see it within a minute.');
      } catch (e) { this.error = e.message; }
      this.busy = '';
    },
    async makeCodes(unitIds, replace = false) {
      this.busy = 'codes'; this.error = '';
      try {
        // 200 units at most in one call
        for (let i = 0; i < unitIds.length; i += 200) this.page.codes = (await guestCall('codes', { propertyId: this.propertyId, unitIds: unitIds.slice(i, i + 200), replace })).codes;
        toast.ok(replace ? 'New code made. Print it and remove the old one.' : unitIds.length === 1 ? 'QR code made.' : `${unitIds.length} QR codes made.`);
      } catch (e) { this.error = e.message; }
      this.busy = '';
    },
    async replace() {
      if (await askConfirm({ title: 'Replace this code?', message: `The printed code for ${this.unit.unitCode} stops working and must be printed again.`, confirmText: 'Replace code', danger: true })) await this.makeCodes([this.unitId], true);
    },
    print(units) { printCards(units.map(u => ({ property: this.property.name, unit: u.unitCode, code: this.page.codes[u.id] }))); },
    png() { downloadPng(this.code, `${this.property.name} ${this.unit.unitCode}`); },
    async copy() { try { await navigator.clipboard.writeText(guestLink(this.code)); toast.ok('Link copied.'); } catch { toast.error('Could not copy. Select the link and copy it by hand.'); } },
    textOf(k) { return (this.scope ? this.page.unitInfo[this.unitId] : this.page.info)?.[this.lang]?.[k] || ''; },
    // Read back through this.page after adding a level: Vue only follows changes made on its own copy
    setText(k, v) {
      const p = this.page;
      if (this.scope) p.unitInfo[this.unitId] ??= {};
      const all = this.scope ? p.unitInfo[this.unitId] : p.info;
      all[this.lang] ??= {};
      all[this.lang][k] = v;
    },
    hint(k) { const p = this.page; return this.scope ? p.info[this.lang]?.[k] || p.info.en?.[k] || '' : this.lang !== 'en' && p.info.en?.[k] ? `Shows English: ${p.info.en[k]}` : ''; },
    privOf(k) { return (this.scope ? this.page.unitPriv[this.unitId] : this.page.priv)?.[k] || ''; },
    setPriv(k, v) {
      const p = this.page;
      if (this.scope) p.unitPriv[this.unitId] ??= {};
      (this.scope ? p.unitPriv[this.unitId] : p.priv)[k] = v;
    },
    setLang(l, on) { this.page.langs = Object.keys(LANGS).filter(x => (x === l ? on : this.page.langs.includes(x))); if (!this.page.langs.includes(this.lang)) this.lang = 'en'; },
    translated(l) { return INFO.filter(f => this.page.info[l]?.[f.key]?.trim()).length; },
    badPhone(k) { const no = this.page.contacts[k].no.trim(); return !!no && !phoneDigits(no); },
    mediaOf(type) { return this.page.media.filter(m => m.type === type); },
    // The list as guests see it: a heading per category, then its links. `above` = the link before it in the same category
    rowsOf(type) {
      const words = this.find.toLowerCase().split(/\s+/).filter(Boolean);
      return CATS[type].flatMap(({ key, label }) => {
        const all = this.mediaOf(type).filter(m => catOf(m) === key), hits = all.filter(m => words.every(w => `${m.title} ${label}`.toLowerCase().includes(w)));
        return hits.length ? [{ key: `${type}-${key}`, head: label }, ...hits.map(m => ({ key: `${type}-${m.id}`, m, cat: key, above: all[all.indexOf(m) - 1] }))] : [];
      });
    },
    // The row moves under its new heading, so the keyboard focus is put back on it
    async setCat(r, cat) { r.m.cat = cat; await this.$nextTick(); document.getElementById('gq-cat-' + r.key)?.focus(); },
    addMedia() {
      const id = youtubeId(this.add.url), { type, cat } = this.add;
      this.addError = !id ? 'That is not a YouTube video link.' : this.page.media.some(m => m.id === id && m.type === type) ? 'That video is already in this list.' : this.page.media.length >= MAX.media ? `${MAX.media} links at most.` : '';
      this.catError = cat ? '' : 'Choose a category.';
      if (this.addError) { this.$refs.url.focus(); return; }
      if (this.catError) { this.$refs.cat.focus(); return; }
      this.page.media.push({ id, type, cat, title: this.add.title.trim() || 'Untitled video' });
      this.add = { url: '', title: '', type, cat };   // the next link is often in the same category
    },
    moveUp({ m, above }) { const all = this.page.media, a = all.indexOf(above), b = all.indexOf(m); [all[a], all[b]] = [all[b], all[a]]; }
  }
};
</script>

<style scoped>
.gq-pick { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 1rem; max-width: 46rem; }
.gq-cols { display: grid; grid-template-columns: minmax(0, 1fr) 22rem; gap: 1.75rem; align-items: start; }
.gq .card { margin-bottom: 1rem; }
.gq h2 { margin: 0 0 0.25rem; font-size: 1rem; }
.gq .card > .help { margin: 0 0 1rem; }
.gq-code { display: grid; grid-template-columns: 12rem minmax(0, 1fr); gap: 1.25rem; align-items: center; }
.gq-code figure { margin: 0; aspect-ratio: 1; display: grid; place-items: center; border: 1px solid var(--border); border-radius: 0.75rem; background: #fff; color: #6B7280; text-align: center; font-size: 0.8125rem; overflow: hidden; }
.gq-code figure :deep(svg) { width: 100%; height: auto; display: block; }
.gq-link { margin: 0 0 0.75rem; color: var(--text-2); overflow-wrap: anywhere; user-select: all; }
.gq-code .help { margin: 0.75rem 0 0; }
.gq-row { display: flex; flex-wrap: wrap; gap: 0.5rem; }
.gq-list { list-style: none; margin: 0; padding: 0; }
.gq-list li { display: flex; align-items: center; gap: 0.75rem; min-height: 3rem; padding: 0.5rem 0; border-top: 1px solid var(--line); }
.gq-list li:first-child { border-top: 0; }
.gq-list li > :first-child { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.gq-m small { display: block; color: var(--muted); }
.gq-find { margin-bottom: 1rem; }
.gq-cat { min-height: 0 !important; padding: 1rem 0 0.375rem !important; }
.gq-cat h3 { margin: 0; font-size: 0.8125rem; font-weight: 600; color: var(--text-2); }
.gq-cat + li { border-top: 0; }
.gq-catpick { width: 8.5rem; flex: none; }
.gq-pop { animation: pop var(--med) var(--ease); }
.gq-rows { position: relative; }
.gq-row-move, .gq-row-enter-active, .gq-row-leave-active { transition: transform .28s var(--ease), opacity .2s var(--ease); }
.gq-row-enter-from, .gq-row-leave-to { opacity: 0; transform: translateY(-8px); }
.gq-row-leave-active { position: absolute; left: 0; right: 0; }
.gq-check { display: flex; align-items: center; gap: 0.625rem; min-height: 2.5rem; font-weight: 500; cursor: pointer; }
.gq-check input { width: 1.125rem; height: 1.125rem; accent-color: var(--accent); }
.gq-area { height: auto; min-height: 4.75rem; padding: 0.625rem 0.75rem; resize: vertical; }
.gq-contact { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 1rem; margin: 0 0 0.75rem; padding: 0; border: 0; }
.gq-contact legend { padding: 0 0 0.5rem; font-weight: 600; }
.gq-contact .field { margin-bottom: 0.25rem; }
.gq-bad { color: var(--danger); font-size: 0.8125rem; }
.gq-see { position: sticky; top: 5rem; display: grid; justify-items: center; gap: 0.625rem; text-align: center; }
.gq-phone { width: 100%; max-width: 22rem; height: min(44rem, calc(100vh - 13rem)); min-height: 34rem; padding: 0.5rem; border-radius: 2.5rem; background: #111820; }
.gq-phone iframe { display: block; width: 100%; height: 100%; border: 0; border-radius: 2rem; background: #FAF6F3; }
.gq-phone p { margin: 0; padding: 45% 1.5rem; color: #fff; }
@media (max-width: 1150px) { .gq-cols { grid-template-columns: minmax(0, 1fr); } .gq-see { position: static; } }
@media (prefers-reduced-motion: reduce) { .gq-pop, .gq .loaded-in > * { animation: none; } .gq-row-move, .gq-row-enter-active, .gq-row-leave-active { transition: none; } }
@media (max-width: 620px) { .gq-rows li:not(.gq-cat) { flex-wrap: wrap; } .gq-rows .gq-m { flex-basis: 100% !important; } .gq-pick, .gq-code, .gq-contact { grid-template-columns: minmax(0, 1fr); } .gq-code figure { max-width: 14rem; } }
</style>
