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

    <div class="gq-cols">
      <div>
        <div class="gq-pick">
          <div class="field"><label>Property</label><PropertyPicker block :model-value="propertyId" :properties="properties" :disabled="!!busy" @update:model-value="pickProperty" /></div>
          <div class="field"><label>Unit</label><OptionPicker :model-value="unitId" :options="unitOptions" label="Unit" searchable :disabled="!units.length || !!busy" @update:model-value="unitId = $event" /></div>
        </div>
        <p class="help" v-if="!loading && !error && !properties.length">You have no properties yet. Ask a Director to add you to one.</p>
        <p class="help" v-else-if="page && !units.length">This property has no active units. Add them on Properties first.</p>

      <div v-if="page && unit">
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
                </div>
                <div class="gq-row" v-if="code">
                  <button type="button" class="btn" :disabled="!!busy" @click="replace">Replace code</button>
                  <button type="button" class="btn gq-del" :disabled="!!busy" @click="removeCodes([unit])"><Icon name="trash" />Delete code</button>
                </div>
                <button v-else-if="!code" type="button" class="btn btn-primary" :disabled="!!busy" @click="makeCodes([unitId])">Generate QR code</button>
                <p class="help">You can change the information at any time. The printed code stays the same.</p>
              </div>
            </div>
          </section>
          <section class="card">
            <div class="card-head"><h2>Units in {{ property.name }}</h2>
              <div class="gq-row">
                <button type="button" class="btn" :disabled="!missing.length || !!busy" :title="missing.length ? null : 'These units all have a code already'" @click="makeCodes(missing.map(u => u.id))">{{ count('Generate', missing, 'code') }}</button>
                <button type="button" class="btn" :disabled="!withCode.length || !guestUrl" :title="withCode.length ? null : 'Generate the codes first'" @click="print(withCode)">{{ count('Print', withCode, 'card') }}</button>
                <button type="button" class="btn gq-del" :disabled="!ticked.length || !withCode.length || !!busy" :title="ticked.length ? null : 'Tick the units first'" @click="removeCodes(withCode)"><Icon name="trash" />{{ count('Delete', ticked.length ? withCode : [], 'code') }}</button>
              </div></div>
            <ul class="gq-list gq-units">
              <li class="gq-all"><label class="gq-check"><input type="checkbox" :checked="ticked.length === units.length" :indeterminate.prop="ticked.length > 0 && ticked.length < units.length" @change="ticked = $event.target.checked ? units.map(u => u.id) : []">{{ ticked.length ? `${ticked.length} of ${units.length} selected: ${withCode.length} with a code, ${missing.length} without` : 'Select all' }}</label></li>
              <li v-for="u in units" :key="u.id" :class="{ on: u.id === unitId }"><label class="gq-check"><input type="checkbox" :value="u.id" v-model="ticked"><b>{{ u.unitCode }}</b></label>
              <span class="pill" :class="page.codes[u.id] ? 'green' : 'grey'">{{ page.codes[u.id] ? 'Active' : 'No code' }}</span>
              <button type="button" class="gq-ico del" v-if="page.codes[u.id]" :disabled="!!busy" title="Delete code" :aria-label="`Delete the code of ${u.unitCode}`" @click="removeCodes([u])"><Icon name="trash" /></button>
              <button type="button" class="btn btn-sm" :disabled="u.id === unitId" :aria-label="`View unit ${u.unitCode}`" @click="unitId = u.id">{{ u.id === unitId ? 'Viewing' : 'View' }}</button></li></ul>
          </section>
        </template>

        <template v-else-if="tab === 'info'">
          <div class="gq-pick">
            <div class="field"><label>Applies to</label><OptionPicker v-model="scope" :options="[{ value: '', label: 'Whole property' }, { value: 'unit', label: `Only unit ${unit.unitCode}` }]" label="Applies to" /></div>
            <div class="field"><label>Language</label><OptionPicker v-model="lang" :options="page.langs.map(l => ({ value: l, label: langs[l] }))" label="Language" /></div>
          </div>
          <section class="card">
            <h2>Everyone who scans can read this</h2>
            <p class="help">{{ scope ? 'Leave a box empty to use the property text for this unit.' : 'Every unit shows this unless it has its own text.' }} A missing translation shows English.</p>
            <div class="field" v-for="f in infoFields" :key="f.key"><label :for="'gq-' + f.key">{{ f.label }}</label><span class="help" v-if="f.help">{{ f.help }}</span>
              <textarea class="input gq-area" :id="'gq-' + f.key" :rows="f.help ? 5 : 3" :maxlength="max.info" :value="textOf(f.key)" :placeholder="hint(f.key)" @input="setText(f.key, $event.target.value)"></textarea></div>
          </section>
          <section class="card">
            <h2>Photo and map</h2>
            <p class="help">Both come from the property's own page, so there is nothing to fill in here.</p>
            <ul class="gq-list">
              <li><span>Photo on top of the guest page</span><span class="pill" :class="place.photo ? 'green' : place.hasPhoto ? 'amber' : 'grey'">{{ place.photo ? 'Building photo' : place.hasPhoto ? 'Not copied yet' : 'No photo yet' }}</span></li>
              <li><span>{{ place.address || 'No address on the property yet' }}</span><span class="pill" :class="hasPin ? 'green' : place.address || page.info.en?.place ? 'amber' : 'grey'">{{ hasPin ? 'Map pin' : place.address || page.info.en?.place ? 'By address' : 'No map' }}</span></li>
            </ul>
            <p class="help" v-if="place.hasPhoto && !place.photo">The building photo could not be read from Google Drive here. It is copied the next time this page is opened on a site that is connected to Drive.</p>
            <p class="help" v-if="!place.hasPhoto || !hasPin"><router-link :to="`/Portfolio/properties?property=${propertyId}`">Open the property</router-link> to add {{ [!place.hasPhoto && 'a building photo', !hasPin && 'its spot on the map'].filter(Boolean).join(' and ') }}.</p>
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

        <template v-else-if="tab === 'contacts'">
        <div class="gq-pick"><div class="field"><label>Save for</label><OptionPicker v-model="numbersFor" :options="[{ value: 'own', label: `Only ${property.name}` }, { value: 'all', label: 'All properties' }]" label="Save for" /></div></div>
        <section class="card" :key="numbersFor">
          <h2>{{ numbersFor === 'all' ? 'Contact numbers for all properties' : `Contact numbers for ${property.name} only` }}</h2>
          <p class="help">{{ numbersFor === 'all' ? 'Shown in every property that has no number of its own. A contact without a number is left out.' : 'Leave a number empty to use the one for all properties.' }}</p>
          <fieldset class="gq-contact" v-for="c in contacts" :key="c.key"><legend>{{ c.label }}</legend>
            <div class="field"><label :for="'gq-no-' + c.key">Phone number</label><input class="input" type="tel" :id="'gq-no-' + c.key" :maxlength="max.phone" v-model="editing[c.key].no" :placeholder="hintOf(c.key, 'no') || 'e.g. 012-345 6789'">
              <span class="gq-bad" v-if="badPhone(c.key)">This does not look like a phone number.</span>
              <span class="help" v-else-if="fromAll(c.key) && numbers[c.key].no">Uses the number for all properties.</span>
              <span class="help" v-else-if="numbersFor === 'all' && page.contacts[c.key].no.trim()">{{ property.name }} shows its own number: {{ page.contacts[c.key].no }}</span></div>
            <div class="field"><label :for="'gq-hrs-' + c.key">Hours</label><input class="input" :id="'gq-hrs-' + c.key" :maxlength="max.hours" :value="fromAll(c.key) ? '' : editing[c.key].hrs" @input="editing[c.key].hrs = $event.target.value" :disabled="fromAll(c.key)" :placeholder="hintOf(c.key, 'hrs') || 'e.g. Daily, 9 am to 9 pm'"></div>
            <label class="gq-check"><input type="checkbox" :checked="(fromAll(c.key) ? numbers : editing)[c.key].wa" :disabled="fromAll(c.key)" @change="editing[c.key].wa = $event.target.checked">Also on WhatsApp</label></fieldset>
        </section>
        </template>

        <template v-else>
          <p class="help gq-shared">One list for every property: a change here shows in all of them.</p>
          <div class="gq-find" v-if="media.length"><Icon name="search" /><input class="input" type="search" v-model="find" aria-label="Search songs and movies" placeholder="Search by title or category"></div>
          <section class="card" v-for="t in mediaTypes" :key="t.key">
            <div class="card-head"><h2>{{ t.label }}</h2><button type="button" class="btn" @click="dialog = { type: t.key, item: null }">Add link</button></div>
            <p class="help" v-if="!mediaOf(t.key).length">No links yet. Guests don't see this button until you add one.</p>
            <p class="help" v-else-if="!rowsOf(t.key).length">Nothing matches your search.</p>
            <TransitionGroup tag="ul" name="gq-row" class="gq-list gq-rows"><li v-for="r in rowsOf(t.key)" :key="r.key" :class="r.head ? 'gq-cat' : 'gq-link-row'">
              <h3 v-if="r.head">{{ r.head }}</h3>
              <template v-else><img :src="`https://i.ytimg.com/vi/${r.m.id}/mqdefault.jpg`" alt="" width="80" height="45" loading="lazy">
                <span class="gq-m"><b>{{ r.m.title }}</b><small>youtu.be/{{ r.m.id }}</small></span>
                <span class="gq-acts">
                  <button type="button" class="gq-ico" v-if="!find.trim()" :disabled="!r.above" title="Move up" :aria-label="`Move ${r.m.title} up`" @click="moveUp(r)"><Icon name="up" /></button>
                  <button type="button" class="gq-ico" title="Edit" :aria-label="`Edit ${r.m.title}`" @click="dialog = { type: t.key, item: r.m }"><Icon name="pencil" /></button>
                  <button type="button" class="gq-ico del" title="Delete" :aria-label="`Delete ${r.m.title}`" @click="removeMedia(r.m)"><Icon name="trash" /></button></span></template></li></TransitionGroup></section>
        </template>
        </div>
      </div>

      </div>
      <aside class="gq-see" v-if="phoneOn" aria-label="Guest phone preview">
        <div class="gq-phone"><iframe v-if="guestUrl" ref="phone" :src="guestUrl + '/preview'" title="What guests see" allow="autoplay; encrypted-media; fullscreen"></iframe><p v-else>The hostel app's address is not set yet.</p></div>
        <p class="help" v-if="guestUrl && !previewReady">The preview opens when the hostel app at {{ guestUrl }} answers.</p>
        <p class="help" v-else-if="guestUrl">{{ dirty ? 'Preview with your unsaved changes.' : 'What guests see now.' }} In My stay here, Sign in works without a login.</p>
        <button type="button" class="btn btn-sm" v-if="previewReady" @click="again++">Scan again</button>
      </aside>
    </div>
    <MediaDialog v-if="dialog" :item="dialog.item" :type="dialog.type" :media="media" @close="dialog = null" @done="keepMedia" />
    <PrintDialog v-if="toPrint" :cards="toPrint" @close="toPrint = null" />
  </main>
