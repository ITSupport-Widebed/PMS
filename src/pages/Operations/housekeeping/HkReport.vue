<template>
  <!-- 29 Dec 2026 (Khairul): the room checklist filled in when a cleaning was marked done (Requests and Front desk) -->
  <div class="hk-rep" v-if="report" :class="{ good: report.allGood }">
    <h3>Room report</h3>
    <p v-if="report.allGood">{{ ALL_GOOD }}</p>
    <div class="hk-rep-row" v-for="(x, i) in report.rows || []" :key="i">
      <b>{{ x.label }}</b>
      <div v-for="(it, j) in x.items || []" :key="'i' + j" class="hk-rep-item"><span>{{ it.name }} × {{ it.qty }}</span><span>RM {{ (Number(it.price) * Number(it.qty) || 0).toFixed(2) }}</span></div>
      <div v-if="(x.choices || []).length" class="hk-rep-soft">{{ x.choices.join(', ') }}</div>
    </div>
    <div class="hk-rep-item hk-rep-tot" v-if="report.total"><span>Items total</span><b>RM {{ Number(report.total).toFixed(2) }}</b></div>
  </div>
</template>

<script>
import { ALL_GOOD } from '@/lib/hk-checklist.js';
export default {
  props: { report: { type: Object, default: null } },
  data() { return { ALL_GOOD }; }
};
</script>

<style scoped>
.hk-rep { margin-bottom: 14px; padding: 12px 14px; border: 1px solid var(--border); border-left: 3px solid var(--accent); border-radius: 10px; font-size: 14px; }
.hk-rep.good { border-left-color: var(--green); }
.hk-rep h3 { margin: 0 0 6px; font-size: 14px; }
.hk-rep p { margin: 0; }
.hk-rep-row { padding: 6px 0; border-top: 1px solid var(--line); overflow-wrap: anywhere; }
.hk-rep-item { display: flex; justify-content: space-between; gap: 12px; }
.hk-rep-tot { padding-top: 8px; border-top: 1px solid var(--border); }
.hk-rep-soft { color: var(--text-2); }
</style>
