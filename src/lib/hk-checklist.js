// lib/hk-checklist.js (29 Dec 2026, Khairul): the room checklist housekeepers fill in when a cleaning is done.
// Edited in Housekeeping settings > Checklist, saved as config/housekeeping.checklist (rules Draft 1.93).
//   [{ id, label, useItems, useChoices, photo, items [{ name, price }], choices [text] }]
// A row's items and choices are kept while its switch is off, so switching it back on brings them back.
// "All good, nothing to report" is not a row here: it is always there and cannot be changed.

const row = (id, label, on = {}) => ({ id, label, useItems: false, useChoices: false, photo: false, ...on, items: [], choices: [] });
// Used until a checklist is saved. No items, prices or choices: Operations add their own.
export const DEFAULT_CHECKLIST = Object.freeze([
  row('dirty', 'Room dirty'),
  row('minibar', 'Mini bar consumption', { useItems: true }),
  row('missing', 'Missing item', { useItems: true, photo: true }),
  row('damage', 'Item damage', { useChoices: true, photo: true }),
  row('repair', 'Room needs repair', { useChoices: true }),
  row('lost', 'Found a lost item', { useChoices: true })
]);
export const MAX_ROWS = 20, MAX_ITEMS = 50, MAX_CHOICES = 30;
export const newRowId = () => 'r' + Math.random().toString(36).slice(2, 8);
export const newRow = () => row(newRowId(), '');

const text = (v, n) => String(v ?? '').trim().slice(0, n);

// Tidy and check before saving (throws a message Operations can read; each starts "Checklist:")
export function cleanChecklist(list) {
  const rows = list || [];
  if (rows.length > MAX_ROWS) throw new Error(`Checklist: ${MAX_ROWS} rows at most.`);
  const ids = new Set();
  return rows.map(r => {
    const label = text(r.label, 60);
    if (!label) throw new Error('Checklist: give every row a name.');
    let id = r.id || newRowId();
    while (ids.has(id)) id += 'x';
    ids.add(id);
    // A line with nothing typed is dropped
    const items = (r.items || []).filter(i => text(i.name, 60) || !(i.price === '' || i.price == null)).map(i => {
      const name = text(i.name, 60);
      if (!name) throw new Error(`Checklist: an item under "${label}" has a price but no name.`);
      const price = Number(i.price || 0);
      if (!Number.isFinite(price) || price < 0 || price > 10000) throw new Error(`Checklist: the price of "${name}" must be from 0 to 10000.`);
      return { name, price: Math.round(price * 100) / 100 };
    });
    if (items.length > MAX_ITEMS) throw new Error(`Checklist: ${MAX_ITEMS} items at most under "${label}".`);
    const choices = [...new Set((r.choices || []).map(c => text(c, 60)).filter(Boolean))];
    if (choices.length > MAX_CHOICES) throw new Error(`Checklist: ${MAX_CHOICES} choices at most under "${label}".`);
    return { id, label, useItems: !!r.useItems, useChoices: !!r.useChoices, photo: !!r.photo, items, choices };
  });
}
export const isDefaultChecklist = list => JSON.stringify(list) === JSON.stringify(DEFAULT_CHECKLIST);
// What the settings page starts from: the saved list, else the starting one (a copy, safe to edit)
export const checklistFrom = saved => JSON.parse(JSON.stringify(Array.isArray(saved) ? saved : DEFAULT_CHECKLIST));

// ---------- Filling it in (Mark as done) ----------
// Saved on the request as cleaningRequests.report (rules Draft 1.93), with names and prices copied in, so a later change
// to the checklist leaves old reports alone:  { allGood, rows [{ label, items [{ name, price, qty }], choices [text] }], total }
export const ALL_GOOD = 'All good, nothing to report';
export const emptyAnswer = () => ({ allGood: false, rows: {} });
export const rowAnswer = () => ({ on: false, qty: {}, picked: [], otherOn: false, other: '' });
const ticked = (list, a) => (list || []).filter(r => a.rows[r.id]?.on);
export const needsPhoto = (list, a) => ticked(list, a).some(r => r.photo);

// { report } when the answers are complete, else { error } saying what is missing
export function reportFrom(list, a) {
  if (a.allGood) return { report: { allGood: true, rows: [], total: 0 } };
  const on = ticked(list, a);
  if (!on.length) return { error: 'Tick the checklist, or "All good"' };
  let total = 0;
  const rows = [];
  for (const r of on) {
    const x = a.rows[r.id];
    const items = r.useItems ? r.items.filter(i => x.qty[i.name] > 0).map(i => ({ name: i.name, price: i.price, qty: x.qty[i.name] })) : [];
    const choices = r.useChoices ? r.choices.filter(c => x.picked.includes(c)) : [];
    if (r.useChoices && x.otherOn) choices.push(x.other.trim() ? `Other: ${x.other.trim().slice(0, 120)}` : 'Other');
    // A row with something to pick from needs at least one pick; a row with nothing set up is just a tick
    const offers = (r.useItems && r.items.length) || (r.useChoices && r.choices.length);
    if (offers && !items.length && !choices.length) return { error: `Select something under "${r.label}"` };
    for (const i of items) total += i.price * i.qty;
    rows.push({ label: r.label, items, choices });
  }
  return { report: { allGood: false, rows, total: Math.round(total * 100) / 100 } };
}
export const reportLabels = report => (report?.rows || []).map(r => r.label).join(', ');
