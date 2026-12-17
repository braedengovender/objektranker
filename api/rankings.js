import { supabase } from "./_supabase.js";
import { groupOf } from "./_members.js";

// Latest 1,000 rankings of one group for the leaderboard and the recent feed.
export default async function handler(req, res) {
  const artist = groupOf(req.query.artist) || "idntt";
  try {
    const r = await supabase(
      `rankings?select=ranking,country,pool,created_at&artist=eq.${artist}&order=created_at.desc&limit=1000`,
    );
    if (!r.ok) throw new Error(`supabase ${r.status}`);
    res.setHeader("Cache-Control", "public, s-maxage=10, stale-while-revalidate=30");
    res.status(200).json({ rankings: await r.json() });
  } catch (e) {
    res.setHeader("Cache-Control", "no-store");
    res.status(502).json({ error: String(e.message || e) });
  }
}
