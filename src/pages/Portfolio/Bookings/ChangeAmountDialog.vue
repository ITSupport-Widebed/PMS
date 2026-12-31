<template>
  <div class="modal-back ca-back" @click.self="close">
    <form class="modal ca-modal" role="dialog" aria-modal="true" aria-label="Change amount" v-esc="close" @submit.prevent="save">
      <div class="ca-head"><h2>Change amount</h2><button type="button" class="icon-btn" @click="close" :disabled="busy" aria-label="Close">×</button></div>
      <p class="help ca-sub">{{ `${booking.bookingNo || booking.id} · ${dmy(booking.arrival)} to ${dmy(booking.departure)} · ${long ? 'Long stay' : 'Short stay'}` }}</p>
      <div class="ca-two">
        <div class="field"><label>{{ long ? 'Current monthly rent' : 'Current total rental' }}</label><input class="input" :value="`RM ${amt(current)}`" disabled></div>
        <div class="field"><label for="caNew" class="req">{{ long ? 'New monthly rent (RM)' : 'New total rental (RM)' }}</label>
          <input class="input" id="caNew" type="number" min="0.01" step="0.01" v-model="value" placeholder="0.00"></div>
      </div>
      <p class="help" v-if="long && amount > 0">{{ `Applies to every month. ${before.length} ${before.length === 1 ? 'month' : 'months'}: RM ${amt(sum(before))} → RM ${amt(sum(after))}` }}</p>
      <p class="help" v-if="booking.commissionIncluded">Type the rent without the agent commission.</p>
      <p class="help" v-if="!booking.payments">Payments can't be read, so overpayment is not checked.</p>
      <div class="ca-warn" v-if="over.total > 0">
        <b>{{ overText }}</b>
        <label class="ca-tick" v-if="over.movable > 0"><input type="checkbox" v-model="carry"><span>{{ carryText }}</span></label>
      </div>
      <div class="field"><label for="caWhy" class="req">Reason for the change</label><input class="input" id="caWhy" v-model="reason" placeholder="e.g. Changed from monthly to daily"></div>
      <p class="help" v-if="error" style="color:var(--red)">{{ error }}</p>
      <div class="modal-foot">
        <button type="button" class="btn" @click="close" :disabled="busy">Cancel</button>
        <button type="submit" class="btn btn-primary" :disabled="busy || !ready">{{ busy ? 'Saving…' : 'Change amount' }}</button>
      </div>
    </form>
  </div>
</template>

<script>
// Portfolio › Bookings › a booking › ⋮ > Change amount (31 Dec 2026, lib/change-amount.js)
import { amt, dmy } from '@/lib/format.js';
import { friendlyError } from '@/lib/finance-data.js';
import { saveOfflineBooking, shortName } from '@/lib/portfolio-data.js';
import { isLeaseStay, currentAmount, carryNow, rowsWith, overpaid, amountFields } from '@/lib/change-amount.js';
import { useSession } from '@/stores/session.js';

export default {
  props: { booking: { type: Object, required: true } },   // the drawer's loaded booking, nothing typed but not saved
  emits: ['close', 'changed'],
  data() { return { value: '', reason: '', carry: true, busy: false, error: '' }; },
  computed: {
    // The saved booking; charges include an older booking's own fee fields (the drawer's f.monthCharges)
    stay() { return { ...this.booking, monthCharges: this.booking.f.monthCharges }; },
    long() { return isLeaseStay(this.booking); },
    current() { return currentAmount(this.booking); },
    amount() { return Math.round((Number(this.value) || 0) * 100) / 100; },
    before() { return rowsWith(this.stay, this.current, [], true); },
    after() { return rowsWith(this.stay, this.amount, [], true); },
    over() { return this.amount > 0 && this.booking.payments ? overpaid(this.stay, this.amount, this.booking.payments) : { total: 0, movable: 0, months: [] }; },
    overText() {
      const m = this.over.months;
      if (!this.long) return `RM ${amt(this.over.total)} more is paid than the new total.`;
      return m.length === 1 ? `${this.tag(m[0])} is paid RM ${amt(this.over.total)} over the new rent.` : `${m.length} months are paid RM ${amt(this.over.total)} over the new rent.`;
    },
    carryText() {
      const m = this.over.months.filter(x => x.next);
      return `Carry RM ${amt(this.over.movable)} forward to ${m.length === 1 ? this.tag(m[0].next) : 'the following months'}`;
    },
    ready() {
      return this.amount > 0 && !!this.reason.trim()
        && (this.amount !== this.current || (this.over.movable > 0 && this.carry !== carryNow(this.booking)));
    }
  },
  // The tick starts on, unless this booking already had it off
  created() { this.carry = this.booking.carryForward !== false; },
  methods: {
    amt, dmy,
    tag(row) { return row.label || shortName(row.m); },
    sum(rows) { return rows.reduce((a, c) => a + c.due, 0); },
    close() { if (!this.busy) this.$emit('close'); },
    async save() {
      if (!this.ready || this.busy) return;
      const b = this.booking, main = amountFields(b, this.amount, this.over.movable > 0 ? this.carry : undefined);
      const changes = Object.keys(main).filter(k => (b[k] ?? '') !== main[k]).map(k => ({ field: k, old: b[k] ?? '', new: main[k] }));
      this.busy = true; this.error = '';
      try {
        await saveOfflineBooking(useSession(), { ...b, reason: this.reason.trim() }, main, changes, null, null);
        this.$emit('changed', main);
      } catch (e) { this.error = friendlyError(e, 'change the amount'); this.busy = false; }
    }
  }
};
</script>

<style scoped>
.ca-back { z-index: 60; }
.ca-modal { width: 30rem; max-width: 100%; display: grid; gap: 0.75rem; }
.ca-head { display: flex; justify-content: space-between; align-items: center; gap: 0.5rem; }
.ca-head h2, .ca-sub, .ca-modal .field, .ca-modal p { margin: 0; }
.ca-two { display: grid; grid-template-columns: 1fr 1fr; gap: 0.625rem; }
@media (max-width: 480px) { .ca-two { grid-template-columns: 1fr; } }
.ca-warn { display: grid; gap: 0.5rem; padding: 0.625rem 0.75rem; border-radius: 0.625rem; background: var(--amber-soft); color: var(--amber); font-size: 0.8125rem; }
.ca-tick { display: flex; gap: 0.625rem; align-items: center; color: var(--text); cursor: pointer; }
.ca-tick input { width: 1.125rem; height: 1.125rem; accent-color: var(--accent); }
</style>
