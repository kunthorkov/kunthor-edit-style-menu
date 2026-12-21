// CutLuy webhook: on a completed payment, send the buyer's name and Gmail to Telegram.
// Env: CUTLUY_WEBHOOK_SECRET, TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID, CUTLUY_API_KEY (or PAYWAY_API_KEY).
const crypto = require('crypto');
const nodemailer = require('nodemailer');

function readRaw(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c)));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function safeEqual(a, b) {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

function verify(header, raw, secret) {
  const parts = Object.fromEntries(String(header || '').split(',').map((p) => p.trim().split('=')));
  const t = parts.t, v1 = parts.v1;
  if (!t || !v1) return false;
  let ts = Number(t);
  if (ts > 1e12) ts = ts / 1000; // accept milliseconds too
  if (!ts || Math.abs(Date.now() / 1000 - ts) > 300) return false; // 5-minute window
  const mac = crypto.createHmac('sha256', secret).update(`${t}.${raw}`);
  const digest = mac.digest();
  return safeEqual(digest.toString('hex'), v1) || safeEqual(digest.toString('base64'), v1);
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).end();
  const secret = process.env.CUTLUY_WEBHOOK_SECRET;
  if (!secret) return res.status(500).end();

  const raw = await readRaw(req);
  console.log('[webhook] received', { event: req.headers['x-cutluy-event'] || null, hasSignature: !!req.headers['x-cutluy-signature'], bytes: raw.length });
  if (!verify(req.headers['x-cutluy-signature'], raw, secret)) {
    // Diagnostics only: no secret or signature values are logged.
    const parts = Object.fromEntries(String(req.headers['x-cutluy-signature'] || '').split(',').map((x) => x.trim().split('=')));
    let ts = Number(parts.t); const tsSec = ts > 1e12 ? ts / 1000 : ts;
    const tryKey = (k, msg) => { const d = crypto.createHmac('sha256', k).update(msg).digest(); return d.toString('hex') === parts.v1 || d.toString('base64') === parts.v1; };
    console.log('[webhook] signature check FAILED', {
      ageSeconds: Math.round(Date.now() / 1000 - tsSec),
      v1Length: (parts.v1 || '').length,
      secretLength: secret.length, secretHasSpaces: secret !== secret.trim(),
      matchExact: tryKey(secret, parts.t + '.' + raw),
      matchTrimmedSecret: tryKey(secret.trim(), parts.t + '.' + raw),
      matchBodyOnly: tryKey(secret, raw),
    });
    return res.status(401).end();
  }
  console.log('[webhook] signature ok');

  let evt = {};
  try { evt = JSON.parse(raw); } catch (e) { return res.status(400).end(); }
  const type = req.headers['x-cutluy-event'] || evt.type || evt.event;
  console.log('[webhook] event type', type, 'top-level keys', Object.keys(evt));
  if (type !== 'payment.completed') return res.status(200).json({ ignored: true });

  let p = (evt.data && (evt.data.object || evt.data.payment || evt.data)) || evt.payment || evt;
  let meta = p.metadata || {};

  // If the event did not include the buyer details, look the payment up.
  const apiKey = process.env.CUTLUY_API_KEY || process.env.PAYWAY_API_KEY;
  if ((!meta.name || (!meta.email && !meta.phone)) && p.id && apiKey) {
    try {
      const r = await fetch('https://cutluy.com/v1/payments/' + encodeURIComponent(p.id), { headers: { Authorization: 'Bearer ' + apiKey } });
      if (r.ok) { const full = await r.json(); p = Object.assign({}, p, full); meta = full.metadata || meta; }
    } catch (e) { /* send what we have */ }
  }


  // AI Video Editing short course (/course): send the sign-up to Telegram. No Premium email.
  if (meta.product === 'course' || String(p.reference_id || '').startsWith('AEC')) {
    const levels = { beginner: 'Beginner', some: 'Some experience', experienced: 'Experienced' };
    const when = new Date(p.approved_at || Date.now()).toLocaleString('en-GB', { timeZone: 'Asia/Phnom_Penh' });
    // Email the course Telegram group link (same Gmail SMTP as Premium).
    let courseEmail = 'Email: not set up';
    const cg = require('./course-access').cleanLink(process.env.COURSE_TELEGRAM_GROUP_LINK);
    const gu = process.env.GMAIL_USER, gp = process.env.GMAIL_APP_PASSWORD;
    if (gu && gp && cg && meta.email) {
      try {
        const mail = nodemailer.createTransport({ service: 'gmail', auth: { user: gu, pass: String(gp).replace(/\s+/g, '') } });
        const nm = String(meta.name || '').replace(/[<>&]/g, '');
        await mail.sendMail({
          from: `"Khmer Depot Ads" <${gu}>`,
          to: meta.email,
          subject: 'AI Edit Course: your seat is reserved, join the Telegram group',
          text: `Hi ${meta.name || ''},\n\nThank you! Your $19.50 preregistration for the AI Video Editing Course is paid and your seat is reserved.\n\nJoin the course Telegram group for the start date, lessons and updates:\n${cg}\n\nAny problem? Reply to this email or message me on Telegram (t.me/KovKunthor) or facebook.com/khdepotads.\n\nKunthor, Khmer Depot Ads`,
          html: `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;color:#0B1F3A"><h2 style="color:#1D4872">Your seat is reserved 🎉</h2><p>Hi ${nm},</p><p>Thank you! Your $19.50 preregistration for the <b>AI Video Editing Course</b> is paid.</p><p>Join the course Telegram group for the start date, lessons and updates:</p><p style="text-align:center;margin:28px 0"><a href="${cg}" style="background:#FDB604;color:#0B1F3A;padding:14px 26px;border-radius:10px;text-decoration:none;font-weight:bold">Join the course Telegram group</a></p><p style="font-size:13px;color:#555">Or open this link: ${cg}</p><p>Any problem? Reply to this email or message me on Telegram (t.me/KovKunthor) or facebook.com/khdepotads.</p><p>Kunthor<br>Khmer Depot Ads</p></div>`,
        });
        courseEmail = 'Email: group link sent ✅';
      } catch (e) { courseEmail = 'Email: FAILED, send the link yourself ❗'; console.log('[webhook] course email failed', e.message); }
    } else if (!meta.email) { courseEmail = 'Email: buyer Gmail missing ❗'; }
    else if (!cg) { courseEmail = 'Email: COURSE_TELEGRAM_GROUP_LINK not set ❗'; }
    const courseText = [
      '🎬 New paid preregistration: AI Video Editing Course' + (p.amount ? ' ($' + p.amount + ')' : ''),
      'Name: ' + (meta.name || 'not given'),
      'Phone: ' + (meta.phone || 'not given'),
      'Gmail: ' + (meta.email || 'not given'),
      'Telegram: ' + (meta.telegram || '-'),
      'Level: ' + (levels[meta.level] || '-'),
      'Goal: ' + (meta.goal || '-'),
      'Order: ' + (p.reference_id || '-'),
      'Payment ID: ' + (p.id || '-'),
      'Time: ' + when,
      courseEmail,
    ].join('\n');
    const ct = process.env.TELEGRAM_BOT_TOKEN, cc = process.env.TELEGRAM_CHAT_ID;
    if (!ct || !cc) return res.status(500).json({ error: 'telegram not configured' });
    const tr = await fetch(`https://api.telegram.org/bot${ct}/sendMessage`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: cc, text: courseText, disable_web_page_preview: true }),
    });
    if (!tr.ok) { console.log('[webhook] course telegram failed', tr.status, await tr.text()); return res.status(502).end(); }
    console.log('[webhook] course telegram sent');
    return res.status(200).json({ ok: true, product: 'course' });
  }

  // 1. Email the buyer the Telegram group link (Gmail SMTP with an App Password).
  let emailNote = 'Email: not set up';
  const gUser = process.env.GMAIL_USER, gPass = process.env.GMAIL_APP_PASSWORD;
  // Clean the group link: remove spaces/quotes and make sure it starts with https:// so Gmail makes it clickable.
  let group = String(process.env.TELEGRAM_GROUP_LINK || '').trim().replace(/^["'<]+|["'>]+$/g, '').replace(/\s+/g, '');
  if (group && !/^https?:\/\//i.test(group)) group = 'https://' + group.replace(/^\/+/, '');
  group = group.replace(/^http:\/\//i, 'https://');
  const guide = 'https://kunthor-edit.vercel.app/install';
  console.log('[webhook] group link format', { startsWithHttps: group.startsWith('https://'), host: (group.match(/^https:\/\/([^/]+)/) || [])[1] || null });
  if (gUser && gPass && group && meta.email) {
    try {
      const mail = nodemailer.createTransport({ service: 'gmail', auth: { user: gUser, pass: String(gPass).replace(/\s+/g, '') } });
      await mail.sendMail({
        from: `"Khmer Depot Ads" <${gUser}>`,
        to: meta.email,
        subject: 'Your Kunthor Edit Style Menu order: join the Telegram group',
        text: `Hi ${meta.name || ''},\n\nThank you for your order. Your payment was received.\n\n1. Join the Telegram group and download the Style Menu ZIP file (do not unzip it):\n${group}\n\n2. Follow the install guide, in Khmer and English:\n${guide}\n\nIf you have any problem, reply to this email or message me on Telegram (t.me/KovKunthor) or facebook.com/khdepotads.\n\nKunthor, Khmer Depot Ads`,
        html: `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;color:#0B1F3A"><h2 style="color:#1D4872">Thank you for your order!</h2><p>Hi ${String(meta.name || '').replace(/[<>&]/g, '')},</p><p>Your payment was received.</p><p><b>1.</b> Join the Telegram group and download the Style Menu ZIP file (do not unzip it):</p><p style="text-align:center;margin:28px 0"><a href="${group}" style="background:#FDB604;color:#0B1F3A;padding:14px 26px;border-radius:10px;text-decoration:none;font-weight:bold">Join the Telegram group</a></p><p style="font-size:13px;color:#555">Or open this link: ${group}</p><p><b>2.</b> Follow the install guide, in Khmer and English:</p><p style="text-align:center;margin:28px 0"><a href="${guide}" style="background:#1D4872;color:#ffffff;padding:14px 26px;border-radius:10px;text-decoration:none;font-weight:bold">Open the install guide</a></p><p style="font-size:13px;color:#555">Or open this link: ${guide}</p><p>If you have any problem, reply to this email or message me on Telegram (t.me/KovKunthor) or facebook.com/khdepotads.</p><p>Kunthor<br>Khmer Depot Ads</p></div>`,
      });
      emailNote = 'Email: group link sent ✅';
      console.log('[webhook] email sent');
    } catch (e) {
      emailNote = 'Email: FAILED, send the link yourself ❗';
      console.log('[webhook] email failed', e.message);
    }
  } else if (!meta.email) { emailNote = 'Email: buyer Gmail missing ❗'; }

  const text = [
    '✅ New order paid' + (p.amount ? ': $' + p.amount : ''),
    'Name: ' + (meta.name || 'not given'),
    'Gmail: ' + (meta.email || 'not given'),
    'Order: ' + (p.reference_id || '-'),
    'Payment ID: ' + (p.id || '-'),
    emailNote,
  ].join('\n');

  const token = process.env.TELEGRAM_BOT_TOKEN, chat = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chat) return res.status(500).json({ error: 'telegram not configured' }); // CutLuy will retry
  const t = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chat, text, disable_web_page_preview: true }),
  });
  if (!t.ok) { console.log('[webhook] telegram failed', t.status, await t.text()); return res.status(502).end(); }
  console.log('[webhook] telegram sent');
  return res.status(200).json({ ok: true });
};