</template>

<script>
// Portfolio > Guest QR (29 Dec 2026): one QR code per unit and the page guests open with it. Data and rules: lib/guest-page.js;
// saving and codes: api/guest.js.
// The page guests see is the separate widebedHostelApp. The phone here shows that app's /preview in a frame and sends it the page being edited.
// Codes are saved at once. Everything else waits for Save.
import PropertyPicker from '@/components/PropertyPicker.vue';
import OptionPicker from '@/components/OptionPicker.vue';
import MediaDialog from './MediaDialog.vue';
import PrintDialog from './PrintDialog.vue';
import { loadProperties, loadUnits, friendlyError } from '@/lib/finance-data.js';
import { askConfirm } from '@/lib/confirm.js';
import { toast } from '@/lib/toast.js';
import { GUEST_URL, guestCall, guestLink, isTestAddress, qrSvg, downloadPng } from '@/lib/guest-qr.js';
import { LANGS, INFO, PRIVATE, CONTACTS, MEDIA, CATS, catOf, MAX, blankPage, cleanPage, cleanMedia, cleanContacts, phoneDigits, contactsProblem } from '@/lib/guest-page.js';

const leaveMsg = { title: 'Leave without saving?', message: 'Your changes to this guest page will be lost.', confirmText: 'Leave', danger: true };
const TABS = [{ key: 'qr', label: 'QR code' }, { key: 'info', label: 'Property info' }, { key: 'langs', label: 'Languages' }, { key: 'contacts', label: 'Contacts' }, { key: 'media', label: 'Songs and movies' }];
const same = p => JSON.stringify(cleanPage(p)), sameNumbers = c => JSON.stringify(cleanContacts(c));

