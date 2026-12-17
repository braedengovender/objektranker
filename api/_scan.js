// Reads idntt objekts from the Base chain into the database, like a tiny version of
// Apollo's indexer.
//
// - COSMO's objekt contract hands out token ids in increasing order, so the newest
//   mint's id (from one recent Transfer-from-0x0 log) tells us where to start.
// - Each token's metadata comes from COSMO's public metadata endpoint, the one
//   Apollo's indexer uses.
// - Every refresh reads only tokens minted since the last refresh, then spends any
//   time left going further back for members that haven't been found yet.

import { supabase } from "./_supabase.js";
import { ARTIST_KEYS, GROUPS } from "./_members.js";

const OBJEKT = "0xfff1b07ea8439d571c35dd36e942c66e3f63f56c"; // objekt proxy on Base mainnet
const TRANSFER = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
const ZERO_TOPIC = "0x" + "0".repeat(64);
const METADATA = "https://api.cosmo.fans/bff/v3/objekts/nft-metadata/";
const RPC = process.env.BASE_RPC_URL || "https://mainnet.base.org";
const CONCURRENCY = Number(process.env.CONCURRENCY || 24);
const SKIP_CLASSES = new Set(["Unit", "Welcome", "Zero"]); // not used for a member's main card
const STRIDE = BigInt(process.env.BACKFILL_STRIDE || 15); // going back through history, look at every Nth token
export const MEMBERS = Object.values(GROUPS).flat();

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const hex = (n) => "0x" + n.toString(16);
const trait = (m, name) => m?.attributes?.findLast?.((a) => a.trait_type === name)?.value;

async function rpc(method, params) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const res = await fetch(RPC, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    });
    const json = await res.json().catch(() => null);
    const message = json?.error?.message || "";
    if (res.status === 429 || /rate|too many|exceeded|capacity/i.test(message)) {
      await sleep(1000 * (attempt + 1));
      continue;
    }
    if (json?.error) throw new Error(message || `rpc ${res.status}`);
    if (!res.ok || !json) throw new Error(`rpc ${res.status}`);
    return json.result;
  }
  throw new Error("rpc rate limited");
}

async function newestTokenId() {
  const latest = parseInt(await rpc("eth_blockNumber", []), 16);
  let span = 10, canWiden = true, to = latest;
  for (let step = 0; step < 150; step++) {
    const from = Math.max(0, to - span + 1);
    let logs;
    try {
      logs = await rpc("eth_getLogs", [
        { address: OBJEKT, topics: [TRANSFER, ZERO_TOPIC], fromBlock: hex(from), toBlock: hex(to) },
      ]);
    } catch (e) {
      if (span > 10) { span = 10; canWiden = false; continue; }
      throw e;
    }
    if (logs.length) return logs.map((l) => BigInt(l.topics[3])).reduce((a, b) => (b > a ? b : a));
    to = from - 1;
    if (canWiden && span < 500) span *= 2;
  }
  throw new Error("no recent mints found");
}

async function metadata(tokenId) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(METADATA + tokenId, { headers: { accept: "application/json" } });
      if (res.ok) return await res.json();
      if (res.status === 404) return null;
      if (res.status === 429) await sleep(1500 * (attempt + 1));
    } catch {}
    await sleep(300 * (attempt + 1));
  }
  return null;
}

