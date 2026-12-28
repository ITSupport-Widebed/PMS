<template>
  <div class="modal-back of-back" ref="back" @click.self="close" v-esc="close">
    <div class="modal of" :class="{ wide: step > 1 }" role="dialog" aria-label="Make an offer">
      <div class="of-head">
        <h2>{{ step === 3 ? 'Email not sent' : step === 2 ? 'Email the applicant' : revised ? 'Send a revised offer' : 'Make an offer' }}</h2>
        <p class="help" v-if="step === 3">{{ `The offer is saved on ${app.ref} · ${app.name || app.ref}` }}</p>
        <p class="help" v-else-if="step === 2">{{ `Step 2 of 2 · ${app.name || app.ref}` }}</p>
        <p class="help" v-else>{{ canEmail ? 'Step 1 of 2 · The offer' : 'The offer' }}</p>
        <div class="of-steps" v-if="canEmail && step < 3" aria-hidden="true"><i class="on"></i><i :class="{ on: step > 1 }"></i></div>
      </div>

      <div class="of-form" v-if="step === 1">
        <div class="of-who">
          <span class="of-av" aria-hidden="true">{{ initials }}</span>
          <div><b>{{ app.name || app.ref }}</b><small>{{ [app.ref, app.position, stage].filter(Boolean).join(' · ') }}</small></div>
        </div>
        <div class="field">
          <label class="req" for="of-file">{{ `Offer letter (PDF, ${maxMb} MB at most)` }}</label>
          <input id="of-file" ref="file" type="file" accept="application/pdf,.pdf" hidden @change="pick">
          <div class="of-file" v-if="file">
            <span class="of-tag">PDF</span>
            <div><b>{{ file.name }}</b><small>{{ uploading ? 'Uploading…' : size }}</small></div>
            <button type="button" class="editlink" @click="$emit('preview', file)">View</button>
            <button type="button" class="editlink" :disabled="uploading" @click="$refs.file.click()">Replace</button>
          </div>
          <button type="button" class="of-drop" v-else @click="$refs.file.click()" @dragover.prevent @drop.prevent="drop">Choose the PDF, or drop it here</button>
        </div>
        <div class="of-two">
          <div class="field"><label class="req">Start date</label><DateInput v-model="startDate" aria-label="Start date" required /></div>
          <div class="field"><label class="req">Reply by</label><DateInput v-model="replyBy" aria-label="Reply by" required /></div>
        </div>
        <p class="help" v-if="!canEmail">This applicant gave no email address, so no email can be sent. The letter is still saved.</p>
      </div>

      <div class="notice error of-err" v-if="step === 3" role="alert">{{ err }}</div>

      <div class="of-mail" v-if="step > 1">
        <div class="of-bar">
          <button type="button" class="btn btn-sm" v-if="!edit" :disabled="busy" @click="startEdit">Edit for this applicant</button>
          <button type="button" class="btn btn-sm" v-else :disabled="busy" @click="reset">Reset to template</button>
          <span class="of-only" v-if="edit">Only for this applicant</span>
          <router-link v-else to="/HR/applications/email?tab=offer">Edit the template</router-link>
        </div>
        <template v-if="edit">
          <div class="field"><label for="of-subject">Subject</label><input id="of-subject" class="input" v-model="subject" :maxlength="limits.subject" :disabled="busy"></div>
          <div class="field"><label for="of-body">Message</label><textarea id="of-body" class="input of-text" v-model="body" :maxlength="limits.body" :disabled="busy"></textarea></div>
          <p class="help" v-if="card">The signature card is added below the message.</p>
        </template>
        <div class="of-letter" v-else>
          <dl>
            <dt>From</dt><dd>hr@widebed.com</dd>
            <dt>To</dt><dd>{{ app.email }}</dd>
            <dt>Subject</dt><dd><b>{{ mail.subject }}</b></dd>
            <dt>Attached</dt><dd>{{ file && file.name }}</dd>
          </dl>
          <MailPreview :html="html" />
        </div>
      </div>

      <div class="notice error of-err" v-if="err && step < 3" role="alert">{{ err }}</div>

      <div class="modal-foot" v-if="step === 1">
        <button type="button" class="btn" :disabled="busy" @click="close">Cancel</button>
        <button type="button" class="btn btn-primary" :disabled="uploading || busy" @click="next">{{ canEmail ? 'Next: email' : busy ? 'Saving…' : revised ? 'Save' : 'Mark as offered' }}</button>
      </div>
      <div class="modal-foot" v-else-if="step === 2">
        <button type="button" class="btn of-backbtn" :disabled="busy" @click="go(1)">Back</button>
        <button type="button" class="btn" :disabled="busy" @click="save(false)">{{ revised ? 'Save without email' : 'Mark offered without email' }}</button>
        <button type="button" class="btn btn-primary" :disabled="busy" @click="save(true)">{{ busy ? 'Working…' : revised ? 'Save and send' : 'Mark offered and send' }}</button>
      </div>
      <div class="modal-foot" v-else>
        <button type="button" class="btn" :disabled="busy" @click="$emit('close')">Close</button>
        <button type="button" class="btn btn-primary" :disabled="busy" @click="again">{{ busy ? 'Sending…' : 'Try sending again' }}</button>
      </div>
    </div>
  </div>