export default {
  components: { PropertyPicker, OptionPicker, MediaDialog, PrintDialog },
  data: () => ({ properties: [], units: [], propertyId: '', unitId: '', page: null, savedAs: '', tab: 'qr', scope: '', lang: 'en', loading: true, busy: '', error: '', again: 0, previewReady: false, guestUrl: GUEST_URL, dialog: null, find: '', ticked: [], toPrint: null, media: [], place: {}, mediaRev: 0, mediaSavedAs: '[]', numbers: cleanContacts(), numbersRev: 0, numbersSavedAs: sameNumbers(), numbersFor: 'own',
    tabs: TABS, langs: LANGS, infoFields: INFO, privateFields: PRIVATE, contacts: CONTACTS, mediaTypes: MEDIA, max: MAX, testAddress: isTestAddress() }),
  computed: {
    property() { return this.properties.find(p => p.id === this.propertyId) || {}; },
    unit() { return this.units.find(u => u.id === this.unitId); },
    unitOptions() { return this.units.map(u => ({ value: u.id, label: u.unitCode })); },
    // Stays up while another property loads, so the page doesn't jump; hidden when that property has no units
    phoneOn() { return !!this.properties.length && (this.loading || !!this.unit); },
    hasPin() { return Number.isFinite(this.place.lat) && Number.isFinite(this.place.lng) && !this.place.approx; },
    code() { return this.page?.codes[this.unitId] || ''; },
    qr() { return qrSvg(this.code); },
    // The ticked units, or all of them when none is ticked
    chosen() { return this.ticked.length ? this.units.filter(u => this.ticked.includes(u.id)) : this.units; },
    withCode() { return this.chosen.filter(u => this.page.codes[u.id]); },
    missing() { return this.chosen.filter(u => !this.page.codes[u.id]); },
    pageDirty() { return !!this.page && same(this.page) !== this.savedAs; },
    mediaDirty() { return !!this.page && JSON.stringify(this.media) !== this.mediaSavedAs; },
    // The numbers in the boxes: this property's own, or the ones for all
    editing() { return this.numbersFor === 'all' ? this.numbers : this.page.contacts; },
    numbersDirty() { return !!this.page && sameNumbers(this.numbers) !== this.numbersSavedAs; },
    dirty() { return this.pageDirty || this.mediaDirty || this.numbersDirty; },
    // As text, so the watcher below fires only on a real change; null while no unit is open
    preview() { return this.page && this.unit ? JSON.stringify({ type: 'guest-preview', key: `${this.unitId}:${this.again}`, page: { ...cleanPage(this.page), media: cleanMedia(this.media), sharedContacts: cleanContacts(this.numbers) }, unitId: this.unitId, unit: this.unit.unitCode, property: this.property.name }) : null; }
  },
  watch: { preview() { this.sendPreview(); }, phoneOn(on) { if (!on) this.previewReady = false; } },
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
    sendPreview() { if (this.previewReady && this.preview) this.$refs.phone?.contentWindow.postMessage({ ...JSON.parse(this.preview), place: { ...this.place } }, new URL(GUEST_URL).origin); },
    warn(e) { if (this.dirty) { e.preventDefault(); e.returnValue = ''; } },
    async open(id) {
      this.loading = true; this.error = ''; this.propertyId = id; this.page = null; this.place = {}; this.units = []; this.scope = ''; this.lang = 'en'; this.find = ''; this.ticked = [];
      try {
        const [units, { page, shared, contacts, place }] = await Promise.all([loadUnits(id), guestCall('load', { propertyId: id })]);
        if (this.propertyId !== id) return;   // another property was picked meanwhile
        this.units = units; this.unitId = units[0]?.id || ''; this.takeMedia(shared); this.takeNumbers(contacts); this.place = place; this.take(page);
      } catch (e) { if (this.propertyId === id) this.error = friendlyError(e, 'open this guest page'); }
      if (this.propertyId === id) this.loading = false;
    },
    take(page) { this.page = { ...blankPage(), ...page }; this.savedAs = same(this.page); },
    takeMedia({ media, rev }) { this.media = media; this.mediaRev = rev; this.mediaSavedAs = JSON.stringify(media); },
    takeNumbers({ contacts, rev }) { this.numbers = contacts; this.numbersRev = rev; this.numbersSavedAs = sameNumbers(contacts); },
    async pickProperty(id) {
      if (id === this.propertyId || (this.dirty && !(await askConfirm(leaveMsg)))) return;
      await this.open(id);
    },
    async save() {
      for (const [who, list] of [['own', this.page.contacts], ['all', this.numbers]]) {
        const problem = contactsProblem(cleanContacts(list));
        if (problem) { this.tab = 'contacts'; this.numbersFor = who; toast.error(problem); return; }
      }
      this.busy = 'save'; this.error = '';
      try {
        if (this.pageDirty) await this.savePage();
        if (this.mediaDirty) await this.saveMedia();
        if (this.numbersDirty) await this.saveNumbers();
        toast.ok('Saved. Guests see it within a minute.');
      } catch (e) { this.error = e.message; }
      this.busy = '';
    },
    async savePage() {
      const sent = same(this.page);
        const { page } = await guestCall('save', { propertyId: this.propertyId, rev: this.page.rev, page: JSON.parse(sent) });
        // Typed while it was saving: keep that, still waiting for Save
        if (same(this.page) === sent) this.take(page); else { this.page.rev = page.rev; this.savedAs = sent; }
    },
    async saveMedia() {
      const sent = JSON.stringify(this.media), { shared } = await guestCall('saveMedia', { propertyId: this.propertyId, rev: this.mediaRev, media: JSON.parse(sent) });
      if (JSON.stringify(this.media) === sent) this.takeMedia(shared); else { this.mediaRev = shared.rev; this.mediaSavedAs = sent; }
    },
    async saveNumbers() {
      const sent = sameNumbers(this.numbers), { contacts } = await guestCall('saveContacts', { propertyId: this.propertyId, rev: this.numbersRev, contacts: JSON.parse(sent) });
      if (sameNumbers(this.numbers) === sent) this.takeNumbers(contacts); else { this.numbersRev = contacts.rev; this.numbersSavedAs = sent; }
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
    async removeCodes(units) {
      const n = units.length, one = n === 1, names = units.slice(0, 5).map(u => u.unitCode).join(', ') + (n > 5 ? ` and ${n - 5} more` : '');
      if (!(await askConfirm({ title: one ? `Delete the code of ${names}?` : `Delete ${n} codes?`, message: `${one ? 'A printed code stops' : `${names}. Printed codes stop`} working within a minute and can't be turned on again. The page content stays.`, confirmText: one ? 'Delete code' : `Delete ${n} codes`, danger: true }))) return;
      this.busy = 'codes'; this.error = '';
      try {
        const ids = units.map(u => u.id);
        for (let i = 0; i < n; i += 200) this.page.codes = (await guestCall('remove', { propertyId: this.propertyId, unitIds: ids.slice(i, i + 200) })).codes;
        this.ticked = this.ticked.filter(id => !ids.includes(id));
        toast.ok(one ? 'QR code deleted.' : `${n} QR codes deleted.`);
      } catch (e) { this.error = e.message; }
      this.busy = '';
    },
    // 'Generate 3 codes', 'Print 1 card'; without a number when there are none
    count(verb, list, word) { const n = list.length; return n ? `${verb} ${n} ${word}${n === 1 ? '' : 's'}` : `${verb} ${word}s`; },
    print(units) {
      const p = this.page, wifi = id => !!(p.unitPriv[id]?.wpw || p.priv.wpw || p.unitInfo[id]?.en?.wifi || p.info.en?.wifi);
      this.toPrint = units.map(u => ({ property: this.property.name, unit: u.unitCode, code: p.codes[u.id], wifi: wifi(u.id) }));
    },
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
    // This property has no number of its own for this contact, so guests get the one for all
    fromAll(k) { return this.numbersFor === 'own' && !this.page.contacts[k].no.trim(); },
    hintOf(k, f) { return this.fromAll(k) ? this.numbers[k][f] : ''; },
    badPhone(k) { const no = this.editing[k].no.trim(); return !!no && !phoneDigits(no); },
    mediaOf(type) { return this.media.filter(m => m.type === type); },
    // The list as guests see it: a heading per category, then its links. `above` = the link before it in the same category
    rowsOf(type) {
      const words = this.find.toLowerCase().split(/\s+/).filter(Boolean);
      return CATS[type].flatMap(({ key, label }) => {
        const all = this.mediaOf(type).filter(m => catOf(m) === key), hits = all.filter(m => words.every(w => `${m.title} ${label}`.toLowerCase().includes(w)));
        return hits.length ? [{ key: `${type}-${key}`, head: label }, ...hits.map(m => ({ key: `${type}-${m.id}`, m, cat: key, above: all[all.indexOf(m) - 1] }))] : [];
      });
    },
    keepMedia(data) {
      if (this.dialog.item) Object.assign(this.dialog.item, data); else this.media.push(data);
      this.dialog = null;
    },
    async removeMedia(m) {
      if (await askConfirm({ title: 'Delete this link?', message: `Guests in every property stop seeing "${m.title}" after you press Save.`, confirmText: 'Delete', danger: true })) this.media = this.media.filter(x => x !== m);
    },
    moveUp({ m, above }) { const all = this.media, a = all.indexOf(above), b = all.indexOf(m); [all[a], all[b]] = [all[b], all[a]]; }
  }
};
</script>

