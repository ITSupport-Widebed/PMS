<template>
  <div class="tpb">
    <!-- 2 Dec 2026 (Khairul): Tenant portal (PMS-Assist). The password is made and kept (as a hash) by the Owner Portal server;
         it is shown here right after Reset password, until the page is refreshed or the person signs out.
         2 Dec 2026 (redesign): a status card (state + Reset), three tiles, then the new password panel with the message to send.
         29 Dec 2026: the panel no longer hides (another tab, closing the booking, a refresh), a reset shows it loading, and the
         email status is the server's real answer: a reset already emails the tenant. -->
    <div class="loading-bar" v-show="loading || busy"></div>
    <div class="notice error" v-if="error">{{ error }}</div>

    <!-- Loading -->
    <div class="tpb-card" v-if="loading && !st" aria-hidden="true">
      <div class="tpb-head"><span class="sk" style="width: 40%; height: 16px"></span></div>
      <div class="tpb-tiles"><div class="tpb-tile" v-for="n in 4" :key="n"><span class="sk" style="width: 50%; height: 10px"></span><span class="sk" style="width: 70%; height: 14px; margin-top: 8px"></span></div></div>
    </div>

    <template v-if="st">
      <section class="tpb-card">
        <div class="tpb-head">
          <div class="tpb-state">
            <span class="tpb-dot" :class="stateKey" aria-hidden="true"></span>
            <div>
              <b>{{ stateTitle }}</b>
              <div class="tpb-soft">{{ stateSub }}</div>
            </div>
          </div>
          <button type="button" class="btn" :class="{ 'btn-primary': !st.issued }" v-if="st.canReset" :disabled="busy || emailSending || cancelled || !booking.bookingNo" @click="reset">
            {{ busy ? 'Making…' : st.issued ? 'Reset password' : 'Make password' }}</button>
        </div>

        <div class="tpb-tiles">
          <div class="tpb-tile">
            <span>Login id</span>
            <div class="tpb-val"><b class="tpb-mono">{{ booking.bookingNo || '—' }}</b>
              <button type="button" class="tpb-copy" v-if="booking.bookingNo" @click="copyText(booking.bookingNo, 'Booking no. copied')" aria-label="Copy the booking no." title="Copy">
                <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg></button></div>
            <small>The booking no.</small>
          </div>
          <div class="tpb-tile">
            <span>Password</span>
            <b>{{ busy ? 'Making…' : st.issued ? (st.issuedAt ? when(st.issuedAt) : 'Sent') : 'Not made yet' }}</b>
            <small v-if="busy">Please wait</small>
            <small v-else-if="st.issued && st.issuedBy">By {{ st.issuedBy }}</small>
            <small v-else-if="!st.issued">Sent by the check-in email, a few days before</small>
          </div>
          <div class="tpb-tile">
            <span>Can sign in</span>
            <b>{{ st.loginFrom ? dmy(st.loginFrom) : 'No dates' }}</b>
            <small v-if="st.loginFrom">to {{ dmy(st.loginUntil) }}</small>
          </div>
          <div class="tpb-tile" :class="{ 'tpb-tile-sent': !mailBusy && st.loginEmailSent, 'tpb-tile-bad': !mailBusy && mailError }">
            <span>Login email</span>
            <template v-if="mailBusy"><b>Sending…</b><small>To the tenant</small></template>
            <template v-else-if="st.loginEmailSent">
              <b class="tpb-sent">
                <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>
                Sent</b>
              <small v-if="when(st.loginEmailSentAt)">{{ when(st.loginEmailSentAt) }}</small>
            </template>
            <template v-else-if="mailError"><b class="tpb-bad">Not sent</b><small>{{ mailError }}</small></template>
            <template v-else><b>Not sent yet</b><small>By the check-in email, or when you {{ st.issued ? 'reset' : 'make' }} the password</small></template>
          </div>
        </div>

        <p class="tpb-note" v-if="!st.canReset">Only Directors and Operations (for their own properties) can reset tenant passwords.</p>
      </section>

      <!-- Making it: the panel's shape, so nothing jumps when the password arrives -->
      <section class="tpb-new tpb-quiet" v-if="busy" aria-busy="true">
        <div class="tpb-new-top">
          <div role="status">
            <div class="tpb-new-label">Making a new password…</div>
            <div class="tpb-soft">Emailing it to the tenant too. This takes a few seconds.</div>
          </div>
          <span class="sk" style="width: 176px; height: 44px"></span>
        </div>
        <div class="tpb-msg-label">Message to the tenant</div>
        <div class="tpb-msg tpb-msg-sk" aria-hidden="true"><span class="sk" v-for="w in [38, 46, 16, 20, 34]" :key="w" :style="{ width: w + '%', height: '11px' }"></span></div>
        <div class="tpb-acts" aria-hidden="true"><span class="sk" style="width: 164px; height: 38px"></span><span class="sk" style="width: 134px; height: 38px"></span></div>
      </section>

      <!-- The login to send: with the password when it was made in this tab, without it after a refresh -->
      <section class="tpb-new" :class="{ 'tpb-quiet': !made }" v-else-if="showSend">
        <div class="tpb-new-top">
          <div>
            <div class="tpb-new-label">{{ made ? 'New password' : 'Send the login' }}</div>
            <div class="tpb-soft">{{ made ? 'Stays here until you refresh the page or sign out.' : 'The password can no longer be shown. To send a new one, use Reset password.' }}</div>
          </div>
          <div class="tpb-pwbox" v-if="made">
            <!-- 30 Dec 2026: hidden until Show is clicked (here and in the message); Copy and WhatsApp always use the real one -->
            <b class="tpb-code" v-if="showPw">{{ made.password }}</b>
            <b class="tpb-code" v-else role="img" aria-label="Password hidden">••••••••</b>
            <button type="button" class="tpb-show" :aria-label="showPw ? 'Hide the password' : 'Show the password'" @click="showPw = !showPw">
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/><path v-if="showPw" d="M4 4l16 16"/></svg>
              {{ showPw ? 'Hide' : 'Show' }}</button>
            <button type="button" class="tpb-copy" @click="copyText(made.password, 'Password copied')" aria-label="Copy the password" title="Copy">
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg></button>
          </div>
          <div class="tpb-pwbox tpb-pwbox-off" v-else><b class="tpb-code" role="img" aria-label="Password hidden">••••••••</b></div>
        </div>
        <div class="tpb-msg-label">Message to the tenant</div>
        <div class="tpb-msg" aria-label="Message for the tenant">{{ shownMessage }}</div>
        <div class="tpb-acts">
          <a class="btn btn-primary" v-if="wa" :href="wa" target="_blank" rel="noopener">Send on WhatsApp</a>
          <button type="button" class="btn" v-else disabled :title="phone ? 'The phone number does not look right' : 'No tenant phone on file (or not visible to you)'">WhatsApp (no phone)</button>
          <button type="button" class="btn" @click="copyText(message, 'Message copied')">Copy message</button>
          <template v-if="made">
            <span class="tpb-sent" v-if="st.loginEmailSent && !emailSending">
              <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>
              Email sent</span>
            <button type="button" class="btn" v-else :disabled="emailSending" @click="sendEmail">{{ emailSending ? 'Sending…' : 'Send email again' }}</button>
          </template>
        </div>
      </section>
    </template>
    <TenantLinkedBox v-if="booking.bookingNo" :booking="booking" :name="name" @changed="load" />
  </div>
