<template>
  <div class="modal-back pp-back" v-if="show">
    <!-- 29 Dec 2026 (Khairul): a short sheet at the bottom on phones, a small box in the middle on computers -->
    <div class="modal pp" role="dialog" aria-modal="true" aria-labelledby="ppTitle">
      <span class="pp-grab" aria-hidden="true"></span>
      <div class="pp-bell"><svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9a6 6 0 0 1 12 0c0 6 2 7 2 8H4c0-1 2-2 2-8M10 21h4" /></svg></div>
      <h2 id="ppTitle">Turn on notifications</h2>
      <p>Know right away, even when the PMS is closed.</p>
      <ul class="pp-list">
        <li><span><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l4 4L19 7" /></svg></span>New jobs given to you</li>
        <li><span><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 4h16v13H9l-5 4zM8 9h8M8 13h5" /></svg></span>Requests and replies</li>
        <li><span><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l8 4v5c0 5-4 8-8 9-4-1-8-4-8-9V7zM9 12l2 2 4-4" /></svg></span>Approvals on your claims and leave</li>
      </ul>
      <div class="notice warn" v-if="blocked">Notifications are blocked for the PMS. Allow them in this device's settings (Settings &gt; Notifications, or the browser's site settings), then come back here.</div>
      <div class="notice error" v-if="error">{{ error }}</div>
      <button type="button" class="btn btn-primary pp-on" v-if="!blocked" :disabled="busy" @click="turnOn">{{ busy ? 'Turning on…' : 'Turn on' }}</button>
      <button type="button" class="pp-later" @click="later">Later</button>
    </div>
  </div>
</template>

<script>
// 10 Dec 2026 (Khairul): the installed app asks for notifications until they are on. "Later" hides it until the next
// day. Browsers only show their Allow box after a tap, and a site cannot turn push on by itself.
// Only where push works (production build with the VAPID key) and only in the installed app, not a browser tab.
import { useSession } from '@/stores/session.js';
import { alerts, turnOnAlerts } from '@/lib/desktop-alerts.js';
import { pushProblem } from '@/lib/push.js';

const KEY = 'wb.pushLater';
const today = () => new Date().toDateString();
const installed = () => window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
const snoozed = () => { try { return localStorage.getItem(KEY) === today(); } catch (_) { return false; } };

export default {
  data() { return { alerts, me: useSession(), ready: false, hidden: false, busy: false, error: '' }; },
  computed: {
    show() { return !this.alerts.on && (this.alerts.ask || (this.ready && !this.hidden)); },
    blocked() { return this.alerts.permission === 'denied'; }
  },
  async created() {
    if (!this.alerts.supported || !installed() || snoozed() || await pushProblem()) return;
    this.ready = true;
    // Coming back from the phone's settings: read the permission again
    this.recheck = () => { if (document.visibilityState === 'visible') this.alerts.permission = Notification.permission; };
    document.addEventListener('visibilitychange', this.recheck);
  },
  unmounted() { if (this.recheck) document.removeEventListener('visibilitychange', this.recheck); },
  methods: {
    later() {
      if (this.alerts.ask) { this.alerts.ask = false; this.hidden = true; return; }   // opened by hand: no day-long snooze
      try { localStorage.setItem(KEY, today()); } catch (_) { /* hidden until the next start */ }
      this.hidden = true;
    },
    async turnOn() {
      this.busy = true; this.error = '';
      try {
        const on = await turnOnAlerts(this.me.role);
        if (on) this.alerts.ask = false;
        else if (!this.blocked) this.error = 'Notifications were not allowed. Tap Turn on to try again.';
      } catch (e) { console.warn(e); this.error = 'Notifications could not be turned on.'; }
      this.busy = false;
    }
  }
};
</script>

<style scoped>
.pp-back { align-items: center; padding: 1rem; }
.modal-back > .modal.pp { max-width: 400px !important; margin: auto 0; padding: 1.5rem; text-align: center; }
.pp h2 { margin: 0 0 8px; font-size: 1.375rem; }
.pp p { margin: 0; color: var(--text-2); }
.pp-grab { display: none; }
.pp-bell { width: 72px; height: 72px; margin: 0 auto 26px; border-radius: 50%; display: flex; align-items: center; justify-content: center; background: var(--accent-soft); color: var(--accent); box-shadow: 0 0 0 10px color-mix(in srgb, var(--accent) 6%, transparent); }
.pp-list { list-style: none; margin: 20px 0; padding: 0; text-align: left; border: 1px solid var(--border); border-radius: 14px; }
.pp-list li { display: flex; align-items: center; gap: 12px; padding: 12px 14px; border-top: 1px solid var(--border); font-size: 14.5px; }
.pp-list li:first-child { border-top: 0; }
.pp-list span { flex: none; width: 34px; height: 34px; border-radius: 10px; display: flex; align-items: center; justify-content: center; background: var(--head, #f3f4f6); color: var(--accent); }
.pp .notice { text-align: left; }
.pp-on { display: flex; width: 100%; justify-content: center; padding-block: 14px; font-size: 16px; }
.pp-later { display: block; width: 100%; margin-top: 6px; padding: 12px; border: 0; background: none; color: var(--text-2); font: inherit; font-weight: 600; cursor: pointer; }
/* Phones: app.css makes every popup full screen; this one is only as tall as it needs */
@media (max-width: 600px) {
  .pp-back { align-items: flex-end; padding: 0; }
  .modal-back > .modal.pp { max-width: none !important; min-height: 0; max-height: 100dvh; overflow-y: auto; margin: 0; border-radius: 24px 24px 0 0; padding: 10px 22px max(16px, env(safe-area-inset-bottom, 0px)); }
  .pp-grab { display: block; width: 40px; height: 4px; margin: 0 auto 22px; border-radius: 9px; background: var(--border); }
}
</style>
