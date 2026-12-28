<template>
  <div class="ap-card oc">
    <h3>Offer letter</h3>
    <p class="help" v-if="!latest">No offer letter yet.</p>
    <template v-else>
      <div class="oc-file" :class="{ cur: earlier.length }">
        <span class="oc-tag">PDF</span>
        <div><b>{{ latest.file.name }}</b><small>{{ line(latest) }}</small><small>{{ `Start ${offerDay(latest.startDate)} · reply by ${offerDay(latest.replyBy)}` }}</small></div>
        <span class="pill green" v-if="earlier.length">Current</span>
      </div>
      <div class="oc-links">
        <button type="button" class="editlink" @click="$emit('view', latest.file)">Open</button>
        <button type="button" class="editlink" v-if="latest.sentAt" @click="shown = latest">View sent email</button>
        <button type="button" class="editlink" v-else-if="canSend" :disabled="busy" @click="send">{{ busy ? 'Sending…' : 'Send email' }}</button>
      </div>
      <div class="notice error" v-if="err" role="alert">{{ err }}</div>
      <div class="oc-earlier" v-if="earlier.length">
        <button type="button" class="oc-fold" :aria-expanded="String(open)" @click="open = !open">{{ `Earlier (${earlier.length}) ${open ? '▴' : '▾'}` }}</button>
        <template v-if="open">
          <div class="oc-file" v-for="o in earlier" :key="o.id">
            <div><b>{{ o.file.name }}</b><small>{{ line(o) }}</small></div>
            <button type="button" class="editlink" @click="$emit('view', o.file)">Open</button>
            <button type="button" class="editlink" v-if="o.sentAt" @click="shown = o">Email</button>
          </div>
        </template>
      </div>
    </template>
    <button type="button" class="btn btn-sm oc-new" v-if="app.status !== 'rejected'" @click="$emit('offer')">{{ latest ? 'Send revised offer' : 'Send offer' }}</button>

    <div class="modal-back" v-if="shown" @click.self="shown = null" v-esc="() => (shown = null)">
      <div class="modal oc-sent" role="dialog" aria-label="Sent email">
        <h2>Sent email</h2>
        <div class="oc-letter">
          <dl>
            <dt>From</dt><dd>hr@widebed.com</dd>
            <dt>To</dt><dd>{{ app.email }}</dd>
            <dt>Subject</dt><dd><b>{{ shown.email.subject }}</b></dd>
            <dt>Attached</dt><dd><button type="button" class="editlink" @click="$emit('view', shown.file)">{{ shown.file.name }}</button></dd>
          </dl>
          <p>{{ shown.email.text }}</p>
        </div>
        <div class="modal-foot"><button type="button" class="btn" @click="shown = null">Close</button></div>
      </div>
    </div>
  </div>
</template>

<script>
// The offer letter on an application (28 Dec 2026): the latest one, earlier ones folded, and what was emailed.
import { sendOfferEmail } from '@/pages/HR/applications.js';
import { offerDay, validEmail } from '@/lib/application-email.js';
import { askConfirm } from '@/lib/confirm.js';
import { toast } from '@/lib/toast.js';

const day = t => (t?.toDate ? t.toDate().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '');

export default {
  props: { app: { type: Object, required: true } },
  emits: ['view', 'offer'],
  data() { return { open: false, shown: null, busy: false, err: '' }; },
  computed: {
    latest() { const o = this.app.offers || []; return o[o.length - 1] || null; },
    earlier() { return (this.app.offers || []).slice(0, -1).reverse(); },
    canSend() { return this.app.status !== 'rejected' && validEmail(this.app.email); }
  },
  watch: { 'app.id'() { this.open = false; this.shown = null; this.err = ''; } },
  methods: {
    offerDay,
    line(o) { return o.sentAt ? `Sent ${day(o.sentAt)} by ${o.byName || 'someone'}` : `Saved ${day(o.at)} by ${o.byName || 'someone'} · not emailed`; },
    async send() {
      const app = this.app, offer = this.latest;
      if (!await askConfirm({ title: 'Send the offer email?', message: `${offer.file.name} goes to ${app.email} from hr@widebed.com.`, confirmText: 'Send' })) return;
      this.busy = true; this.err = '';
      try {
        const out = await sendOfferEmail(app.id, offer.id);
        if (out.sent) toast.ok('Offer emailed'); else this.err = out.error;
      } catch (e) { this.err = e.message; }
      this.busy = false;
    }
  }
};
</script>

<style scoped>
.oc h3 { margin-bottom: 0.625rem; }
.oc-file { display: flex; align-items: center; gap: 0.625rem; border: 1px solid var(--border); border-radius: 0.75rem; padding: 0.625rem 0.75rem; margin-top: 0.5rem; }
.oc-file.cur { border-color: var(--accent); }
.oc-file > div { display: grid; flex: 1; min-width: 0; overflow-wrap: anywhere; }
.oc-file small { color: var(--muted); font-size: 0.75rem; }
.oc-tag { background: var(--accent-soft); color: var(--accent); font-weight: 700; font-size: 0.6875rem; border-radius: 0.5rem; padding: 0.625rem 0.5rem; }
.oc-links { display: flex; gap: 0.875rem; margin: 0.625rem 0; }
.oc-earlier { border-top: 1px solid var(--border); padding-top: 0.5rem; margin-bottom: 0.625rem; }
.oc-fold { border: 0; background: transparent; padding: 0; font: inherit; font-size: 0.8125rem; font-weight: 700; color: inherit; cursor: pointer; }
.oc-new { margin-top: 0.375rem; }
.oc-sent { max-width: 37.5rem; }
.oc-letter { border: 1px solid var(--border); border-radius: 0.75rem; overflow-wrap: anywhere; }
.oc-letter dl { display: grid; grid-template-columns: 4.5rem minmax(0, 1fr); gap: 0.25rem 0.5rem; margin: 0; padding: 0.75rem 1rem; border-bottom: 1px solid var(--border); font-size: 0.8125rem; }
.oc-letter dt { color: var(--muted); }
.oc-letter dd { margin: 0; }
.oc-letter p { margin: 0; padding: 1rem; white-space: pre-wrap; font-size: 0.875rem; line-height: 1.6; }
</style>