function toRow(m, tokenId) {
  const artist = ARTIST_KEYS[String(trait(m, "Artist")).toLowerCase()];
  if (!artist) return null;
  const cls = trait(m, "Class");
  // an objekt can carry several Member traits (unit objekts, some Doubles); use the real member names
  const all = (m.attributes || []).filter((a) => a.trait_type === "Member").map((a) => String(a.value));
  const known = [...new Set(all.map((v) => MEMBERS.find((x) => x.toLowerCase() === v.toLowerCase())).filter(Boolean))];
  const member = known[0] || all[0];
  const unitName = cls === "Unit" ? all.find((v) => / x /i.test(v)) || known.join(" x ") : "";
  if (!member || typeof m.image !== "string" || !m.image.startsWith("https://")) return null;
  return {
    artist,
    member,
    collectionId: String(m.name || "").replace(/ #\d+$/, ""),
    season: trait(m, "Season") || "",
    collectionNo: trait(m, "Collection") || "",
    class: cls || "",
    image: m.image,
    background: m.background_color || "",
    tokenId: String(tokenId),
    members: known.length > 1 ? known.join(",") : "",
    unitName,
  };
}

const SWEEP = BigInt(process.env.SWEEP_RADIUS || 120);

// which of these collection ids the catalogue doesn't have yet
async function unknownCollections(ids) {
  const out = new Set(ids);
  for (let i = 0; i < ids.length; i += 40) {
    const part = ids.slice(i, i + 40);
    const list = part.map((x) => `"${String(x).replace(/["\\]/g, "")}"`).join(",");
    const r = await supabase(`collections?select=collection_id&collection_id=in.(${encodeURIComponent(list)})`);
    if (!r.ok) return new Set(); // if the check fails, skip sweeping this run
    for (const c of await r.json()) out.delete(c.collection_id);
  }
  return out;
}

// walk token ids downward from `start` (inclusive) to `stop` (exclusive) until the deadline
async function walk(start, stop, deadline, onRow, step = 1n) {
  let id = start, checked = 0;
  while (id > stop && Date.now() < deadline) {
    const batch = [];
    for (let k = 0; k < CONCURRENCY && id > stop; k++, id -= step) batch.push(id);
    const metas = await Promise.all(batch.map((t) => metadata(t.toString())));
    checked += batch.length;
    metas.forEach((m, k) => { const row = m && toRow(m, batch[k]); if (row) onRow(row); });
    if (onRow.done?.()) break;
  }
  return { lowest: id + step, checked };
}

async function json(r) { if (!r.ok) throw new Error(`supabase ${r.status}: ${await r.text()}`); return r.json(); }

export async function loadObjekts() {
  return json(await supabase("objekts?select=member,token_id,data,updated_at"));
}

// Runs one refresh if no other one is running. Returns a summary.
export async function refresh(budgetMs = 50_000) {
  const started = Date.now();
  const deadline = started + budgetMs;

  // take the lock for this run
  const lockUntil = new Date(started + budgetMs + 10_000).toISOString();
  const locked = await json(await supabase(
    `scan_state?id=eq.1&running_until=lt.${new Date(started).toISOString()}`,
    { method: "PATCH", headers: { prefer: "return=representation" }, body: JSON.stringify({ running_until: lockUntil }) },
  ));
  if (!locked.length) return { skipped: "another refresh is running" };
  const state = locked[0];

  try {
    const existing = Object.fromEntries((await loadObjekts()).map((r) => [r.member.toLowerCase(), r]));
    const found = {};
    const collections = {};
    const seeds = []; // first copy seen this run of each collection: a possible new find
    const keep = (row) => {
      if (!collections[row.collectionId]) { collections[row.collectionId] = row; seeds.push(row); }
      if (SKIP_CLASSES.has(row.class)) return;
      const key = row.member.toLowerCase();
      const best = found[key] || existing[key];
      if (!best || BigInt(row.tokenId) > BigInt(best.token_id ?? best.tokenId)) found[key] = row;
    };
    const missing = () => MEMBERS.filter((m) => !existing[m.toLowerCase()] && !found[m.toLowerCase()]);

    const newest = await newestTokenId();
    const prevNewest = state.newest ? BigInt(state.newest) : null;

    // 1. tokens minted since last time (or everything, newest first, on the first run)
    const phase1Deadline = prevNewest ? started + budgetMs * 0.6 : deadline;
    const p1 = await walk(newest, prevNewest ?? 0n, phase1Deadline, keep);
    let backfill = state.backfill ? BigInt(state.backfill) : p1.lowest;
    if (!prevNewest) backfill = p1.lowest;

    // 2. go further back through history with the time left, to find every collection.
    // Each pass looks at every STRIDE-th token; when a pass reaches the first token, the next
    // pass starts again from the newest one shifted by one, so over STRIDE passes every token
    // gets looked at and even collections with very few copies are found.
    let p2 = { checked: 0 };
    let pass = Number(state.pass || 0);
    if (backfill <= STRIDE) {
      pass = (pass + 1) % Number(STRIDE);
      backfill = newest - BigInt(pass) + 1n;
    }
    const sweepTime = Math.min(15_000, budgetMs * 0.3);
    if (Date.now() < deadline - sweepTime && backfill > 1n) {
      p2 = await walk(backfill - 1n, 0n, deadline - sweepTime, keep, STRIDE);
      backfill = p2.lowest;
    }

    // 3. neighbour sweep: copies of one release are minted around the same time, so when this run
    // finds a collection the catalogue doesn't have yet, check every token close to it. That finds
    // the other members' versions of rare objekts (events, specials, units) far sooner than the
    // 1-in-STRIDE backfill would. Uses only COSMO's free metadata, never the Alchemy quota.
    let p3 = { checked: 0, sweeps: 0 };
    const fresh = await unknownCollections(seeds.map((r) => r.collectionId)).catch(() => new Set());
    const done = [];
    // rare classes first: the common First/Basic sets turn up on their own anyway
    const common = (r) => (r.class === "First" || r.class === "Basic" ? 1 : 0);
    for (const row of [...seeds].sort((a, b) => common(a) - common(b))) {
      if (Date.now() >= deadline - 2_000 || p3.sweeps >= 4) break;
      if (!fresh.has(row.collectionId)) continue;
      const t = BigInt(row.tokenId);
      if (done.some((d) => (t > d ? t - d : d - t) < SWEEP)) continue; // already swept near here
      done.push(t);
      const r = await walk(t + SWEEP, t - SWEEP - 1n > 0n ? t - SWEEP - 1n : 0n, deadline - 1_000, keep);
      p3.checked += r.checked; p3.sweeps++;
    }

    const rows = Object.values(found).map((d) => ({ member: d.member, token_id: Number(d.tokenId), data: d, updated_at: new Date().toISOString() }));
    const coll = Object.values(collections).map((d) => ({
      collection_id: d.collectionId, artist: d.artist, member: d.member, season: d.season, collection_no: d.collectionNo,
      class: d.class, image: d.image, background: d.background,
      ...(d.members || d.unitName ? { members: d.members || null, unit_name: d.unitName || null } : {}),
    }));
    if (coll.length) {
      const send = (body) => supabase("collections?on_conflict=collection_id", {
        method: "POST",
        headers: { prefer: "resolution=merge-duplicates,return=minimal" }, // also fixes rows saved earlier with the wrong member
        body: JSON.stringify(body),
      });
      // PostgREST needs every row to have the same keys
      const keys = coll.some((c) => "members" in c);
      let r = await send(keys ? coll.map((c) => ({ members: null, unit_name: null, ...c })) : coll);
      // if supabase-update-5.sql hasn't been run yet, save without the unit columns (and skip unit objekts)
      if (!r.ok && keys) {
        const t = await r.text();
        if (!/members|unit_name|column/i.test(t)) throw new Error(`supabase ${r.status}: ${t}`);
        const plain = coll.filter((c) => c.class !== "Unit").map(({ members, unit_name, ...c }) => c);
        r = plain.length ? await send(plain) : { ok: true };
      }
      if (!r.ok) throw new Error(`supabase ${r.status}: ${await r.text()}`);
    }
    if (rows.length) {
      await json(await supabase("objekts?on_conflict=member", {
        method: "POST",
        headers: { prefer: "resolution=merge-duplicates,return=representation" },
        body: JSON.stringify(rows),
      }));
    }
    await supabase("scan_state?id=eq.1", {
      method: "PATCH",
      body: JSON.stringify({
        newest: newest.toString(), // newest-first: a gap of older tokens is skipped, since only the latest matter
        backfill: backfill.toString(),
        pass,
        scanned_at: new Date().toISOString(),
        running_until: new Date(0).toISOString(),
      }),
    });
    return { updated: rows.map((r) => r.member), newCollections: coll.length, checked: p1.checked + p2.checked + p3.checked, sweeps: p3.sweeps, scannedBackTo: backfill.toString(), pass, stillMissing: missing(), ms: Date.now() - started };
  } catch (e) {
    await supabase("scan_state?id=eq.1", { method: "PATCH", body: JSON.stringify({ running_until: new Date(0).toISOString() }) });
    throw e;
  }
}
