// The "suggested a new day" email to a tenant (31 Dec 2026, Khairul). Used by api/password.js, action 'cleaningMail'
// (kept there because the Vercel plan limits the number of functions).
//   { action: 'cleaningMail', requestId, preview }  + Authorization: Bearer <staff ID token>
//   preview: only answers { to }, for the confirm box. Otherwise sends, and notes suggest.emailedAt / emailedTo on the request.
// The address is always read here from the booking, never taken from the browser.
const PORTAL = () => (process.env.TENANT_PORTAL_URL || process.env.VITE_TENANT_PORTAL_URL || 'https://widebed-assist.vercel.app').replace(/\/+$/, '');
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const day = d => (/^\d{4}-\d{2}-\d{2}$/.test(d || '') ? `${DOW[new Date(d + 'T00:00:00Z').getUTCDay()]}, ${+d.slice(8, 10)} ${MONTHS[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}` : String(d || ''));

// Khairul's template (the same frame as the automation emails)
export function suggestMail(r, name, portal) {
  const s = r.suggest, hello = String(name || '').replace(/\s+/g, ' ').trim().slice(0, 80) || 'Tenant';
  const unit = [r.unitCode, r.propertyName].filter(Boolean).join(', ');
  const rows = [['Booking no.', esc(r.bookingRef)], ['Unit', esc(unit)], ['Cleaning', esc(r.typeLabel)],
    ['Your choice', `<span style="text-decoration:line-through;color:#64748b;font-weight:normal">${esc(`${day(r.date)}, ${r.slotLabel || ''}`)}</span>`],
    ['Suggested time', `<span style="color:#d9502f">${esc(`${day(s.date)}, ${s.slotLabel || ''}`)}${s.slotTime ? '<br>' + esc(s.slotTime) : ''}</span>`],
    ['Reason', esc(s.note)]].filter(([, v]) => v);
  const table = rows.map(([k, v]) => `<tr><td style="padding:10px 0;border-bottom:1px solid #e2e8f0;color:#64748b;width:40%;vertical-align:top">${k}</td><td style="padding:10px 0;border-bottom:1px solid #e2e8f0;font-weight:bold">${v}</td></tr>`).join('');
  const intro = 'Thank you for booking a cleaning with us. We are sorry, we are unable to come at the time you chose. Would the day below work for you instead?';
  const next = 'If this time suits you, simply tap Accept. If not, you are welcome to pick another day that is more convenient. We will confirm your cleaning once we have your reply.';
  const sorry = `We apologise for any inconvenience, and thank you for your understanding. If you have any questions, please reply to this email${r.bookingRef ? ' and quote your booking number' : ''}.`;
  const link = `${portal}/t/login`;
  const p = 'style="margin:0 0 14px"';
  const html = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#f1f5f9" style="background:#f1f5f9;width:100%">
<tr><td align="center" style="padding:32px 12px">
<table role="presentation" align="center" width="600" cellpadding="0" cellspacing="0" bgcolor="#ffffff" style="width:100%;max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.6;color:#0f172a;text-align:left">
<tr><td bgcolor="#f26a4b" style="background:#f26a4b;height:6px;line-height:6px;font-size:0">&nbsp;</td></tr>
<tr><td style="padding:22px 32px">
<table role="presentation" cellpadding="0" cellspacing="0"><tr>
<td style="padding-right:14px"><img src="https://widebed-pms.vercel.app/logo-mark.png" width="48" height="48" alt="" style="display:block;width:48px;height:48px;border:0"></td>
<td><div style="font-size:21px;line-height:1.2;font-weight:bold;letter-spacing:6px;color:#d9502f">WIDEBED</div><div style="font-size:11px;line-height:1.5;letter-spacing:1px;color:#64748b">HAPPY HOME AWAY FROM HOME</div></td>
</tr></table>
</td></tr>
<tr><td bgcolor="#fff5f2" style="background:#fff5f2;padding:18px 32px"><div style="font-size:11px;font-weight:bold;letter-spacing:1px;color:#d9502f">CLEANING</div><div style="font-size:19px;line-height:1.4;font-weight:bold">Could we come on a different day?</div></td></tr>
<tr><td style="padding:28px 32px">
<p ${p}>Dear ${esc(hello)},</p>
<p ${p}>${intro}</p>
<table width="100%" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;border-top:1px solid #e2e8f0;margin:20px 0;font-size:14px">${table}</table>
<p style="margin:0 0 20px"><a href="${esc(link)}" style="display:inline-block;background:#f26a4b;color:#ffffff;font-weight:bold;text-decoration:none;padding:12px 22px;border-radius:8px">Confirm or choose another day</a></p>
<p ${p}>${next}</p>
<p style="margin:0 0 20px">${sorry}</p>
<p style="margin:0">Warm regards,<br><strong>Widebed Support Team</strong></p>
</td></tr>
<tr><td align="center" bgcolor="#f8fafc" style="background:#f8fafc;border-top:1px solid #e2e8f0;padding:16px 32px;font-size:12px;color:#64748b;text-align:center">Widebed &middot; inquiry@widebed.com</td></tr>
</table>
</td></tr>
</table>`;
  const text = [`Dear ${hello},`, '', intro, '', `Unit: ${unit}`, `Your choice: ${day(r.date)}, ${r.slotLabel || ''}`, `Suggested time: ${day(s.date)}, ${s.slotLabel || ''} ${s.slotTime || ''}`.trim(),
    ...(s.note ? [`Reason: ${s.note}`] : []), '', `Confirm or choose another day: ${link}`, ...(r.bookingRef ? [`Booking no.: ${r.bookingRef}`] : []), '', next, '', 'Warm regards,', 'Widebed Support Team'].join('\n').slice(0, 2000);
  return { subject: `A new day for your cleaning${r.unitCode ? ', ' + r.unitCode : ''}`, text, html };
}

// Firestore REST value -> plain value
const plain = v => (!v ? undefined : 'stringValue' in v ? v.stringValue : 'booleanValue' in v ? v.booleanValue : 'mapValue' in v ? fields(v.mapValue) : 'arrayValue' in v ? (v.arrayValue.values || []).map(plain) : v.timestampValue ?? v.integerValue ?? v.doubleValue ?? null);
const fields = d => Object.fromEntries(Object.entries(d?.fields || {}).map(([k, v]) => [k, plain(v)]));

export async function cleaningMail(req, body, { key, apiKey, fsCall, mailScript, HttpError }) {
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
  if (r.status !== 'pending' || !r.suggest?.date) throw new HttpError(409, 'The tenant has already replied, or the suggestion was withdrawn.');
  const bookingId = /^bk_([A-Za-z0-9_-]{1,100})$/.exec(r.linkId || '')?.[1];
  if (!bookingId) throw new HttpError(400, 'This request has no booking to read the email from.');
  const booking = await get(`offlineBookings/${bookingId}`);
  const tenant = booking?.tenantId ? await get(`tenants/${booking.tenantId}/private/contact`) : null;
  const contact = tenant?.email ? tenant : await get(`offlineBookings/${bookingId}/private/contact`);
  const to = String(contact?.email || '').trim();
  if (!/^[^@\s,;]+@[^@\s,;]+\.[^@\s,;]+$/.test(to)) throw new HttpError(400, 'This booking has no email address. Add it on the booking first.');
  if (body.preview) return { to };
  await mailScript(to, suggestMail(r, contact.name || r.tenantName, PORTAL()));
  const emailedAt = new Date().toISOString();
  // The email has gone: failing to note it must not look like it was not sent
  await fsCall(key, `cleaningRequests/${id}?updateMask.fieldPaths=suggest.emailedAt&updateMask.fieldPaths=suggest.emailedTo&currentDocument.exists=true`, { method: 'PATCH',
    body: JSON.stringify({ fields: { suggest: { mapValue: { fields: { emailedAt: { stringValue: emailedAt }, emailedTo: { stringValue: to } } } } } }) })
    .catch(e => console.error('[cleaning mail] note:', e.message));
  return { to, emailedAt };
}
