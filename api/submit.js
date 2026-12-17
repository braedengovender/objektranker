import { createHash } from "node:crypto";
import { supabase } from "./_supabase.js";

const MEMBERS = new Set(
  "DoHun HeeJu SunJae TaeIn JaeYoung JuHo JiWoon HwanHee CheongMyeong Towa KyuHyuk NuRi SeongJun YeJoon GyeongBeen EunSoo GiWoong JooHeon GyungHo EunChan EunSung DoHyung GyeongRyul JiHoo".split(" "),
);
const POOLS = new Set(["all", "unevermet", "yesweare", "itsnotover", "new"]);

// Saves one finished ranking. The country is the one the visitor picked, falling back to
// Vercel's IP country. A hashed IP (never the IP itself) limits each visitor to one
// submission a minute.
export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "method" });
  const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};

  const ranking = Array.isArray(body.ranking) ? body.ranking : [];
  const unique = new Set(ranking);
  if (ranking.length < 2 || unique.size !== ranking.length || !ranking.every((m) => MEMBERS.has(m))) {
    return res.status(400).json({ error: "invalid ranking" });
  }
  const ipCountry = String(req.headers["x-vercel-ip-country"] || "").toUpperCase();
  const picked = String(body.country || "").toUpperCase();
  const country = /^[A-Z]{2}$/.test(picked) ? picked : /^[A-Z]{2}$/.test(ipCountry) ? ipCountry : null;
  const pool = POOLS.has(body.pool) ? body.pool : "all";

  const ip = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim();
  const voter = createHash("sha256").update(ip + (process.env.HASH_SALT || "idntt")).digest("hex").slice(0, 32);

  try {
    const since = new Date(Date.now() - 60_000).toISOString();
    const recent = await supabase(`rankings?select=id&voter=eq.${voter}&created_at=gte.${since}&limit=1`);
    if (recent.ok && (await recent.json()).length) return res.status(429).json({ error: "slow down" });

    const r = await supabase("rankings", {
      method: "POST",
      headers: { prefer: "return=minimal" },
      body: JSON.stringify({ ranking, country, pool, voter }),
    });
    if (!r.ok) throw new Error(`supabase ${r.status}`);
    res.status(201).json({ ok: true });
  } catch (e) {
    res.status(502).json({ error: String(e.message || e) });
  }
}
