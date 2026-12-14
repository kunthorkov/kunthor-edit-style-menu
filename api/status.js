// Returns the real status of a CutLuy payment, so the thank-you message cannot be faked with a URL.
module.exports = async (req, res) => {
  const id = String((req.query && req.query.id) || '').slice(0, 100);
  const key = process.env.CUTLUY_API_KEY || process.env.PAYWAY_API_KEY;
  if (!id || !/^[A-Za-z0-9_-]+$/.test(id)) return res.status(400).json({ error: 'bad id' });
  if (!key) return res.status(500).json({ error: 'not configured' });
  try {
    const r = await fetch('https://cutluy.com/v1/payments/' + encodeURIComponent(id), { headers: { Authorization: 'Bearer ' + key } });
    const j = await r.json().catch(() => ({}));
    console.log('[status]', r.status, j.status);
    if (!r.ok) return res.status(404).json({ status: 'unknown' });
    const product = (String(j.reference_id || '').startsWith('AEC') || (j.metadata && j.metadata.product === 'course')) ? 'course' : 'premium';
    return res.status(200).json({ status: j.status || 'unknown', product });
  } catch (e) {
    return res.status(502).json({ status: 'unknown' });
  }
};