</template>

<script>
import { portalCall, loginMessage, madeLogins, waNumber } from '@/lib/tenant-portal.js';
import TenantLinkedBox from './TenantLinkedBox.vue';
import { askConfirm } from '@/lib/confirm.js';
import { toast } from '@/lib/toast.js';
import { audit } from '@/lib/finance-data.js';
import { useSession } from '@/stores/session.js';
import { writeBatch } from 'firebase/firestore';
import { db } from '@/lib/firebase.js';
import { dmy } from '@/lib/format.js';

export default {
  components: { TenantLinkedBox },
  props: {
    booking: { type: Object, required: true },   // the drawer's booking (id, bookingNo, status, propertyId)
    name: { type: String, default: '' },          // tenant name / phone: '' when this person can't see guest details
    phone: { type: String, default: '' }
  },
  data() { return { loading: true, busy: false, error: '', st: null, made: null, showPw: false, emailSending: false }; },
  computed: {
    cancelled() { return String(this.booking.status || '').toLowerCase() === 'cancelled'; },
    showSend() { return !!this.st && !this.cancelled && !!this.booking.bookingNo && (!!this.made || (this.st.issued && this.st.canReset)); },
    mailBusy() { return this.busy || this.emailSending; },
    mailError() { return this.st?.loginEmailSent ? '' : this.st?.loginEmailError || ''; },
    message() {
      if (!this.showSend) return '';
      const { link, loginFrom, loginUntil } = this.made || this.st;
      return loginMessage({ name: this.name, bookingNo: this.booking.bookingNo, password: this.made?.password || '', link, loginFrom, loginUntil }, dmy);
    },
    // What the screen shows: the same message, with the password as dots until Show is clicked
    shownMessage() { return this.made && !this.showPw ? this.message.replace(`Password: ${this.made.password}`, 'Password: ••••••••') : this.message; },
    wa() { const n = waNumber(this.phone); return this.message && n ? `https://wa.me/${n}?text=${encodeURIComponent(this.message)}` : ''; },
    // The status line at the top
    stateKey() { return this.cancelled ? 'off' : !this.st?.issued ? 'none' : 'on'; },
    stateTitle() { return this.cancelled ? 'Cannot sign in' : !this.st?.issued ? 'No password yet' : 'Tenant portal is set up'; },
    stateSub() {
      if (this.cancelled) return 'This booking is cancelled.';
      if (!this.st?.issued) return 'The check-in email sends one a few days before check-in, or make one now.';
      return 'The tenant signs in with the booking no. and their password.';
    }
  },
  async created() { await this.load(); },
  methods: {
    dmy,
    when(iso) { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true }); },
    async load() {
      this.loading = true; this.error = '';
      try {
        this.st = await portalCall('status', { bookingId: this.booking.id });
        // Keep the password made in this tab, unless someone has reset it again since
        const m = madeLogins.get(this.booking.id);
        if (m && m.issuedAt && m.issuedAt !== this.st.issuedAt) madeLogins.delete(this.booking.id);
        this.made = madeLogins.get(this.booking.id) || null;
      }
      catch (e) { this.error = 'Could not load the tenant portal: ' + e.message; }
      finally { this.loading = false; }
    },
    async reset() {
      if (this.st.issued && !(await askConfirm({ title: 'Reset the tenant\'s password?', message: 'The old password stops working and the tenant is signed out. The new one is emailed to them straight away, and you can also send it on WhatsApp.', confirmText: 'Reset password', danger: true }))) return;
      this.busy = true; this.error = '';
      try {
        const r = await portalCall('reset', { bookingId: this.booking.id });
        madeLogins.set(this.booking.id, r);
        this.made = r; this.showPw = false;
        this.st = { ...this.st, issued: true, issuedAt: r.issuedAt || new Date().toISOString(), issuedBy: useSession().name || '',
          loginEmailSent: !!r.emailSent, loginEmailSentAt: r.emailSentAt || '', loginEmailError: r.emailError || '' };
        const batch = writeBatch(db);
        audit(batch, useSession(), { action: 'tenantPortal.reset', entity: `offlineBookings/${this.booking.id}`, propertyId: this.booking.propertyId || null,
          changes: [{ field: 'tenantPassword', old: null, new: 'reset' }] });
        await batch.commit().catch(() => {});
      } catch (e) { this.error = 'Could not reset the password: ' + e.message; }
      finally { this.busy = false; }
    },
    async copyText(text, done) {
      try { await navigator.clipboard.writeText(text); toast.ok(done); }
      catch { toast.warn('Could not copy. Select it and copy it yourself.'); }
    },
    async sendEmail() {
      this.emailSending = true;
      try {
        const r = await portalCall('sendLoginEmail', { bookingId: this.booking.id, password: this.made.password });
        this.st = { ...this.st, loginEmailSent: true, loginEmailSentAt: r.sentAt || new Date().toISOString(), loginEmailError: '' };
        toast.ok('Email sent');
      } catch (e) { this.st = { ...this.st, loginEmailError: e.message }; }
      finally { this.emailSending = false; }
    }
  }
};
</script>

