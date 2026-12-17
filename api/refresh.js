// Runs a chain refresh. Vercel's cron calls this once a day (see vercel.json); you can
// also open /api/refresh yourself to fetch new objekts right away.

import { refresh } from "./_scan.js";

export const config = { maxDuration: 60 };

export default async function handler(req, res) {
  try {
    const result = await refresh(50_000);
    res.setHeader("Cache-Control", "no-store");
    res.status(200).json(result);
  } catch (e) {
    res.setHeader("Cache-Control", "no-store");
    res.status(502).json({ error: String(e?.message || e) });
  }
}