<style scoped>
.gq-pick { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 1rem; }
.gq-pick :deep(.op), .gq-pick :deep(.op-btn), .gq-pick :deep(.op-input) { width: 100%; max-width: none; }
.gq-pick :deep(.op-btn) { height: 2.5rem; }
.gq-pick :deep(.op-val) { display: block; max-width: 100%; }
.gq-cols { display: grid; grid-template-columns: minmax(0, 1fr) 22rem; gap: 1.75rem; align-items: start; }
.gq .card { margin-bottom: 1rem; }
.gq h2 { margin: 0 0 0.25rem; font-size: 1rem; }
.gq .card > .help { margin: 0 0 1rem; }
.gq-code { display: grid; grid-template-columns: 12rem minmax(0, 1fr); gap: 1.5rem; align-items: start; }
.gq-code h2 { display: flex; flex-wrap: wrap; align-items: center; gap: 0.25rem 0.5rem; }
.gq-code figure { margin: 0; aspect-ratio: 1; display: grid; place-items: center; border: 1px solid var(--border); border-radius: 0.75rem; background: #fff; color: #6B7280; text-align: center; font-size: 0.8125rem; overflow: hidden; }
.gq-code figure :deep(svg) { width: 100%; height: auto; display: block; }
.gq-link { margin: 0 0 0.75rem; color: var(--text-2); overflow-wrap: anywhere; user-select: all; }
.gq-code .help { margin: 0.75rem 0 0; }
.gq-row { display: flex; flex-wrap: wrap; gap: 0.5rem; }
.gq .card-head { flex-wrap: wrap; gap: 0.5rem 1rem; }
.gq-row + .gq-row { margin-top: 0.5rem; }
.gq .btn.gq-del { color: var(--danger); gap: 0.375rem; }
.gq .btn.gq-del:hover:not(:disabled), .gq .btn.gq-del:focus-visible { color: var(--danger); border-color: var(--danger); background: var(--red-soft); }
.gq-ico { display: inline-grid; place-items: center; width: 2.25rem; height: 2.25rem; padding: 0; border: 0; border-radius: 0.5rem; background: none; color: var(--text-2); cursor: pointer; transition: background var(--fast), color var(--fast); }
.gq-ico:hover:not(:disabled), .gq-ico:focus-visible { background: var(--accent-soft); color: var(--accent); }
.gq-ico.del:hover:not(:disabled), .gq-ico.del:focus-visible { background: var(--red-soft); color: var(--danger); }
.gq-ico:disabled { opacity: .35; cursor: default; }
.gq-acts { display: flex; flex: none; gap: 0.125rem; }
.gq-list { list-style: none; margin: 0; padding: 0; }
.gq-list li { display: flex; align-items: center; gap: 0.75rem; min-height: 3rem; padding: 0.5rem 0; border-top: 1px solid var(--line); }
.gq-list li:first-child { border-top: 0; }
.gq-list li > :first-child { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.gq-list.gq-units li { display: grid; grid-template-columns: minmax(0, 1fr) 5rem 2.25rem 5.5rem; }   /* the icon column stays empty without a code, so every row lines up */
.gq-units li { min-height: 3.25rem; padding: 0.375rem 0; }
.gq-list.gq-units .gq-all { grid-template-columns: minmax(0, 1fr); color: var(--text-2); }
.gq-units .pill { justify-self: center; }
.gq-units .btn { grid-column: -2; width: 100%; }
.gq-units b { transition: color var(--fast); }
.gq-units .on b { color: var(--accent); }
.gq-list .gq-link-row > img { flex: none; width: 5rem; height: 2.8125rem; object-fit: cover; border-radius: 0.375rem; background: var(--chip); }
.gq-link-row .gq-m { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.gq-m b { font-weight: 600; }
.gq-m small { display: block; color: var(--muted); }
.gq .gq-shared { margin: 0 0 0.75rem; font-size: 0.8125rem; }
.gq-find { position: relative; margin-bottom: 1rem; }
.gq-find .ui-icon { position: absolute; left: 0.875rem; top: 50%; translate: 0 -50%; color: var(--muted); pointer-events: none; }
.gq-find .input { width: 100%; padding-left: 2.5rem; }
.gq-cat { min-height: 0 !important; padding: 1rem 0 0.375rem !important; }
.gq-cat h3 { margin: 0; font-size: 0.8125rem; font-weight: 600; color: var(--text-2); }
.gq-cat + li { border-top: 0; }
.gq-pop { animation: pop var(--med) var(--ease); }
.gq-rows { position: relative; }
.gq-row-move, .gq-row-enter-active, .gq-row-leave-active { transition: transform .28s var(--ease), opacity .2s var(--ease); }
.gq-row-enter-from, .gq-row-leave-to { opacity: 0; transform: translateY(-8px); }
.gq-row-leave-active { position: absolute; left: 0; right: 0; }
.gq-check { display: flex; align-items: center; gap: 0.625rem; min-height: 2.5rem; font-weight: 500; cursor: pointer; }
.gq-check input { width: 1.125rem; height: 1.125rem; accent-color: var(--accent); }
.gq-area { height: auto; min-height: 4.75rem; padding: 0.625rem 0.75rem; resize: vertical; }
.gq-contact { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); align-items: start; gap: 0 1rem; margin: 0 0 0.75rem; padding: 0; border: 0; }
.gq-contact legend { padding: 0 0 0.5rem; font-weight: 600; }
.gq-contact .field { margin-bottom: 0.25rem; }
.gq-bad { color: var(--danger); font-size: 0.8125rem; }
.gq-see { position: sticky; top: 5rem; display: grid; justify-items: center; gap: 0.625rem; text-align: center; }
.gq-phone { width: 100%; max-width: 22rem; height: min(44rem, calc(100vh - 13rem)); min-height: 34rem; padding: 0.5rem; border-radius: 2.5rem; background: #111820; }
.gq-phone iframe { display: block; width: 100%; height: 100%; border: 0; border-radius: 2rem; background: #FAF6F3; }
.gq-phone p { margin: 0; padding: 45% 1.5rem; color: #fff; }
@media (max-width: 1150px) { .gq-cols { grid-template-columns: minmax(0, 1fr); } .gq-see { position: static; } }
@media (prefers-reduced-motion: reduce) { .gq-pop, .gq .loaded-in > * { animation: none; } .gq-row-move, .gq-row-enter-active, .gq-row-leave-active { transition: none; } }
@media (max-width: 620px) { .gq-list .gq-link-row { gap: 0.5rem; } .gq-list .gq-link-row > img { width: 3.5rem; height: 2rem; } .gq-list.gq-units li { grid-template-columns: minmax(0, 1fr) 4.75rem 2.25rem 5rem; gap: 0.5rem; } .gq-pick, .gq-code, .gq-contact { grid-template-columns: minmax(0, 1fr); } .gq-code figure { max-width: 14rem; } }
</style>