</template>

<script>
// Make an offer (28 Dec 2026): the letter and two dates, then the email. Nothing changes on the application before the last
// button (the PDF is already in HR's Drive by then). The server saves and sends: api/apply.js, actions offer and offerSend.
import DateInput from '@/components/DateInput.vue';
import MailPreview from '@/components/MailPreview.vue';
import { uploadOfferLetter, makeOffer, sendOfferEmail } from '@/pages/HR/applications.js';
import { MAIL_LIMITS, OFFER_MB, offerMail, mailHtml, signatureParts, validEmail } from '@/lib/application-email.js';
import { askConfirm } from '@/lib/confirm.js';
import { toast } from '@/lib/toast.js';

export default {
  components: { DateInput, MailPreview },
  props: {
    app: { type: Object, required: true }, stage: { type: String, default: '' }, settings: { type: Object, default: null },
    signature: { type: String, default: '' }, design: { type: String, default: '' }
  },
  emits: ['close', 'preview'],
  data() { return { step: 1, file: null, fileId: '', uploading: false, startDate: '', replyBy: '', edit: false, subject: '', body: '', busy: false, err: '', offerId: '', limits: MAIL_LIMITS, maxMb: OFFER_MB }; },
  computed: {
    revised() { return !!(this.app.offers || []).length && this.step !== 3; },
    canEmail() { return validEmail(this.app.email); },
    initials() { return String(this.app.name || this.app.ref || '').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase(); },
    size() { const n = this.file?.size || 0; return n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`; },
    mail() { return offerMail(this.settings, this.app, { startDate: this.startDate, replyBy: this.replyBy }); },
    card() { return signatureParts(this.signature) ? this.signature : ''; },
    html() {
      const offer = { ...this.mail, startDate: this.startDate, replyBy: this.replyBy };
      return mailHtml(this.mail.text, { design: this.design, who: this.app, withCard: !!this.card, offer }).replace('cid:card', this.card);
    }
  },
  methods: {
    drop(e) { this.take(e.dataTransfer.files[0]); },
    pick(e) { const f = e.target.files[0]; e.target.value = ''; this.take(f); },
    async take(file) {
      if (!file || this.uploading) return;
      this.err = '';
      if (!/\.pdf$/i.test(file.name)) { this.err = 'The offer letter must be a PDF.'; return; }
      if (file.size > OFFER_MB * 1048576 || !file.size) { this.err = `The offer letter must be ${OFFER_MB} MB or less.`; return; }
      this.file = file; this.fileId = ''; this.uploading = true;
      try { const saved = await uploadOfferLetter(this.app.id, file); if (this.file === file) this.fileId = saved.id; }
      catch (e) { this.file = null; this.err = e.message; }
      this.uploading = false;
    },
    problem() {
      if (!this.fileId) return 'Add the offer letter.';
      if (!this.startDate) return 'Pick the start date.';
      return this.replyBy ? '' : 'Pick the reply-by date.';
    },
    go(step) { this.step = step; this.err = ''; this.$nextTick(() => { if (this.$refs.back) this.$refs.back.scrollTop = 0; }); },
    next() {
      if ((this.err = this.problem())) return;
      return this.canEmail ? this.go(2) : this.save(false);
    },
    startEdit() { this.subject = this.mail.subject; this.body = this.mail.text; this.edit = true; },
    edited() { return this.edit && (this.subject !== this.mail.subject || this.body !== this.mail.text); },
    async reset() {
      if (this.edited() && !await askConfirm({ title: 'Go back to the template?', message: 'Your changes to this email are dropped.', confirmText: 'Reset', danger: true })) return;
      this.edit = false;
    },
    typed() { return this.edit ? { subject: this.subject.trim(), text: this.body.trim() } : undefined; },
    async save(send) {
      if (this.busy || (this.err = this.problem())) return;
      const m = send ? this.typed() : undefined;
      if (m && (!m.subject || !m.text)) { this.err = 'The email needs a subject and a message.'; return; }
      this.busy = true;
      try {
        const out = await makeOffer(this.app.id, { fileId: this.fileId, startDate: this.startDate, replyBy: this.replyBy, send, ...m });
        this.offerId = out.offerId;
        if (send && !out.sent) { this.step = 3; this.err = out.error; }
        else { toast.ok(send ? 'Offer saved and emailed' : 'Offer saved'); this.$emit('close'); }
      } catch (e) { this.err = e.message; }
      this.busy = false;
    },
    async again() {
      const m = this.typed();
      if (this.busy || (m && (!m.subject || !m.text))) return;
      this.busy = true;
      try {
        const out = await sendOfferEmail(this.app.id, this.offerId, m);
        if (out.sent) { toast.ok('Offer emailed'); this.$emit('close'); } else this.err = out.error;
      } catch (e) { this.err = e.message; }
      this.busy = false;
    },
    async close() {
      if (this.busy) return;
      if (this.step < 3 && (this.file || this.startDate || this.replyBy) && !await askConfirm({ title: 'Discard this offer?', message: 'Nothing is saved on the application.', confirmText: 'Discard', danger: true })) return;
      this.$emit('close');
    }
  }
};
</script>

<style scoped>
.modal.of { width: min(27.5rem, 100%); max-width: 27.5rem; }
.modal.of.wide { width: min(37.5rem, 100%); max-width: 37.5rem; }
.of-head h2 { margin: 0; }
.of-head .help { margin: 0.25rem 0 0; }
.of-steps { display: flex; gap: 0.375rem; margin-top: 0.75rem; }
.of-steps i { flex: 1; height: 0.25rem; border-radius: 99px; background: var(--border); }
.of-steps i.on { background: var(--accent); }
.of-form { display: flex; flex-direction: column; gap: 1rem; min-width: 0; margin-top: 1rem; }
.of-form .field, .of-form .help { margin: 0; }
.of-who { display: flex; align-items: center; gap: 0.75rem; padding: 0.75rem; border-radius: 0.75rem; background: var(--bg); }
.of-who > div { display: grid; min-width: 0; overflow-wrap: anywhere; }
.of-who small, .of-file small { color: var(--muted); font-size: 0.75rem; }
.of-av { flex: none; width: 2.5rem; height: 2.5rem; border-radius: 50%; display: grid; place-items: center; background: var(--accent-soft); color: var(--accent); font-weight: 700; font-size: 0.875rem; }
.of-file { display: flex; align-items: center; gap: 0.75rem; border: 1px solid var(--border); border-radius: 0.75rem; padding: 0.625rem 0.875rem; }
.of-file > div { display: grid; flex: 1; min-width: 0; overflow-wrap: anywhere; }
.of-tag { background: var(--accent-soft); color: var(--accent); font-weight: 700; font-size: 0.6875rem; border-radius: 0.5rem; padding: 0.625rem 0.5rem; }
.of-drop { width: 100%; border: 2px dashed var(--border); border-radius: 0.75rem; background: transparent; padding: 1.25rem; font: inherit; color: var(--muted); cursor: pointer; }
.of-drop:hover, .of-drop:focus-visible { border-color: var(--accent); background: var(--accent-soft); }
.of-two { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.75rem; }
.of-mail { min-width: 0; margin-top: 1rem; padding: 0.875rem; border-radius: 0.75rem; background: var(--bg); }
.of-bar { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.5rem; font-size: 0.8125rem; font-weight: 600; }
.of-only { color: var(--muted); font-weight: 400; }
.of-mail .field { margin: 0.625rem 0 0; }
.of-mail .field .input { width: 100%; }
.of-mail .help { margin: 0.5rem 0 0; }
.of-text { height: 18rem; padding-top: 0.5rem; line-height: 1.55; resize: vertical; }
.of-letter { margin-top: 0.625rem; background: var(--surface); border: 1px solid var(--border); border-radius: 0.75rem; overflow-wrap: anywhere; }
.of-letter dl { display: grid; grid-template-columns: 4.5rem minmax(0, 1fr); gap: 0.25rem 0.5rem; margin: 0; padding: 0.75rem 1rem; border-bottom: 1px solid var(--border); font-size: 0.8125rem; }
.of-letter dt { color: var(--muted); }
.of-letter dd { margin: 0; }
.of-err { margin: 0.75rem 0 0; }
.modal-foot { flex-wrap: wrap; }
.of-backbtn { margin-right: auto; }
@media (min-width: 601px) {
  /* as the Reject popup: a long message scrolls and the buttons stay in view */
  .of-back { padding-bottom: 0; }
  .modal.of { padding: 0; margin-bottom: 1rem; }
  .of-head { padding: 1.25rem 1.5rem 1rem; border-bottom: 1px solid var(--border); }
  .of-form { padding: 1.25rem 1.5rem; margin: 0; }
  .of-mail { padding: 1rem 1.5rem 1.25rem; margin: 0; border-radius: 0; }
  .of-err { margin: 0.75rem 1.5rem 0; }
  .modal-foot { position: sticky; bottom: 0; margin: 0; padding: 0.875rem 1.5rem; background: var(--surface); border-top: 1px solid var(--border); border-radius: 0 0 0.875rem 0.875rem; }
}
</style>
