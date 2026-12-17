import { supabase } from "./_supabase.js";
import { MEMBERS } from "./_scan.js";

// Every collection of one member the scanner has seen on the Base chain.
export default async function handler(req, res) {
  const member = MEMBERS.find((m) => m.toLowerCase() === String(req.query.member || "").toLowerCase());
  if (!member) return res.status(400).json({ error: "unknown member" });
  try {
    const r = await supabase(
      `collections?select=collection_id,season,collection_no,class,image&member=ilike.${encodeURIComponent(member)}&limit=1000`,
    );
    if (!r.ok) throw new Error(`supabase ${r.status}`);
    const rows = await r.json();
    res.setHeader("Cache-Control", "public, s-maxage=600, stale-while-revalidate=3600");
    res.status(200).json({
      member,
      collections: rows.map((c) => ({ collectionId: c.collection_id, season: c.season, collectionNo: c.collection_no, class: c.class, image: c.image })),
    });
  } catch (e) {
    res.setHeader("Cache-Control", "no-store");
    res.status(502).json({ error: String(e.message || e) });
  }
}
