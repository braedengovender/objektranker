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

const OBJEKT = "0xfff1b07ea8439d571c35dd36e942c66e3f63f56c"; // objekt proxy on Base mainnet
const TRANSFER = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
const ZERO_TOPIC = "0x" + "0".repeat(64);
const METADATA = "https://api.cosmo.fans/bff/v3/objekts/nft-metadata/";
const RPC = process.env.BASE_RPC_URL || "https://mainnet.base.org";
const CONCURRENCY = Number(process.env.CONCURRENCY || 24);
const SKIP_CLASSES = new Set(["Unit", "Welcome", "Zero"]); // not used for a member's main card
const STRIDE = BigInt(process.env.BACKFILL_STRIDE || 15); // going back through history, look at every Nth token
export const MEMBERS = "DoHun HeeJu SunJae TaeIn JaeYoung JuHo JiWoon HwanHee CheongMyeong Towa KyuHyuk NuRi SeongJun YeJoon GyeongBeen EunSoo GiWoong JooHeon GyungHo EunChan EunSung DoHyung GyeongRyul JiHoo".split(" ");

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
  if (String(trait(m, "Artist")).toLowerCase() !== "idntt") return null;
  const cls = trait(m, "Class");
  if (cls === "Unit") return null;
  const member = trait(m, "Member");
  if (!member || typeof m.image !== "string" || !m.image.startsWith("https://")) return null;
  return {
    member,
    collectionId: String(m.name || "").replace(/ #\d+$/, ""),
    season: trait(m, "Season") || "",
    collectionNo: trait(m, "Collection") || "",
    class: cls || "",
    image: m.image,
    background: m.background_color || "",
    tokenId: String(tokenId),
  };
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
    const keep = (row) => {
      if (!collections[row.collectionId]) collections[row.collectionId] = row;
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

    // 2. go further back through history with the time left, to find every collection
    let p2 = { checked: 0 };
    if (Date.now() < deadline && backfill > 1n) {
      p2 = await walk(backfill - 1n, 0n, deadline, keep, STRIDE);
      backfill = p2.lowest;
    }

    const rows = Object.values(found).map((d) => ({ member: d.member, token_id: Number(d.tokenId), data: d, updated_at: new Date().toISOString() }));
    const coll = Object.values(collections).map((d) => ({
      collection_id: d.collectionId, member: d.member, season: d.season, collection_no: d.collectionNo,
      class: d.class, image: d.image, background: d.background,
    }));
    if (coll.length) {
      const r = await supabase("collections?on_conflict=collection_id", {
        method: "POST",
        headers: { prefer: "resolution=ignore-duplicates,return=minimal" },
        body: JSON.stringify(coll),
      });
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
        scanned_at: new Date().toISOString(),
        running_until: new Date(0).toISOString(),
      }),
    });
    return { updated: rows.map((r) => r.member), newCollections: coll.length, checked: p1.checked + p2.checked, scannedBackTo: backfill.toString(), stillMissing: missing(), ms: Date.now() - started };
  } catch (e) {
    await supabase("scan_state?id=eq.1", { method: "PATCH", body: JSON.stringify({ running_until: new Date(0).toISOString() }) });
    throw e;
  }
}
