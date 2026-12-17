// Finds the newest idntt objekt for each member straight from the Base chain.
//
// 1. Reads mint events (Transfer from the zero address) on COSMO's objekt contract,
//    newest blocks first.
// 2. Looks up each minted token's metadata on COSMO's public metadata endpoint
//    (the same one Apollo's indexer uses).
// 3. Keeps the first idntt objekt it sees per member, i.e. the most recently minted one.
//
// The result is cached on Vercel's CDN for 6 hours, so the chain is only read a few times a day.

export const config = { maxDuration: 60 };

const OBJEKT = "0xfff1b07ea8439d571c35dd36e942c66e3f63f56c"; // objekt proxy on Base mainnet
const TRANSFER = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
const ZERO_TOPIC = "0x" + "0".repeat(64);
const METADATA = "https://api.cosmo.fans/bff/v3/objekts/nft-metadata/";

const RPC = process.env.BASE_RPC_URL || "https://mainnet.base.org";
const MEMBERS_WANTED = Number(process.env.MEMBERS_WANTED || 24);
const MAX_TOKENS = Number(process.env.MAX_TOKENS || 4000); // metadata lookups per run
const MAX_BLOCKS = Number(process.env.MAX_BLOCKS || 43200 * 30); // ~30 days of Base blocks
const CONCURRENCY = Number(process.env.CONCURRENCY || 16);
const SKIP_CLASSES = new Set(["Unit", "Welcome", "Zero"]); // group / pair cards, not one member's photo

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const hex = (n) => "0x" + n.toString(16);

async function rpc(method, params) {
  const res = await fetch(RPC, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  if (!res.ok) throw new Error(`rpc ${res.status}`);
  const json = await res.json();
  if (json.error) throw new Error(json.error.message || "rpc error");
  return json.result;
}

// eth_getLogs over a block range, halving the range when the node says it's too big
async function mintLogs(from, to) {
  try {
    return await rpc("eth_getLogs", [
      { address: OBJEKT, topics: [TRANSFER, ZERO_TOPIC], fromBlock: hex(from), toBlock: hex(to) },
    ]);
  } catch (e) {
    if (to - from < 10) throw e;
    const mid = Math.floor((from + to) / 2);
    const upper = await mintLogs(mid + 1, to);
    const lower = await mintLogs(from, mid);
    return upper.concat(lower);
  }
}

async function metadata(tokenId) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(METADATA + tokenId, { headers: { accept: "application/json" } });
      if (res.ok) return await res.json();
      if (res.status === 404) return null; // COSMO sometimes has no metadata for a few seconds after a mint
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
  let scannedBlocks = 0;

  try {
    const latest = parseInt(await rpc("eth_blockNumber", []), 16);
    const floor = latest - MAX_BLOCKS;
    let chunk = Number(process.env.LOG_CHUNK || 2000);
    let to = latest;

    scan: while (to > floor && Date.now() < deadline) {
      const from = Math.max(to - chunk + 1, floor);
      const logs = await mintLogs(from, to);
      scannedBlocks += to - from + 1;
      to = from - 1;

      // newest token first
      const ids = [...new Set(logs.map((l) => BigInt(l.topics[3])))]
        .sort((a, b) => (a < b ? 1 : a > b ? -1 : 0))
        .map(String);

      for (let i = 0; i < ids.length; i += CONCURRENCY) {
        if (Date.now() > deadline || checked >= MAX_TOKENS) break scan;
        const batch = ids.slice(i, i + CONCURRENCY);
        const metas = await Promise.all(batch.map(metadata));
        metas.forEach((m, k) => {
          if (!m) return;
          checked++;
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
        if (Object.keys(members).length >= MEMBERS_WANTED) break scan;
      }
      // few mints in this window: look further back per request
      if (logs.length < 200) chunk = Math.min(chunk * 2, 20000);
    }

    res.setHeader("Cache-Control", "public, s-maxage=21600, stale-while-revalidate=86400");
    res.status(200).json({
      updatedAt: new Date().toISOString(),
      members,
      stats: { found: Object.keys(members).length, tokensChecked: checked, scannedBlocks, ms: Date.now() - started },
    });
  } catch (e) {
    res.setHeader("Cache-Control", "no-store");
    res.status(502).json({ error: String(e?.message || e), members });
  }
}
