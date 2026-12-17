// Serves COSMO's objekt images from this site's own domain, so the exporter can draw
// them onto a canvas (browsers block that for images from other domains without CORS).
// Only COSMO's image host is allowed, so this can't be used as an open proxy.

const ALLOWED_HOSTS = new Set(["resources.cosmo.fans"]);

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

  const upstream = await fetch(url, { headers: { accept: "image/*" } }).catch(() => null);
  if (!upstream || !upstream.ok) return res.status(502).end("upstream error");
  const type = upstream.headers.get("content-type") || "";
  if (!type.startsWith("image/")) return res.status(415).end("not an image");

  res.setHeader("Content-Type", type);
  res.setHeader("Cache-Control", "public, max-age=86400, s-maxage=2592000, immutable");
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.status(200).send(Buffer.from(await upstream.arrayBuffer()));
}
