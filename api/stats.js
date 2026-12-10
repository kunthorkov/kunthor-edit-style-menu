const { getPricing } = require('./_pricing');
module.exports = async (req, res) => {
  const p = await getPricing();
  res.setHeader('Cache-Control', 's-maxage=30, stale-while-revalidate=120');
  return res.status(200).json(p);
};
