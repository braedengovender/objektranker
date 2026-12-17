import { supabase } from "./_supabase.js";
import { GROUPS, groupOf } from "./_members.js";

const ALL = Object.values(GROUPS).flat();

// Collections the scanner has seen: every one of a member (?member=JiWoon), or every
// member's version of one collection (?artist=idntt&season=Autumn26&no=105Z).
export default async function handler(req, res) {
  let filter;
  const member = ALL.find((m) => m.toLowerCase() === String(req.query.member || "").toLowerCase());
  if (member) {
    filter = `member=ilike.${encodeURIComponent(member)}`;
  } else {
    const artist = groupOf(req.query.artist);
    const season = String(req.query.season || "");
    const no = String(req.query.no || "");
    if (!artist || !/^[A-Za-z]+\d+$/.test(season) || !/^\d+[A-Za-z]?$/.test(no)) {
      return res.status(400).json({ error: "give a member, or an artist, season and collection number" });
    }
    filter = `artist=eq.${artist}&season=eq.${season}&collection_no=eq.${no}`;
  }
  try {
    const r = await supabase(`collections?select=collection_id,member,season,collection_no,class,image,background&${filter}&limit=1000`);
    if (!r.ok) throw new Error(`supabase ${r.status}`);
    const rows = await r.json();
    res.setHeader("Cache-Control", "public, s-maxage=600, stale-while-revalidate=3600");
    res.status(200).json({
      collections: rows.map((c) => ({ collectionId: c.collection_id, member: c.member, season: c.season, collectionNo: c.collection_no, class: c.class, image: c.image, background: c.background })),
    });
  } catch (e) {
    res.setHeader("Cache-Control", "no-store");
    res.status(502).json({ error: String(e.message || e) });
  }
}
