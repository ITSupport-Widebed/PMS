<template>
  <main class="content gq">
    <div class="loading-bar" v-show="loading || busy"></div>
    <div class="gq-head">
      <div class="gq-title"><h1>Guest QR</h1><span class="help" v-if="dirty">Not saved yet</span></div>
      <div class="gq-pick gq-where">
        <div class="field"><label>Property</label><PropertyPicker block :model-value="propertyId" :properties="properties" :disabled="!!busy" @update:model-value="pickProperty" /></div>
        <div class="field"><label>Unit</label><OptionPicker :model-value="unitId" :options="unitOptions" label="Unit" searchable :disabled="!units.length || !!busy" @update:model-value="unitId = $event" /></div>
      </div>
      <button type="button" class="btn gq-paste" :disabled="dirty || loading || !!busy || !properties.length" :title="dirty ? 'Save your changes first' : null" @click="wifiOpen = true">Paste Wi-Fi</button>
      <!-- On a phone these two stay at the bottom of the screen -->
      <div class="gq-bar">
        <button type="button" class="btn gq-open" ref="opener" v-if="phoneOn" @click="showPhone(true)"><Icon name="phone" />See guest page</button>
        <button type="button" class="btn btn-primary" :disabled="!dirty || !!busy" @click="save">{{ busy === 'save' ? 'Saving…' : 'Save' }}</button>
      </div>
    </div>
    <div class="notice error" v-if="error" role="alert">{{ error }}</div>
    <div class="notice warn" v-if="!guestUrl">Codes can't be shown or printed yet: the hostel app's address (VITE_GUEST_URL) is not set for this site.</div>
    <div class="notice warn" v-else-if="testAddress && tab === 'qr' && phoneOn">This is a test address. Make the codes you will print on the live PMS.</div>

    <p class="help" v-if="!loading && !error && !properties.length">You have no properties yet. Ask a Director to add you to one.</p>
    <p class="help" v-else-if="page && !units.length">This property has no active units. Add them on Properties first.</p>

    <nav class="tabs gq-tabs" v-if="phoneOn" aria-label="Guest QR sections"><button v-for="t in tabs" :key="t.key" type="button" :class="{ on: tab === t.key }" :aria-current="tab === t.key || null" @click="tab = t.key"><span class="gq-long">{{ t.label }}</span><span class="gq-short">{{ t.short || t.label }}</span></button></nav>

    <div class="gq-cols">
      <div>
      <div v-if="page && unit">
        <div :key="tab" class="loaded-in" :class="{ 'gq-fit': tab === 'qr' }">
        <template v-if="tab === 'qr'">
          <section class="card gq-code">
            <figure v-if="code && guestUrl" :key="code" class="gq-pop" v-html="qr"></figure><figure v-else>{{ code ? 'Address not set yet' : 'No code for this unit yet' }}</figure>
            <div class="gq-name"><h2>{{ unit.unitCode }} <span class="pill" :class="code ? 'green' : 'grey'">{{ code ? 'Active' : 'No code' }}</span></h2><p>{{ property.name }}</p></div>
            <div class="gq-link" v-if="code && guestUrl"><span :title="link(code)">{{ link(code).replace(/^https?:\/\//, '') }}</span><button type="button" class="gq-ico" title="Copy link" aria-label="Copy link" @click="copy"><Icon name="copy" /></button></div>
            <div class="gq-do" v-if="code">
              <button type="button" class="btn btn-primary" :disabled="!guestUrl" @click="print([unit])">Print card</button>
              <button type="button" class="btn" :disabled="!guestUrl" @click="png">Download</button>
              <button type="button" class="btn" :disabled="!!busy" @click="replace">Replace code</button>
              <button type="button" class="btn gq-del" :disabled="!!busy" @click="removeCodes([unit])">Delete code</button>
            </div>
            <div class="gq-do one" v-else><button type="button" class="btn btn-primary" :disabled="!!busy" @click="makeCodes([unitId])">Generate QR code</button></div>
            <p class="help">Change the info at any time. The printed code stays the same.</p>
          </section>
          <section class="card gq-unit-card">
            <div class="card-head"><h2>Units</h2>
              <div class="gq-three">
                <button type="button" class="btn" :disabled="!missing.length || !!busy" :title="missing.length ? null : 'These units all have a code already'" :aria-label="count('Generate', missing, 'code')" @click="makeCodes(missing.map(u => u.id))">{{ short('Generate', missing) }}</button>
                <button type="button" class="btn" :disabled="!withCode.length || !guestUrl" :title="withCode.length ? null : 'Generate the codes first'" :aria-label="count('Print', withCode, 'card')" @click="print(withCode)">{{ short('Print', withCode) }}</button>
                <button type="button" class="btn gq-del" :disabled="!ticked.length || !withCode.length || !!busy" :title="ticked.length ? null : 'Tick the units first'" :aria-label="count('Delete', ticked.length ? withCode : [], 'code')" @click="removeCodes(withCode)">{{ short('Delete', ticked.length ? withCode : []) }}</button>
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
            <div class="gq-fields"><div class="field" v-for="f in infoFields" :key="f.key"><label :for="'gq-' + f.key">{{ f.label }}</label><span class="help" v-if="f.help">{{ f.help }}</span>
              <textarea class="input gq-area" :id="'gq-' + f.key" :rows="f.help ? 5 : 3" :maxlength="max.info" :value="textOf(f.key)" :placeholder="hint(f.key)" @input="setText(f.key, $event.target.value)"></textarea></div></div>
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
            <h2>Wi-Fi password and parking</h2>
            <p class="help">Everyone who scans the code sees these in Stay info, without signing in. Same text in every language.</p>
            <div class="gq-fields"><div class="field" v-for="f in privateFields" :key="f.key"><label :for="'gq-' + f.key">{{ f.label }}</label>
              <input class="input" :id="'gq-' + f.key" autocomplete="off" :maxlength="max.priv" :value="privOf(f.key)" :placeholder="scope ? page.priv[f.key] || '' : ''" @input="setPriv(f.key, $event.target.value)"></div></div>
          </section>
        </template>

        <section class="card" v-else-if="tab === 'langs'">
          <h2>Languages guests can choose</h2>
          <p class="help">English is always on, because it fills any missing translation.</p>
          <ul class="gq-list"><li v-for="(name, l) in langs" :key="l"><label class="gq-check"><input type="checkbox" :checked="page.langs.includes(l)" :disabled="l === 'en'" @change="setLang(l, $event.target.checked)"><b>{{ name }}</b></label>
            <span class="pill" :class="translated(l) === infoFields.length ? 'green' : 'amber'">{{ translated(l) }} of {{ infoFields.length }} written</span></li></ul>
        </section>

        <template v-else-if="tab === 'contacts'">
        <div class="gq-pick one"><div class="field"><label>Save for</label><OptionPicker v-model="numbersFor" :options="[{ value: 'own', label: `Only ${property.name}` }, { value: 'all', label: 'All properties' }]" label="Save for" /></div></div>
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

        <ShopTab v-else-if="tab === 'shop'" :shop="shop" :property-id="propertyId" />
        <AdsTab v-else-if="tab === 'ads'" :ads="ads" :property-id="propertyId" :shop-closed="shopClosed(shop)" />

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
      <!-- Beside the page; on a phone it opens over the whole screen -->
      <aside class="gq-see card" :class="{ open: phoneOpen }" v-if="phoneOn" aria-label="What guests see" v-esc="() => showPhone(false)">
        <div class="gq-see-head">
          <button type="button" class="gq-ico gq-back" ref="back" title="Back to editing" aria-label="Back to editing" @click="showPhone(false)"><Icon name="back" /></button>
          <div><h2>What guests see</h2><p class="help" v-if="guestUrl && !previewReady">Opens when the hostel app answers.</p><p class="help" v-else-if="guestUrl">{{ dirty ? 'With your unsaved changes.' : 'What is live now.' }} My stay opens the tenant portal.</p></div>
          <button type="button" class="gq-ico" :disabled="!previewReady" title="Scan again" aria-label="Scan again" @click="again++"><Icon name="redo" /></button>
        </div>
        <div class="gq-phone"><div><iframe v-if="guestUrl" ref="phone" :src="guestUrl + '/preview'" title="What guests see" allow="autoplay; encrypted-media; fullscreen"></iframe><p v-else>The hostel app's address is not set yet.</p></div></div>
      </aside>
    </div>
    <MediaDialog v-if="dialog" :item="dialog.item" :type="dialog.type" :media="media" @close="dialog = null" @done="keepMedia" />
    <PrintDialog v-if="toPrint" :cards="toPrint" @close="toPrint = null" />
    <WifiDialog v-if="wifiOpen" :properties="properties" @close="wifiOpen = false" @saved="$event.includes(propertyId) && open(propertyId, unitId)" />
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
import WifiDialog from './WifiDialog.vue';
import ShopTab from './ShopTab.vue';
import AdsTab from './AdsTab.vue';
import { loadProperties, loadUnits, friendlyError } from '@/lib/finance-data.js';
import { askConfirm } from '@/lib/confirm.js';
import { toast } from '@/lib/toast.js';
import { GUEST_URL, guestCall, guestLink, isTestAddress, qrSvg, downloadPng } from '@/lib/guest-qr.js';
import { LANGS, INFO, PRIVATE, CONTACTS, MEDIA, CATS, catOf, MAX, blankPage, cleanPage, cleanMedia, cleanContacts, phoneDigits, contactsProblem, cleanShop, shopProblem, shopClosed, cleanAds, adsProblem } from '@/lib/guest-page.js';

const leaveMsg = { title: 'Leave without saving?', message: 'Your changes to this guest page will be lost.', confirmText: 'Leave', danger: true };
const TABS = [{ key: 'qr', label: 'QR code' }, { key: 'info', label: 'Property info', short: 'Info' }, { key: 'langs', label: 'Languages' }, { key: 'contacts', label: 'Contacts' }, { key: 'media', label: 'Songs and movies', short: 'Media' }, { key: 'shop', label: 'Shop' }, { key: 'ads', label: 'Ads' }];
// In pairs, as the two columns show them: the two with a help line stand side by side, so the boxes line up
const FIELDS = ['welcome', 'times', 'place', 'bus', 'wifi', 'rules'].map(k => INFO.find(f => f.key === k));
const same = p => JSON.stringify(cleanPage(p)), sameNumbers = c => JSON.stringify(cleanContacts(c)), sameShop = s => JSON.stringify(cleanShop(s)), sameAds = a => JSON.stringify(cleanAds(a));

export default {
  components: { PropertyPicker, OptionPicker, MediaDialog, PrintDialog, WifiDialog, ShopTab, AdsTab },
  data: () => ({ properties: [], units: [], propertyId: '', unitId: '', page: null, savedAs: '', tab: 'qr', scope: '', lang: 'en', loading: true, busy: '', error: '', again: 0, previewReady: false, guestUrl: GUEST_URL, dialog: null, find: '', ticked: [], toPrint: null, wifiOpen: false, phoneOpen: false, media: [], place: {}, mediaRev: 0, mediaSavedAs: '[]', numbers: cleanContacts(), numbersRev: 0, numbersSavedAs: sameNumbers(), numbersFor: 'own', shop: cleanShop(), shopRev: 0, shopSavedAs: sameShop(), ads: cleanAds(), adsRev: 0, adsSavedAs: sameAds(),
    tabs: TABS, langs: LANGS, infoFields: FIELDS, privateFields: PRIVATE, contacts: CONTACTS, mediaTypes: MEDIA, max: MAX, testAddress: isTestAddress() }),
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
    dirty() { return this.pageDirty || this.mediaDirty || this.numbersDirty || this.shopDirty || this.adsDirty; },
    shopDirty() { return !!this.page && sameShop(this.shop) !== this.shopSavedAs; },
    adsDirty() { return !!this.page && sameAds(this.ads) !== this.adsSavedAs; },
    // As text, so the watcher below fires only on a real change; null while no unit is open
    preview() { return this.page && this.unit ? JSON.stringify({ type: 'guest-preview', key: `${this.unitId}:${this.again}`, show: ['shop', 'ads'].includes(this.tab) ? this.tab : '', page: { ...cleanPage(this.page), media: cleanMedia(this.media), sharedContacts: cleanContacts(this.numbers), shop: cleanShop(this.shop), ads: cleanAds(this.ads) }, unitId: this.unitId, unit: this.unit.unitCode, property: this.property.name }) : null; }
  },
  watch: { preview() { this.sendPreview(); }, phoneOn(on) { if (!on) { this.previewReady = false; this.phoneOpen = false; } } },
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
    link: guestLink, shopClosed,
    fromPreview(e) { if (e.source === this.$refs.phone?.contentWindow && e.origin === new URL(GUEST_URL).origin && e.data?.type === 'guest-preview-ready') { this.previewReady = true; this.sendPreview(); } },
    // Only to the hostel app's own address: it holds the Wi-Fi password being typed
    sendPreview() { if (this.previewReady && this.preview) this.$refs.phone?.contentWindow.postMessage({ ...JSON.parse(this.preview), place: { ...this.place } }, new URL(GUEST_URL).origin); },
    warn(e) { if (this.dirty) { e.preventDefault(); e.returnValue = ''; } },
    async open(id, unitId = '') {
      this.loading = true; this.error = ''; this.propertyId = id; this.page = null; this.place = {}; this.units = []; this.scope = ''; this.lang = 'en'; this.find = ''; this.ticked = [];
      try {
        const [units, { page, shared, contacts, shop, ads, place }] = await Promise.all([loadUnits(id), guestCall('load', { propertyId: id })]);
        if (this.propertyId !== id) return;   // another property was picked meanwhile
        this.units = units; this.unitId = (units.find(u => u.id === unitId) || units[0])?.id || ''; this.takeMedia(shared); this.takeNumbers(contacts); this.takeShop(shop); this.takeAds(ads); this.place = place; this.take(page);
      } catch (e) { if (this.propertyId === id) this.error = friendlyError(e, 'open this guest page'); }
      if (this.propertyId === id) this.loading = false;
    },
    take(page) { this.page = { ...blankPage(), ...page }; this.savedAs = same(this.page); },
    takeMedia({ media, rev }) { this.media = media; this.mediaRev = rev; this.mediaSavedAs = JSON.stringify(media); },
    takeNumbers({ contacts, rev }) { this.numbers = contacts; this.numbersRev = rev; this.numbersSavedAs = sameNumbers(contacts); },
    takeShop({ shop, rev }) { this.shop = shop; this.shopRev = rev; this.shopSavedAs = sameShop(shop); },
    takeAds({ ads, rev }) { this.ads = ads; this.adsRev = rev; this.adsSavedAs = sameAds(ads); },
    async pickProperty(id) {
      if (id === this.propertyId || (this.dirty && !(await askConfirm(leaveMsg)))) return;
      await this.open(id);
    },
    async save() {
      for (const [who, list] of [['own', this.page.contacts], ['all', this.numbers]]) {
        const problem = contactsProblem(cleanContacts(list));
        if (problem) { this.tab = 'contacts'; this.numbersFor = who; toast.error(problem); return; }
      }
      for (const [tab, problem] of [['shop', this.shopDirty && shopProblem(cleanShop(this.shop))], ['ads', this.adsDirty && adsProblem(cleanAds(this.ads))]]) if (problem) { this.tab = tab; toast.error(problem); return; }
      this.busy = 'save'; this.error = '';
      try {
        if (this.pageDirty) await this.savePage();
        if (this.mediaDirty) await this.saveMedia();
        if (this.numbersDirty) await this.saveNumbers();
        if (this.shopDirty) await this.saveShop();
        if (this.adsDirty) await this.saveAds();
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
    async saveShop() {
      const sent = sameShop(this.shop), { shop } = await guestCall('saveShop', { propertyId: this.propertyId, rev: this.shopRev, shop: JSON.parse(sent) });
      if (sameShop(this.shop) === sent) this.takeShop(shop); else { this.shopRev = shop.rev; this.shopSavedAs = sent; }
    },
    async saveAds() {
      const sent = sameAds(this.ads), { ads } = await guestCall('saveAds', { propertyId: this.propertyId, rev: this.adsRev, ads: JSON.parse(sent) });
      if (sameAds(this.ads) === sent) this.takeAds(ads); else { this.adsRev = ads.rev; this.adsSavedAs = sent; }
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
    short(verb, list) { return list.length ? `${verb} ${list.length}` : verb; },
    async showPhone(on) { if (on === this.phoneOpen) return; this.phoneOpen = on; await this.$nextTick(); (on ? this.$refs.back : this.$refs.opener)?.focus({ preventScroll: true }); },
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
/* --k = how much the phone is shrunk (the guest page is always laid out at 390 x 844); --h = the height of the preview card */
.gq { --k: .69; --h: calc(844px * var(--k) + 12px + 3rem + 0.75rem + 2rem + 2px); }
.gq-head { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 30rem) auto auto; gap: 0.75rem; align-items: center; margin-bottom: 0.75rem; }
.gq-head .btn { height: 3rem; }
.gq-title { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0 0.75rem; }
.gq-title h1 { margin: 0; font-family: var(--font-display); font-size: 1.75rem; font-weight: 650; line-height: 1.2; letter-spacing: -.02em; }
.gq-bar { display: flex; gap: 0.5rem; }
.gq-bar .btn-primary { min-width: 6rem; }
.gq-open, .gq-short, .gq .gq-back { display: none; }
.gq .gq-tabs { gap: 1.5rem; margin: 0 0 1rem; }
.gq-tabs button { padding: 0.75rem 0; }
.gq-tabs button::after { left: 0; right: 0; }
/* The label sits inside the box, above the value */
.gq-pick { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.75rem; margin-bottom: 0.75rem; }
.gq-where { grid-template-columns: minmax(0, 5fr) minmax(0, 3fr); margin: 0; }
.gq-pick .field { position: relative; display: block; margin: 0; }
.gq-pick .field > label { position: absolute; z-index: 2; left: 0.8125rem; top: 0.4375rem; font-size: 0.6875rem; line-height: 1; color: var(--muted); pointer-events: none; }
.gq-pick :deep(.op) { display: block; width: 100%; max-width: none; }
.gq-pick :deep(.op-btn), .gq-pick :deep(.op-input) { width: 100%; max-width: none; height: 3rem; padding-left: 0.75rem; padding-top: 1.0625rem; font-size: 0.875rem; background-position: calc(100% - 15px) 22px, calc(100% - 11px) 22px; }
.gq-pick :deep(.op-val) { display: block; max-width: 100%; }
.gq-cols { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 1.25rem; align-items: start; }
.gq .card { padding: 1rem; }
.gq .card { margin-bottom: 0.75rem; }
.gq h2 { margin: 0 0 0.25rem; font-size: 1rem; }
.gq .card > .help { margin: 0 0 1rem; }
.gq-fields { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.375rem 0.75rem; }
/* Label, help and box share their rows with the field beside them, so the boxes line up when a help line wraps */
.gq-fields .field { margin: 0; padding-bottom: 0.5rem; grid-row: span 3; grid-template-rows: subgrid; }
.gq-fields .field > :last-child { grid-row: 3; }
/* The QR tab ends level with the preview: the unit list takes the space that is left and scrolls inside its card */
.gq-fit { display: flex; flex-direction: column; min-height: var(--h); }
.gq-fit > .gq-unit-card { flex: 1; display: flex; flex-direction: column; margin-bottom: 0; padding-bottom: 0; }
.gq-unit-card .gq-units { flex: 1 1 0; min-height: 13rem; overflow-y: auto; scrollbar-gutter: stable; margin-right: -1rem; padding-right: 0.5rem; }
/* 0.5rem of scroll bar + 0.5rem of padding = the card's own 1rem, so the rows end level with the buttons above them */
.gq-units::-webkit-scrollbar { width: 0.5rem; }
.gq-units::-webkit-scrollbar-thumb { border-radius: 0.25rem; background: var(--border); }
.gq-code { display: grid; grid-template: "fig name" 1fr "fig link" auto "fig do" auto "fig help" auto / 10.75rem minmax(0, 1fr); gap: 0 1.25rem; }
.gq-code figure { grid-area: fig; align-self: start; margin: 0; aspect-ratio: 1; display: grid; place-items: center; border: 1px solid var(--border); border-radius: 0.75rem; background: #fff; color: #6B7280; text-align: center; font-size: 0.8125rem; overflow: hidden; }
.gq-code figure :deep(svg) { width: 100%; height: auto; display: block; }
.gq-name { grid-area: name; min-width: 0; }
.gq-name h2 { display: flex; justify-content: space-between; align-items: flex-start; gap: 0.5rem; margin: 0; overflow-wrap: anywhere; }
.gq-name .pill { flex: none; min-width: 4.25rem; }
.gq-name p { margin: 0.125rem 0 0; font-size: 0.8125rem; color: var(--text-2); }
.gq-link { grid-area: link; display: flex; align-items: center; height: 2.5rem; margin-top: 0.5rem; padding-left: 0.75rem; border: 1px solid var(--border); border-radius: 0.5625rem; background: var(--head); min-width: 0; }
.gq-link span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 0.8125rem; color: var(--text-2); user-select: all; }
.gq-link .gq-ico { flex: none; color: var(--accent); }
.gq-do { grid-area: do; display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 0.5rem; margin-top: 0.75rem; }
.gq-do.one { grid-template-columns: minmax(0, 1fr); }
.gq-do .btn, .gq-three .btn { padding: 0 0.375rem; min-width: 0; font-size: 0.8125rem; }
.gq .gq-code > .help { grid-area: help; margin: 0.625rem 0 0; }
.gq-three { display: grid; grid-template-columns: repeat(3, 8rem); gap: 0.5rem; }
.gq .card-head { flex-wrap: wrap; gap: 0.5rem 1rem; margin-bottom: 0.25rem; }
.gq .card-head h2 { margin: 0; }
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
.gq-list.gq-units li { display: grid; grid-template-columns: minmax(0, 1fr) 4.25rem 2rem 4.5rem; gap: 0.5rem; }   /* the icon column stays empty without a code, so every row lines up */
.gq-units li { min-height: 3.25rem; padding: 0.375rem 0; }
.gq-list.gq-units .gq-all { grid-template-columns: minmax(0, 1fr); color: var(--text-2); }
.gq-units .pill { width: 100%; }
.gq-units .gq-ico { width: 2rem; }
.gq-units .btn { grid-column: -2; width: 100%; height: 2rem; padding: 0; }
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
.gq .gq-see { box-sizing: border-box; position: sticky; top: 4.75rem; height: var(--h); margin: 0; }
.gq-see-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 0.5rem; width: calc(390px * var(--k) + 12px); height: 3rem; margin-bottom: 0.75rem; }
.gq-see-head > div { flex: 1; min-width: 0; }
.gq-see-head h2, .gq-see-head p { margin: 0; line-height: 1.3; }
.gq-see-head .gq-ico { flex: none; background: var(--chip); }
.gq-phone { box-sizing: border-box; width: calc(390px * var(--k) + 12px); padding: 6px; border-radius: 1.875rem; background: #111820; }
.gq-phone > div { width: calc(390px * var(--k)); height: calc(844px * var(--k)); overflow: clip; border-radius: 1.5rem; background: #FAF6F3; }
.gq-phone iframe { display: block; width: 390px; height: 844px; border: 0; transform: scale(var(--k)); transform-origin: 0 0; }
.gq-phone p { margin: 0; padding: 45% 1.5rem; color: #1F1418; text-align: center; }
/* Laptop windows are not tall enough for the whole phone at full size */
@media (max-height: 760px) { .gq { --k: .6; } }
/* Half screen, tablet, and a small window beside the menu */
@media (max-width: 1279px) {
  .gq { --k: .63; }
  .gq-head { grid-template: "title paste bar" auto "where where where" auto / minmax(0, 1fr) auto auto; }
  .gq-title { grid-area: title; } .gq-paste { grid-area: paste; } .gq-bar { grid-area: bar; } .gq-where { grid-area: where; }
  .gq-head .btn { height: 2.75rem; }
  .gq-cols { gap: 1rem; }
  .gq-code { grid-template: "fig name" 1fr "fig link" auto "do do" auto "help help" auto / 7.75rem minmax(0, 1fr); gap: 0 0.875rem; }
  .gq-do { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .gq-fields, .gq-contact { grid-template-columns: minmax(0, 1fr); }
  .gq-fields .field, .gq-fields .field > :last-child { grid-row: auto; grid-template-rows: none; }
  .gq-unit-card .card-head { display: block; }
  .gq-three { grid-template-columns: repeat(3, minmax(0, 1fr)); margin-top: 0.625rem; }
}
/* Phone: the preview opens over the page, and See guest page and Save stay above the tab bar (AppShell, 58px, up to 600px wide) */
@media (max-width: 720px) {
  .content.gq { padding: 0.75rem 1rem 6rem; }
  .gq-head { grid-template: "title paste" auto "where where" auto / minmax(0, 1fr) auto; }
  .gq-title h1 { font-size: 1.625rem; }
  .gq-where { gap: 0.5rem; }
  .gq-bar { position: fixed; z-index: 24; left: 0; right: 0; bottom: 0; display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); padding: 0.625rem 1rem; background: var(--surface); border-top: 1px solid var(--border); box-shadow: 0 -4px 16px rgba(26, 29, 35, .05); }
  .gq-open { display: inline-flex; }
  .gq .gq-tabs { justify-content: space-between; gap: 0.5rem; scrollbar-width: none; }
  .gq-tabs button { font-size: 0.8125rem; }
  .gq-long, .gq-units .gq-ico { display: none; } .gq-short { display: inline; }
  .gq-cols { grid-template-columns: minmax(0, 1fr); }
  .gq-pick.one { grid-template-columns: minmax(0, 1fr); }
  .gq-code { grid-template-columns: 7rem minmax(0, 1fr); }
  .gq .gq-code > .help { display: none; }
  .gq-do .btn, .gq-three .btn { height: 2.75rem; }
  .gq-fit { min-height: 0; }
  .gq-unit-card .gq-units { flex: none; min-height: 0; overflow: visible; scrollbar-gutter: auto; margin-right: 0; padding-right: 0; }
  .gq-list.gq-units li { grid-template-columns: minmax(0, 1fr) 4.25rem 4.75rem; }
  .gq-units .btn { height: 2.5rem; min-height: 0; }
  .gq .gq-see { display: none; }
  .gq .gq-see.open { position: fixed; inset: 0; z-index: 60; display: flex; flex-direction: column; height: auto; padding: 0; border: 0; border-radius: 0; background: #111820; }
  .gq-see.open .gq-see-head { box-sizing: border-box; flex: none; align-items: center; width: 100%; height: 3.75rem; margin: 0; padding: 0 0.75rem; text-align: center; background: var(--surface); border-bottom: 1px solid var(--border); }
  .gq-see.open .gq-ico { width: 2.75rem; height: 2.75rem; background: none; }
  .gq .gq-back { display: inline-grid; }
  .gq-see.open .gq-phone { flex: 1; min-height: 0; width: 100%; max-width: 30rem; margin: 0 auto; padding: 0; border-radius: 0; }
  .gq-see.open .gq-phone > div { width: 100%; height: 100%; border-radius: 0; }
  .gq-see.open .gq-phone iframe { width: 100%; height: 100%; transform: none; }
}
@media (max-width: 720px) { .gq-list .gq-link-row { gap: 0.5rem; } .gq-list .gq-link-row > img { width: 3.5rem; height: 2rem; } }
@media (prefers-reduced-motion: reduce) { .gq-pop, .gq .loaded-in > * { animation: none; } .gq-row-move, .gq-row-enter-active, .gq-row-leave-active { transition: none; } }
</style>

<style>
/* Outside this page's own tags: the tab bar is gone while typing, so the buttons move down with it; no scrolling behind the open preview */
@media (max-width: 600px) {
  .gq .gq-bar { bottom: calc(58px + env(safe-area-inset-bottom, 0px)); }
  body:has(input:focus, textarea:focus, select:focus) .gq .gq-bar { bottom: 0; }
  html:has(.gq-bar) .toasts { bottom: calc(140px + env(safe-area-inset-bottom, 0px)); }
}
@media (max-width: 720px) { html:has(.gq-see.open) { overflow: hidden; } }
</style>
