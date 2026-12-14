// Gives the course Telegram group link, but only for a paid course payment.
// Env: COURSE_TELEGRAM_GROUP_LINK, CUTLUY_API_KEY.
function cleanLink(v) {
  let g = String(v || '').trim().replace(/^["'<]+|["'>]+$/g, '').replace(/\s+/g, '');
  if (g && !/^https?:\/\//i.test(g)) g = 'https://' + g.replace(/^\/+/, '');
  return g.replace(/^http:\/\//i, 'https://');
}
module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const id = String((req.query && req.query.id) || '').slice(0, 100);
  const key = process.env.CUTLUY_API_KEY || process.env.PAYWAY_API_KEY;
  const link = cleanLink(process.env.COURSE_TELEGRAM_GROUP_LINK);
  if (!id || !/^[A-Za-z0-9_-]+$/.test(id)) return res.status(400).json({ error: 'bad id' });
  if (!key || !link) return res.status(500).json({ error: 'not configured' });
  try {
    const r = await fetch('https://cutluy.com/v1/payments/' + encodeURIComponent(id), { headers: { Authorization: 'Bearer ' + key } });
    if (!r.ok) return res.status(404).json({ error: 'not found' });
    const p = await r.json();
    const st = String(p.status || '').toLowerCase();
    const isCourse = String(p.reference_id || '').startsWith('AEC') || (p.metadata && p.metadata.product === 'course');
    if (!isCourse || !(st === 'paid' || st === 'completed')) return res.status(403).json({ error: 'not paid' });
    return res.status(200).json({ link });
  } catch (e) {
    return res.status(502).json({ error: 'could not check payment' });
  }
};
module.exports.cleanLink = cleanLink;
