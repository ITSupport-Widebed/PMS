// 31 Dec 2026: Log out clears this browser's offline copy, and with it anything saved with no connection that hasn't
// reached the server yet (e.g. inspection photos). Ask first. Resolves true when it is fine to log out.
import { waitForPendingWrites } from 'firebase/firestore';
import { db } from '@/lib/firebase.js';
import { askConfirm } from '@/lib/confirm.js';

// The open page's unsaved form, if it has one: { dirty(), discard() }. Set it when the page opens, null when it closes.
let draft = null;
export function watchDraft(d) { draft = d; }

export async function okToLogOut(wait = 1500) {
  if (draft?.dirty()) {
    if (!await askConfirm({ title: 'Log out without saving?', danger: true, confirmText: 'Log out',
      message: 'The photos and text you have not saved will be lost.' })) return false;
    draft.discard();
  }
  const sent = await Promise.race([waitForPendingWrites(db).then(() => true, e => { console.warn('Could not check for unsent work:', e.message); return false; }), new Promise(r => setTimeout(r, wait, false))]);
  if (sent) return true;
  return askConfirm({ title: 'Some work is not uploaded yet', danger: true, confirmText: 'Log out and lose it',
    message: 'Photos or remarks saved on this device have not reached the server. Logging out deletes them. Connect to the internet and wait a moment first.' });
}
