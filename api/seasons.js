import { supabase } from "./_supabase.js";
import { groupOf } from "./_members.js";

// Every season and collection number found so far for one group, for the collection ranker.
export default async function handler(req, res) {
  const artist = groupOf(req.query.artist);
  if (!artist) return res.status(400).json({ error: "unknown artist" });
  try {
    const r = await supabase(`collection_index?select=season,collection_no,members&artist=eq.${artist}&members=gte.2&limit=5000`);
    if (!r.ok) throw new Error(`supabase ${r.status}`);
    res.setHeader("Cache-Control", "public, s-maxage=600, stale-while-revalidate=3600");
    res.status(200).json({ collections: await r.json() });
  } catch (e) {
    res.setHeader("Cache-Control", "no-store");
    res.status(502).json({ error: String(e.message || e) });
  }
}
