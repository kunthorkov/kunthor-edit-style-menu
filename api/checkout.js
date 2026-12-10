// Vercel serverless function: creates a CutLuy payment and returns its hosted checkout URL.
// The secret key (ck_live_...) stays on the server. Env var: CUTLUY_API_KEY.
const { getPricing } = require('./_pricing');
module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'method not allowed' });

  const key = process.env.CUTLUY_API_KEY || process.env.PAYWAY_API_KEY;
  if (!key) return res.status(500).json({ error: 'payment is not configured' });

  const body = req.body || {};
  const name = String(body.name || '').trim().slice(0, 60);
  const email = String(body.email || '').trim().slice(0, 100);
  if (!name || !email) return res.status(400).json({ error: 'name and email are required' });

  // Price is decided on the server: $4.99 for the first 50 buyers, then $9.99.
  const amount = (await getPricing()).price;
  const reference = 'KTE' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

  try {
    const r = await fetch('https://cutluy.com/v1/payments', {
      method: 'POST',
      headers: {
        'Authorization': 'Bearer ' + key,
        'Content-Type': 'application/json',
        'Idempotency-Key': reference,
      },
      body: JSON.stringify({ amount, reference_id: reference, metadata: { name, email } }),
    });
    const j = await r.json().catch(() => ({}));
    console.log('[checkout] cutluy response', r.status, { id: j.id, status: j.status, hasCheckoutUrl: !!j.checkout_url, error: j.error || j.message });
    if (!r.ok || !j.checkout_url) return res.status(502).json({ error: 'could not create payment' });
    return res.status(200).json({ checkout_url: j.checkout_url, id: j.id });
  } catch (e) {
    console.log('[checkout] error', e.message);
    return res.status(502).json({ error: 'could not reach the payment provider' });
  }
};
