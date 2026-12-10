// Vercel serverless function: builds a signed ABA PayWay purchase request.
// The API key stays on the server. Set PAYWAY_ENV=production only when live.
const crypto = require('crypto');

const SANDBOX_URL = 'https://checkout-sandbox.payway.com.kh/api/payment-gateway/v1/payments/purchase';
const LIVE_URL = 'https://checkout.payway.com.kh/api/payment-gateway/v1/payments/purchase';
const SITE = 'https://kunthor-edit-style-menu-kunthor.vercel.app';

// Order of values used for the hash (from PayWay docs). Omitted fields count as empty strings.
const HASH_ORDER = ['req_time', 'merchant_id', 'tran_id', 'amount', 'items', 'shipping', 'firstname',
  'lastname', 'email', 'phone', 'type', 'payment_option', 'return_url', 'cancel_url',
  'continue_success_url', 'return_deeplink', 'currency', 'custom_fields', 'return_params', 'payout',
  'lifetime', 'additional_params', 'google_pay_token', 'skip_success_page'];

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'method not allowed' });

  const merchantId = process.env.PAYWAY_MERCHANT_ID;
  const apiKey = process.env.PAYWAY_API_KEY;
  if (!merchantId || !apiKey) return res.status(500).json({ error: 'payment is not configured' });

  const body = req.body || {};
  const name = String(body.name || '').trim().slice(0, 60);
  const email = String(body.email || '').trim().slice(0, 100);
  const plan = String(body.plan || '');
  if (!name || !email) return res.status(400).json({ error: 'name and email are required' });

  const amount = plan.includes('9.99') ? '9.99' : '4.99';
  const parts = name.split(' ');
  const firstname = parts[0];
  const lastname = parts.slice(1).join(' ') || '-';

  const now = new Date();
  const req_time = now.toISOString().replace(/[-:T]/g, '').slice(0, 14);
  const tran_id = ('KT' + Date.now().toString(36) + crypto.randomBytes(2).toString('hex')).slice(0, 20);
  const return_url = Buffer.from(SITE + '/?paid=1').toString('base64');

  const fields = {
    req_time, merchant_id: merchantId, tran_id, amount, firstname, lastname, email,
    type: 'purchase', currency: 'USD', return_url,
  };

  const hashInput = HASH_ORDER.map((k) => (fields[k] === undefined ? '' : String(fields[k]))).join('');
  fields.hash = crypto.createHmac('sha512', apiKey).update(hashInput).digest('base64');

  const action = process.env.PAYWAY_ENV === 'production' ? LIVE_URL : SANDBOX_URL;
  return res.status(200).json({ action, fields });
};
