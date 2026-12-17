import { supabase } from "./_supabase.js";
import { GROUPS, groupOf } from "./_members.js";

const ALL = Object.values(GROUPS).flat();

// Collections the scanner has seen: every one of a member (?member=JiWoon), or every
// member's version of one collection (?artist=idntt&season=Autumn26&no=105Z), or a whole
// group's (?artist=tripleS) for the objekt browser.
export default async function handler(req, res) {
  let filter;
  let memberWide = null;
  const member = ALL.find((m) => m.toLowerCase() === String(req.query.member || "").toLowerCase());
  if (member) {
    filter = `member=ilike.${encodeURIComponent(member)}`;
    memberWide = `or=(member.ilike.${encodeURIComponent(member)},members.ilike.*${encodeURIComponent(member)}*)`;
  } else {
    const artist = groupOf(req.query.artist);
    const season = String(req.query.season || "");
    const no = String(req.query.no || "");
    if (!artist) return res.status(400).json({ error: "give a member or an artist" });
    filter = `artist=eq.${artist}`;
    if (season || no) {
      if (!/^[A-Za-z]+\d+$/.test(season) || !/^\d+[A-Za-z]?$/.test(no)) return res.status(400).json({ error: "bad season or collection number" });
      filter += `&season=eq.${season}&collection_no=eq.${no}`;
    }
  }
  try {
    // Supabase returns at most 1,000 rows at a time, so read in pages
    // Supabase returns at most 1,000 rows at a time, so read in pages (up to 40,000 rows)
    const read = async (cols, f) => {
      const rows = [];
      for (let page = 0; page < 40; page++) {
        const r = await supabase(`collections?select=${cols}&${f}&order=collection_id&limit=1000&offset=${page * 1000}`);
        if (!r.ok) return null;
        const batch = await r.json();
        rows.push(...batch);
        if (batch.length < 1000) break;
      }
      return rows;
    };
    const base = "collection_id,member,season,collection_no,class,image,background";
    // the unit columns only exist after supabase-update-5.sql; fall back to the old columns without it
    const rows = (await read(base + ",members,unit_name", memberWide || filter)) || (await read(base, filter));
    if (!rows) throw new Error("supabase read failed");
    res.setHeader("Cache-Control", "public, s-maxage=600, stale-while-revalidate=3600");
    res.status(200).json({
      collections: rows.map((c) => ({ collectionId: c.collection_id, member: c.member, season: c.season, collectionNo: c.collection_no, class: c.class, image: c.image, background: c.background, ...(c.members ? { members: c.members.split(",") } : {}), ...(c.unit_name ? { unitName: c.unit_name } : {}) })),
    });
  } catch (e) {
    res.setHeader("Cache-Control", "no-store");
    res.status(502).json({ error: String(e.message || e) });
  }
}
