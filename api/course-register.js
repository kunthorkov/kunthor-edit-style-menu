// AI Video Editing short course: creates a $19.5 CutLuy KHQR payment and returns the QR to /course.
// Uses the same CutLuy key as the Style Menu. Course payments use the reference prefix "AEC"
// and metadata.product = "course", so the webhook and the early-bird counter can tell them apart.
const COURSE_PRICE = 19.5;
const LEVELS = ['beginner', 'some', 'experienced'];
const clean = (v, max) => String(v || '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max);

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'method not allowed' });
  const key = process.env.CUTLUY_API_KEY || process.env.PAYWAY_API_KEY;
  if (!key) return res.status(500).json({ ok: false, error: 'payment is not configured' });

  const body = req.body || {};
  if (body.website) return res.status(400).json({ ok: false, error: 'rejected' }); // spam trap
  const name = clean(body.name, 80);
  const phone = clean(body.phone, 40);
  const email = clean(body.email, 100);
  if (!name || phone.replace(/\D/g, '').length < 8 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ ok: false, error: 'name, phone and email are required' });

  const metadata = {
    product: 'course',
    name,
    phone,
    email,
    telegram: clean(body.telegram, 60),
    level: LEVELS.includes(body.level) ? body.level : 'beginner',
    goal: clean(body.goal, 300),
  };
  const reference = 'AEC' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

  try {
    const r = await fetch('https://cutluy.com/v1/payments', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json', 'Idempotency-Key': reference },
      body: JSON.stringify({ amount: COURSE_PRICE, reference_id: reference, metadata }),
    });
    const j = await r.json().catch(() => ({}));
    console.log('[course] cutluy response', r.status, { id: j.id, status: j.status, hasQr: !!j.qr_string, error: j.error || j.message });
    if (!r.ok || !j.id) return res.status(502).json({ ok: false, error: 'could not create payment' });
    return res.status(200).json({ ok: true, id: j.id, amount: j.amount, qr_string: j.qr_string, checkout_url: j.checkout_url, expires_at: j.expires_at });
  } catch (e) {
    console.log('[course] error', e.message);
    return res.status(502).json({ ok: false, error: 'could not reach the payment provider' });
  }
};
