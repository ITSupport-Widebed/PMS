<template>
  <!-- Add or edit one YouTube link on Portfolio > Guest QR (29 Dec 2026). Nothing is saved here: the page keeps it until Save. -->
  <div class="modal-back" @click.self="$emit('close')" v-esc="() => $emit('close')">
    <form class="modal md" role="dialog" aria-modal="true" :aria-label="heading" novalidate @submit.prevent="done">
      <h2>{{ heading }}</h2>
      <div class="field"><label for="mdUrl">YouTube link</label><input class="input" id="mdUrl" ref="url" v-model="f.url" placeholder="https://www.youtube.com/watch?v=…" :aria-invalid="!!errors.url || null"><span class="md-bad" v-if="errors.url" role="alert">{{ errors.url }}</span><span class="help" v-else>Use official uploads only.</span></div>
      <div class="field"><label for="mdTitle">Title</label><input class="input" id="mdTitle" ref="title" v-model="f.title" :maxlength="max" placeholder="Name guests will see" :aria-invalid="!!errors.title || null"><span class="md-bad" v-if="errors.title" role="alert">{{ errors.title }}</span></div>
      <div class="md-two">
        <div class="field"><label>List</label><OptionPicker :model-value="f.type" :options="types" label="List" @update:model-value="setType" /></div>
        <div class="field"><label>Category</label><OptionPicker ref="cat" v-model="f.cat" :options="cats" label="Category" placeholder="Choose a category" /><span class="md-bad" v-if="errors.cat" role="alert">{{ errors.cat }}</span></div>
      </div>
      <div class="modal-foot"><button type="button" class="btn" @click="$emit('close')">Cancel</button><button class="btn btn-primary">{{ item ? 'Update' : 'Add' }}</button></div>
    </form>
  </div>
</template>

<script>
import OptionPicker from '@/components/OptionPicker.vue';
import { MEDIA, CATS, MAX, catOf, youtubeId } from '@/lib/guest-page.js';

export default {
  components: { OptionPicker },
  props: {
    item: { type: Object, default: null },     // the link to edit; null = a new one
    type: { type: String, required: true },    // the list a new link goes in
    media: { type: Array, required: true }     // every link of the page, to refuse the same video twice in one list
  },
  emits: ['close', 'done'],
  data() {
    const m = this.item;
    return { f: { url: m ? `https://youtu.be/${m.id}` : '', title: m?.title || '', type: m?.type || this.type, cat: m ? catOf(m) : '' }, errors: {}, max: MAX.title, types: MEDIA.map(t => ({ value: t.key, label: t.label })) };
  },
  computed: {
    heading() { return this.item ? 'Edit link' : `Add to ${MEDIA.find(t => t.key === this.type).label}`; },
    cats() { return CATS[this.f.type].map(c => ({ value: c.key, label: c.label })); }
  },
  mounted() { this.opener = document.activeElement; this.$refs[this.item ? 'title' : 'url'].focus(); },
  unmounted() { this.opener?.focus?.(); },
  methods: {
    setType(type) { if (type !== this.f.type) { this.f.type = type; this.f.cat = ''; } },
    done() {
      const { url, type, cat } = this.f, id = youtubeId(url), title = this.f.title.trim();
      this.errors = {
        url: !id ? 'That is not a YouTube video link.' : this.media.some(m => m !== this.item && m.id === id && m.type === type) ? 'That video is already in this list.' : !this.item && this.media.length >= MAX.media ? `${MAX.media} links at most.` : '',
        title: title ? '' : 'Write a title.', cat: cat ? '' : 'Choose a category.'
      };
      if (this.errors.url) this.$refs.url.focus();
      else if (this.errors.title) this.$refs.title.focus();
      else if (this.errors.cat) this.$refs.cat.$el.querySelector('button').focus();
      else this.$emit('done', { id, type, cat, title });
    }
  }
};
</script>

<style scoped>
.md { max-width: 32rem; }
.md-two { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 1rem; }
.md-two :deep(.op), .md-two :deep(.op-btn), .md-two :deep(.op-input) { width: 100%; max-width: none; }
.md .help { margin: 0; }
.md-bad { color: var(--danger); font-size: 0.8125rem; }
@media (max-width: 480px) { .md-two { grid-template-columns: minmax(0, 1fr); } }
</style>