<style scoped>
/* 2 Dec 2026 (redesign): theme colours only */
.tpb { display: grid; gap: 14px; }
.tpb-soft { color: var(--text-2); font-size: 13px; }
.tpb-card { border: 1px solid var(--border); border-radius: 12px; padding: 16px; background: var(--surface, #fff); }
.tpb-head { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; margin-bottom: 14px; }
.tpb-state { display: flex; align-items: center; gap: 12px; }
.tpb-state b { font-size: 15px; }
.tpb-dot { width: 10px; height: 10px; border-radius: 50%; flex: none; background: var(--muted, #9aa0a6); box-shadow: 0 0 0 4px var(--head, #f1f2f4); }
.tpb-dot.on { background: var(--accent); box-shadow: 0 0 0 4px var(--accent-soft); }
.tpb-tiles { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
.tpb-tile { display: flex; flex-direction: column; gap: 3px; min-width: 0; padding: 12px 14px; border-radius: 10px; background: var(--head, #f6f7f9); }
.tpb-tile > span { font-size: 12px; color: var(--text-2); }
.tpb-tile b { font-size: 15px; overflow-wrap: anywhere; }
.tpb-tile small { font-size: 12px; color: var(--text-2); }
.tpb-tile-sent { background: var(--accent-soft); }
.tpb-tile-bad { background: var(--amber-soft); }
.tpb-bad { color: var(--amber); }
.tpb-sent { display: inline-flex; align-items: center; gap: 4px; color: var(--accent); }
.tpb-val { display: flex; align-items: center; gap: 6px; }
.tpb-mono { letter-spacing: .03em; font-variant-numeric: tabular-nums; }
.tpb-copy { display: inline-grid; place-items: center; width: 28px; height: 28px; border: 0; border-radius: 7px; background: none; color: var(--text-2); cursor: pointer; transition: background .15s ease, color .15s ease; }
.tpb-copy:hover { background: var(--accent-soft); color: var(--accent); }
.tpb-show { display: inline-flex; align-items: center; gap: 5px; height: 28px; padding: 0 8px; border: 0; border-radius: 7px; background: none; color: var(--text-2); font-size: 13px; font-weight: 600; cursor: pointer; transition: background .15s ease, color .15s ease; }
.tpb-show:hover { background: var(--surface, #fff); color: var(--accent); }
.tpb-note { margin: 12px 0 0; font-size: 12px; color: var(--text-2); }
/* New password */
.tpb-new { border: 1px solid var(--accent); border-radius: 12px; padding: 16px; background: var(--surface, #fff); box-shadow: 0 0 0 4px var(--accent-soft); display: grid; gap: 10px; animation: tpbIn .25s ease; }
@keyframes tpbIn { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: none; } }
.tpb-quiet { border-color: var(--border); box-shadow: none; }
.tpb-new-top { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; }
.tpb-new-label { font-size: 15px; font-weight: 700; }
.tpb-pwbox { display: inline-flex; align-items: center; gap: 6px; padding: 6px 8px 6px 14px; border-radius: 10px; background: var(--accent-soft); }
.tpb-code { font-size: 1.375rem; letter-spacing: .12em; font-variant-numeric: tabular-nums; color: var(--accent); }
.tpb-pwbox-off { padding-right: 14px; background: var(--head, #f6f7f9); }
.tpb-pwbox-off .tpb-code { color: var(--text-2); }
.tpb-msg-label { font-size: 12px; color: var(--text-2); margin-top: 4px; }
.tpb-msg { white-space: pre-wrap; overflow-wrap: anywhere; font-size: 13px; line-height: 1.5; padding: 12px 14px; border-radius: 10px; background: var(--head, #f6f7f9); max-height: 180px; overflow-y: auto; user-select: all; }
.tpb-msg-sk { display: grid; gap: 10px; user-select: none; }
.tpb-acts { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
@media (max-width: 900px) { .tpb-tiles { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 480px) { .tpb-tiles { grid-template-columns: 1fr; } }
@media (prefers-reduced-motion: reduce) { .tpb-new { animation: none; } }
</style>
