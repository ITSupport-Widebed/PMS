<template>
  <!-- Portfolio > Guest QR > Shop (31 Dec 2026): what guests can order. `shop` is the page's own object: changed here, saved by the page's Save -->
  <div class="gs">
    <section class="card">
      <div class="gs-switch"><div><h2 id="gsOn">Shop on the guest page</h2><p class="help">One shop for every property. {{ shop.on ? shop.items.length ? 'Guests see it.' : 'Guests see it once you add a product.' : 'Guests do not see it now.' }}</p></div>
        <button type="button" class="toggle" :class="{ on: shop.on }" role="switch" :aria-checked="String(shop.on)" aria-labelledby="gsOn" @click="shop.on = !shop.on"></button></div>
      <div class="field"><label for="gsNo">WhatsApp number for orders</label><input class="input" type="tel" id="gsNo" v-model="shop.no" :maxlength="max.phone" placeholder="e.g. 012-345 6789">
        <span class="gs-bad" v-if="shop.no.trim() && !digits">This does not look like a phone number.</span>
        <span class="help" v-else>The person in charge at Procurement. Orders arrive here as a WhatsApp message; payment and delivery are agreed in the chat.</span></div>
    </section>
    <section class="card">
      <div class="card-head"><h2>Products</h2><button type="button" class="btn" :disabled="shop.items.length >= max.items" @click="dialog = { item: null }">Add product</button></div>
      <p class="help" v-if="!shop.items.length">No products yet.</p>
      <ul class="gs-list" v-else><li v-for="(p, i) in shop.items" :key="p.id">
        <img v-if="p.img" :src="url(p.img)" alt="" width="56" height="56"><span v-else class="gs-none"><Icon name="image" /></span>
        <span class="gs-name"><b>{{ p.name }}</b><small>{{ money(p.price) }}<template v-if="p.opts.length"> · {{ p.opts.join(', ') }}</template></small></span>
        <span class="pill amber" v-if="p.out">Sold out</span>
        <span class="gs-acts">
          <button type="button" :disabled="!i" title="Move up" :aria-label="`Move ${p.name} up`" @click="up(i)"><Icon name="up" /></button>
          <button type="button" title="Edit" :aria-label="`Edit ${p.name}`" @click="dialog = { item: p }"><Icon name="pencil" /></button>
          <button type="button" class="del" title="Delete" :aria-label="`Delete ${p.name}`" @click="remove(p)"><Icon name="trash" /></button></span></li></ul>
    </section>
    <ProductDialog v-if="dialog" :item="dialog.item" :property-id="propertyId" @close="dialog = null" @done="keep" />
  </div>
</template>

<script>
import ProductDialog from './ProductDialog.vue';
import { imageUrl } from '@/lib/guest-qr.js';
import { MAX, money, newCode, phoneDigits } from '@/lib/guest-page.js';
import { askConfirm } from '@/lib/confirm.js';

export default {
  components: { ProductDialog },
  props: { shop: { type: Object, required: true }, propertyId: { type: String, required: true } },
  data: () => ({ dialog: null, max: MAX }),
  computed: { digits() { return phoneDigits(this.shop.no); } },
  methods: {
    money, url: imageUrl,
    keep(data) { if (this.dialog.item) Object.assign(this.dialog.item, data); else this.shop.items.push({ id: newCode(), ...data }); this.dialog = null; },
    up(i) { const a = this.shop.items; [a[i - 1], a[i]] = [a[i], a[i - 1]]; },
    async remove(p) { if (await askConfirm({ title: 'Delete this product?', message: `Guests in every property stop seeing "${p.name}" after you press Save.`, confirmText: 'Delete', danger: true })) this.shop.items = this.shop.items.filter(x => x !== p); }
  }
};
</script>

<style src="./shared-tab.css"></style>
