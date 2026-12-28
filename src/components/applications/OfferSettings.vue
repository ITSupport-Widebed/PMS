<template>
  <section class="card os">
    <h3>Offer email</h3>
    <p class="help">Sent from hr@widebed.com with the offer letter attached, when HR offers an applicant the job.</p>
    <div class="notice error" v-if="err" role="alert">{{ err }}</div>
    <div class="loading-bar" v-if="loading" role="status" aria-label="Loading"></div>
    <div class="os-grid" v-else>
      <div>
        <div class="os-two">
          <div class="field"><label for="os-badge">Header badge</label><input id="os-badge" class="input" v-model="d.badge" :maxlength="offerLimits.badge"></div>
          <div class="field"><label for="os-title">Header title</label><input id="os-title" class="input" v-model="d.title" :maxlength="offerLimits.title"></div>
        </div>
        <div class="field"><label for="os-subject">Subject</label><input id="os-subject" class="input" v-model="d.subject" :maxlength="limits.subject"></div>
        <div class="field">
          <label for="os-body">Message</label>
          <textarea id="os-body" ref="body" class="input os-body" v-model="d.body" :maxlength="limits.body" rows="12"></textarea>
          <div class="os-chips">
            <button type="button" class="os-chip" v-for="p in placeholders" :key="p[0]" :title="p[1]" @click="insert(p[0])">{{ p[0] }}</button>
          </div>
          <span class="help">{{ `${d.body.length} of ${limits.body} characters. The signature card is the same one as the rejection email.` }}</span>
        </div>
        <div class="os-acts">
          <button class="btn" type="button" :disabled="saving" @click="reset">Use the standard message</button>
          <span class="os-grow"></span>
          <span class="help" v-if="saved && !dirty">Saved</span>
          <button class="btn btn-primary" type="button" :disabled="!dirty || saving" @click="save">{{ saving ? 'Saving…' : 'Save' }}</button>
        </div>
      </div>
      <div>
        <div class="os-cap">What the applicant sees</div>
        <div class="os-mail">
          <div class="os-sub">{{ preview.subject }}</div>
          <MailPreview :html="html" />
        </div>
        <p class="help">Shown with a sample name, position and dates.</p>
      </div>
    </div>
  </section>
</template>

<script>
// HR > Applications > Email messages > Offer email (28 Dec 2026). Saved in applicationSettings/offerEmail (rules Draft 1.91).
import MailPreview from '@/components/MailPreview.vue';
import { loadOfferSettings, saveOfferSettings } from '@/pages/HR/applications.js';
import { DEFAULT_OFFER, MAIL_LIMITS, OFFER_LIMITS, OFFER_PLACEHOLDERS, offerMail, mailHtml, signatureParts } from '@/lib/application-email.js';
import { friendlyError } from '@/lib/finance-data.js';
import { askConfirm } from '@/lib/confirm.js';
import { toast } from '@/lib/toast.js';
import { useSession } from '@/stores/session.js';

const me = useSession();
const SAMPLE = { name: 'Ahmad bin Abdullah', position: 'Site Supervisor' };
const DATES = { startDate: '2027-02-01', replyBy: '2027-01-08' };
const clean = d => ({ badge: d.badge.trim(), title: d.title.trim(), subject: d.subject.trim(), body: d.body.trim() });

export default {
  components: { MailPreview },
  props: { design: { type: String, default: '' }, signature: { type: String, default: '' } },
  data() { return { loading: true, err: '', saving: false, saved: false, d: { ...DEFAULT_OFFER }, snap: '', limits: MAIL_LIMITS, offerLimits: OFFER_LIMITS, placeholders: OFFER_PLACEHOLDERS }; },
  computed: {
    dirty() { return !this.loading && JSON.stringify(this.d) !== this.snap; },
    preview() { return offerMail(this.d, SAMPLE, DATES); },
    html() {
      const card = signatureParts(this.signature) ? this.signature : '';
      return mailHtml(this.preview.text, { design: this.design, who: SAMPLE, withCard: !!card, offer: { ...this.preview, ...DATES } }).replace('cid:card', card);
    }
  },
  async mounted() {
    let s = null;
    try { s = await loadOfferSettings(); } catch (e) { this.err = friendlyError(e, 'load the offer email'); }
    this.set({ badge: s?.badge || DEFAULT_OFFER.badge, title: s?.title || DEFAULT_OFFER.title, subject: s?.subject || DEFAULT_OFFER.subject, body: s?.body || DEFAULT_OFFER.body });
    this.loading = false;
  },
  methods: {
    set(d) { this.d = { ...d }; this.snap = JSON.stringify(this.d); },
    insert(tag) {
      const el = this.$refs.body, a = el.selectionStart ?? this.d.body.length, z = el.selectionEnd ?? a;
      this.d.body = this.d.body.slice(0, a) + tag + this.d.body.slice(z);
      this.$nextTick(() => { el.focus(); el.setSelectionRange(a + tag.length, a + tag.length); });
    },
    async reset() {
      if (!await askConfirm({ title: 'Use the standard message?', message: 'The header, subject and message go back to the standard wording. Nothing is saved until you press Save.', confirmText: 'Use it' })) return;
      this.d = { ...DEFAULT_OFFER };
    },
    async save() {
      this.err = '';
      const data = clean(this.d);
      if (Object.values(data).some(v => !v)) { this.err = 'The header, subject and message cannot be empty.'; return; }
      this.saving = true;
      try { await saveOfferSettings(me, data); this.set(data); this.saved = true; toast.ok('Offer email saved'); }
      catch (e) { this.err = friendlyError(e, 'save the offer email'); }
      this.saving = false;
    }
  }
};
</script>

<style scoped>
.os { margin-bottom: 1rem; }
.os h3 { margin: 0 0 0.25rem; font-size: 1rem; }
.os > p { margin: 0 0 1rem; }
.os-grid { display: grid; grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr); gap: 1.5rem; align-items: start; }
.os-two { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.75rem; }
.os-body { width: 100%; line-height: 1.55; padding-top: 0.625rem; resize: vertical; min-height: 14rem; }
.os-chips { display: flex; gap: 0.375rem; flex-wrap: wrap; margin: 0.5rem 0 0.25rem; }
.os-chip { border: 1px solid var(--border); background: var(--surface); border-radius: 999px; padding: 0.25rem 0.75rem; font: inherit; font-size: 0.8125rem; font-weight: 600; color: var(--accent); cursor: pointer; }
.os-chip:hover { background: var(--accent-soft); border-color: var(--accent); }
.os-acts { display: flex; gap: 0.5rem; align-items: center; margin-top: 0.75rem; }
.os-grow { flex: 1; }
.os-cap { font-size: 0.6875rem; font-weight: 700; letter-spacing: 0.05em; text-transform: uppercase; color: var(--muted); margin-bottom: 0.5rem; }
.os-mail { border: 1px solid var(--border); border-radius: 0.875rem; background: var(--surface); overflow: hidden; }
.os-sub { padding: 0.75rem 0.875rem 0.25rem; font-weight: 700; font-size: 0.9375rem; overflow-wrap: anywhere; }
@media (max-width: 900px) { .os-grid { grid-template-columns: minmax(0, 1fr); } }
</style>
