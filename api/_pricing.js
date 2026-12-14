// Shared early-bird logic. Files starting with _ are not public routes on Vercel.
// Sold = sales made before the website (EARLY_BIRD_SOLD_BEFORE, default 20)
//      + completed CutLuy payments of at least $1 (test payments and AI edit course payments are ignored).
const EARLY_LIMIT = 50, EARLY_PRICE = 4.99, REGULAR_PRICE = 9.99;

async function countWebsiteSales() {
  const key = process.env.CUTLUY_API_KEY || process.env.PAYWAY_API_KEY;
  if (!key) return 0;
  // Try a few query forms; CutLuy rejected limit=100 with 400. Filter by status here.
  const tries = ['?status=completed&limit=50', '?status=completed', '?limit=50', ''];
  let j = null, lastErr = '';
  for (const q of tries) {
    const r = await fetch('https://cutluy.com/v1/payments' + q, { headers: { Authorization: 'Bearer ' + key } });
    if (r.ok) { j = await r.json(); console.log('[pricing] list ok with', q || '(no params)'); break; }
    lastErr = r.status + ' ' + (await r.text()).slice(0, 200);
  }
  if (!j) throw new Error('cutluy list ' + lastErr);
  const list = Array.isArray(j) ? j : (j.data || j.payments || j.items || []);
  const isCourse = (p) => String(p.reference_id || '').startsWith('AEC') || (p.metadata && p.metadata.product === 'course') || Number(p.amount) === 19.5;
  return list.filter((p) => String(p.status || 'completed').toLowerCase() === 'completed' && Number(p.amount) >= 1 && !isCourse(p)).length;
}

async function getPricing() {
  const before = Number(process.env.EARLY_BIRD_SOLD_BEFORE ?? 20) || 0;
  let site = 0, ok = true;
  try { site = await countWebsiteSales(); } catch (e) { ok = false; console.log('[pricing] count failed', e.message); }
  const sold = before + site;
  const early = sold < EARLY_LIMIT;
  return { sold, limit: EARLY_LIMIT, left: Math.max(0, EARLY_LIMIT - sold), early, price: early ? EARLY_PRICE : REGULAR_PRICE, regular: REGULAR_PRICE, counted: ok };
}
module.exports = { getPricing };
