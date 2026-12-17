// Finds the newest idntt objekt for each member from the Base chain.
//
// 1. Asks the chain for the most recent mint on COSMO's objekt contract, to learn the
//    newest token id. This needs only a handful of small RPC calls.
// 2. Token ids are handed out in increasing order, so it then counts down from that id,
//    reading each token's metadata from COSMO's public metadata endpoint (the one
//    Apollo's indexer uses). No more RPC calls are needed for this part.
// 3. Keeps the first idntt objekt it sees per member, i.e. the most recently minted one.
//
// The result is cached on Vercel's CDN for 6 hours.

export const config = { maxDuration: 60 };

const OBJEKT = "0xfff1b07ea8439d571c35dd36e942c66e3f63f56c"; // objekt proxy on Base mainnet
const TRANSFER = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
const ZERO_TOPIC = "0x" + "0".repeat(64);
const METADATA = "https://api.cosmo.fans/bff/v3/objekts/nft-metadata/";

const RPC = process.env.BASE_RPC_URL || "https://mainnet.base.org";
const MEMBERS_WANTED = Number(process.env.MEMBERS_WANTED || 24);
const MAX_TOKENS = Number(process.env.MAX_TOKENS || 6000); // tokens to look at per refresh
const CONCURRENCY = Number(process.env.CONCURRENCY || 12);
const SKIP_CLASSES = new Set(["Unit", "Welcome", "Zero"]);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const hex = (n) => "0x" + n.toString(16);

// one JSON-RPC call, waiting and retrying when the node says "too many requests"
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
    if (!res.ok || !json) throw new Error(`rpc ${res.status}${res.status === 401 || res.status === 403 ? " (check BASE_RPC_URL)" : ""}`);
    return json.result;
  }
  throw new Error("rpc 429 (rate limited, try again in a minute)");
}

// newest minted token id: look back through recent blocks in small steps
async function newestTokenId() {
  const latest = parseInt(await rpc("eth_blockNumber", []), 16);
  let span = 10; // Alchemy's free plan only allows 10-block log queries
  let canWiden = true;
  let to = latest;
  for (let step = 0; step < 150; step++) {
    const from = Math.max(0, to - span + 1);
    let logs;
    try {
      logs = await rpc("eth_getLogs", [
        { address: OBJEKT, topics: [TRANSFER, ZERO_TOPIC], fromBlock: hex(from), toBlock: hex(to) },
      ]);
    } catch (e) {
      if (span > 10) {
        // the node refused the wider range: stay at 10 blocks from now on
        span = 10;
        canWiden = false;
        continue;
      }
      throw e;
    }
    if (logs.length) {
      return logs.map((l) => BigInt(l.topics[3])).reduce((a, b) => (b > a ? b : a));
    }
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
      if (res.status === 404) return null; // gap in token ids, or metadata not ready yet
      if (res.status === 429) await sleep(1500 * (attempt + 1));
    } catch {}
    await sleep(300 * (attempt + 1));
  }
  return null;
}

const trait = (m, name) => m?.attributes?.findLast?.((a) => a.trait_type === name)?.value;

export default async function handler(req, res) {
  const started = Date.now();
  const deadline = started + 50_000;
  const members = {};
  let checked = 0;

  try {
    let id = await newestTokenId();
    const newest = id;

    while (checked < MAX_TOKENS && Date.now() < deadline && id > 0n) {
      const batch = [];
      for (let k = 0; k < CONCURRENCY && id > 0n; k++, id--) batch.push(id.toString());
      const metas = await Promise.all(batch.map(metadata));
      checked += batch.length;
      metas.forEach((m, k) => {
        if (!m) return;
        if (String(trait(m, "Artist")).toLowerCase() !== "idntt") return;
        const cls = trait(m, "Class");
        if (SKIP_CLASSES.has(cls)) return;
        const member = trait(m, "Member");
        if (!member || members[member.toLowerCase()]) return;
        if (typeof m.image !== "string" || !m.image.startsWith("https://")) return;
        members[member.toLowerCase()] = {
          member,
          collectionId: String(m.name || "").replace(/ #\d+$/, ""),
          season: trait(m, "Season") || "",
          collectionNo: trait(m, "Collection") || "",
          class: cls || "",
          image: m.image,
          thumb: m.image.replace(/\/(4x|original)\//, "/thumbnail/"),
          background: m.background_color || "",
          tokenId: batch[k],
        };
      });
      if (Object.keys(members).length >= MEMBERS_WANTED) break;
    }

    res.setHeader("Cache-Control", "public, s-maxage=21600, stale-while-revalidate=86400");
    res.status(200).json({
      updatedAt: new Date().toISOString(),
      members,
      stats: {
        found: Object.keys(members).length,
        newestToken: newest.toString(),
        tokensChecked: checked,
        ms: Date.now() - started,
      },
    });
  } catch (e) {
    res.setHeader("Cache-Control", "no-store");
    res.status(502).json({ error: String(e?.message || e), members });
  }
}
