// The visitor's country, from Vercel's IP geolocation header. Used to pre-select the country
// picker; nothing is stored here.
export default function handler(req, res) {
  const c = String(req.headers["x-vercel-ip-country"] || "").toUpperCase();
  res.setHeader("Cache-Control", "private, no-store");
  res.status(200).json({ country: /^[A-Z]{2}$/.test(c) ? c : null });
}
