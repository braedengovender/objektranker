// Objekt images, resized the way Apollo mirrors them: WebP at 300, 600 or 1200 pixels
// wide instead of COSMO's 2000-pixel originals. Each size is made once, then served
// from Vercel's CDN for a year. Served from this site's own domain, so the image
// exporter can draw them onto a canvas.
//
// Downloads like Apollo's mirror does (packages/image/src/server.ts): no Accept header,
// imagedelivery's unresized /original variant, retries on failure.

import sharp from "sharp";

const ALLOWED_HOSTS = new Set(["resources.cosmo.fans", "imagedelivery.net"]);
const WIDTHS = new Set([300, 600, 1200]);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function sourceUrl(url) {
  if (url.hostname === "imagedelivery.net") url.pathname = url.pathname.replace(/[^/]+$/, "original");
  return url;
}

async function download(url) {
  let status = 0;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const r = await fetch(url, { headers: { "user-agent": "objekt-ranker (objekt image resizer)" } });
      status = r.status;
      if (r.ok) return { bytes: Buffer.from(await r.arrayBuffer()), type: r.headers.get("content-type") || "" };
      if (![408, 425, 429, 500, 502, 503, 504].includes(r.status)) break;
    } catch (e) {
      status = String(e?.message || e);
    }
    await sleep(500 * 2 ** attempt);
  }
  throw new Error(`upstream ${status}`);
}

export default async function handler(req, res) {
  let url;
  try {
    url = new URL(String(req.query.u || ""));
  } catch {
    return res.status(400).end("bad url");
  }
  if (url.protocol !== "https:" || !ALLOWED_HOSTS.has(url.hostname)) {
    return res.status(400).end("host not allowed");
  }
  const w = WIDTHS.has(Number(req.query.w)) ? Number(req.query.w) : 600;

  let src;
  try {
    src = await download(sourceUrl(url));
  } catch (e) {
    res.setHeader("Cache-Control", "no-store");
    return res.status(502).end(String(e.message));
  }

  let body, type;
  try {
    body = await sharp(src.bytes).resize({ width: w, withoutEnlargement: true }).webp({ quality: 82 }).toBuffer();
    type = "image/webp";
  } catch {
    // couldn't resize: send the original rather than nothing
    body = src.bytes;
    type = src.type.startsWith("image/") ? src.type : "application/octet-stream";
  }

  res.setHeader("Content-Type", type);
  res.setHeader("Cache-Control", "public, max-age=31536000, s-maxage=31536000, immutable");
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.status(200).send(body);
}
