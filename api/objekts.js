// The objekt list the site shows. Served straight from the database, so it loads
// instantly; when the data is over an hour old, a chain refresh runs in the
// background after the response has been sent.

import { waitUntil } from "@vercel/functions";
import { loadObjekts, refresh } from "./_scan.js";
import { supabase } from "./_supabase.js";

export const config = { maxDuration: 60 };

const STALE_MS = 60 * 60 * 1000;

export default async function handler(req, res) {
  try {
    let rows = await loadObjekts();
    const stateRes = await supabase("scan_state?id=eq.1&select=scanned_at");
    const scannedAt = stateRes.ok ? (await stateRes.json())[0]?.scanned_at : null;

    if (!rows.length) {
      // very first visit: nothing stored yet, so scan now
      await refresh(50_000);
      rows = await loadObjekts();
    } else if (!scannedAt || Date.now() - Date.parse(scannedAt) > STALE_MS) {
      waitUntil(refresh(50_000).catch(() => {}));
    }

    const members = Object.fromEntries(rows.map((r) => [r.member.toLowerCase(), r.data]));
    res.setHeader("Cache-Control", "public, s-maxage=300, stale-while-revalidate=3600");
    res.status(200).json({ updatedAt: scannedAt || new Date().toISOString(), members });
  } catch (e) {
    res.setHeader("Cache-Control", "no-store");
    res.status(502).json({ error: String(e?.message || e), members: {} });
  }
}
