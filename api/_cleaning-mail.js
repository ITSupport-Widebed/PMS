// Cleaning emails from the PMS (31 Dec 2026, Khairul). Used by api/password.js, action 'cleaningMail'
// (kept there because the Vercel plan limits the number of functions). The PMS does not write the email: it tells the
// automation app, whose workflow "PMS Cleaning Emails" reads the request and sends it.
//   { action: 'cleaningMail', requestId, event: 'assigned' | 'suggested' | 'rejected', preview }  + Authorization: Bearer <staff ID token>
//   preview: only answers { to }, for the confirm box before Resend email.
// Vercel variables (also on the Owner Portal): CLEANING_WEBHOOK_URL (unset = nothing is sent), CLEANING_WEBHOOK_SECRET.
// The address is always read here from the booking, never taken from the browser.
import { createHmac } from 'node:crypto';

// Firestore REST value -> plain value
const plain = v => (!v ? undefined : 'stringValue' in v ? v.stringValue : 'booleanValue' in v ? v.booleanValue : 'mapValue' in v ? fields(v.mapValue) : 'arrayValue' in v ? (v.arrayValue.values || []).map(plain) : v.timestampValue ?? v.integerValue ?? v.doubleValue ?? null);
const fields = d => Object.fromEntries(Object.entries(d?.fields || {}).map(([k, v]) => [k, plain(v)]));

export async function cleaningMail(req, body, { key, apiKey, fsCall, HttpError }) {
  const idToken = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  const look = idToken && await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${apiKey}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ idToken }) });
  const uid = look && look.ok ? (await look.json()).users?.[0]?.localId : '';
  if (!uid) throw new HttpError(401, 'Sign in again.');
  const get = async path => { const d = await fsCall(key, path); return d?.fields ? fields(d) : null; };
  const staff = await get(`users/${uid}`);
  // Same people as hkAdmin() + hkProp() in the rules
  const director = ['director', 'branchDirector'].includes(staff?.role);
  if (!staff || staff.active === false || !(director || staff.role === 'operations' || (staff.perms || []).includes('housekeeping.view'))) throw new HttpError(403, 'You cannot send this email.');
  const id = String(body.requestId || '');
  if (!/^[A-Za-z0-9_-]{1,100}$/.test(id)) throw new HttpError(400, 'That request was not found.');
  const r = await get(`cleaningRequests/${id}`);
  if (!r) throw new HttpError(404, 'That request was not found.');
  if (!director && !(staff.properties || []).includes(r.propertyId)) throw new HttpError(403, 'This property is not one of yours.');
  const event = String(body.event || '');
  const fits = { assigned: r.status === 'assigned', suggested: r.status === 'pending' && !!r.suggest?.date, rejected: r.status === 'rejected' };
  if (!fits[event]) throw new HttpError(409, 'This request has changed since. Refresh and check it.');
  const url = process.env.CLEANING_WEBHOOK_URL || '';
  if (!/^https:\/\//.test(url)) return { skipped: true };
  const bookingId = /^bk_([A-Za-z0-9_-]{1,100})$/.exec(r.linkId || '')?.[1];
  if (!bookingId) return { skipped: true, reason: 'This request has no booking to read the email from.' };
  const booking = await get(`offlineBookings/${bookingId}`);
  const tenant = booking?.tenantId ? await get(`tenants/${booking.tenantId}/private/contact`) : null;
  const contact = tenant?.email ? tenant : await get(`offlineBookings/${bookingId}/private/contact`);
  const to = String(contact?.email || '').trim();
  if (!/^[^@\s,;]+@[^@\s,;]+\.[^@\s,;]+$/.test(to)) throw new HttpError(400, 'This booking has no email address. Add it on the booking first.');
  if (body.preview) return { to };
  const payload = JSON.stringify({ event, id, to: [to] }), secret = process.env.CLEANING_WEBHOOK_SECRET || '';
  let res;
  try {
    res = await fetch(url, { method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(8000), body: payload,
      headers: { 'Content-Type': 'application/json', ...(secret ? { 'X-Widebed-Signature': 'sha256=' + createHmac('sha256', secret).update(payload).digest('hex') } : {}) } });
  } catch { throw new HttpError(502, 'The email service did not answer.'); }
  if (!res.ok) throw new HttpError(502, `The email service refused (${res.status}).`);
  if (event !== 'suggested') return { to };
  const emailedAt = new Date().toISOString();
  // The email is on its way: failing to note it must not look like it was not sent
  await fsCall(key, `cleaningRequests/${id}?updateMask.fieldPaths=suggest.emailedAt&updateMask.fieldPaths=suggest.emailedTo&currentDocument.exists=true`, { method: 'PATCH',
    body: JSON.stringify({ fields: { suggest: { mapValue: { fields: { emailedAt: { stringValue: emailedAt }, emailedTo: { stringValue: to } } } } } }) })
    .catch(e => console.error('[cleaning mail] note:', e.message));
  return { to, emailedAt };
}
