# idntt OT24 bias ranker

A bias ranker, tier list maker and community leaderboard for idntt. The objekt art is read from the Base chain.

## How the objekt images work

`api/objekts.js` runs on Vercel:

1. It reads mint events (`Transfer` from `0x0`) on COSMO's objekt contract on Base (`0xfff1b07ea8439d571c35dd36e942c66e3f63f56c`), newest first.
2. It looks up each new token's metadata on COSMO's metadata endpoint (`api.cosmo.fans/bff/v3/objekts/nft-metadata/{tokenId}`). Apollo's indexer uses the same endpoint.
3. It keeps the most recently minted idntt objekt for each member. Unit, Welcome and Zero cards are skipped.

Vercel caches the result for 6 hours, so the chain is read a few times a day, not on every visit. `api/img.js` passes the images through your own domain so the image export works. It only accepts COSMO's image host.

## Setup (about 15 minutes, all free tiers)

1. **GitHub:** create a new repository and upload everything in this folder.
2. **Supabase** (stores community rankings): create a project at supabase.com. Open SQL Editor, paste in `supabase.sql`, and run it. Then go to Project Settings → API and copy the **Project URL** and the **service_role** key.
3. **Vercel:** at vercel.com choose Add New → Project, import the GitHub repo, and add these environment variables:
   - `SUPABASE_URL`: the Project URL
   - `SUPABASE_SERVICE_ROLE_KEY`: the service_role key. Keep it secret: it only lives in Vercel and never reaches the browser.
   - `HASH_SALT`: any random string. It's used to rate-limit submissions without storing anyone's IP.
   - `BASE_RPC_URL` (recommended): a Base mainnet RPC link from a free Alchemy or QuickNode account. If you leave it out, the site uses the public `https://mainnet.base.org`, which has tighter limits.
4. Click Deploy. Open `your-site.vercel.app/api/objekts` once to warm the cache. The first run can take up to a minute.

## Tuning (optional environment variables)

| Variable | Default | What it does |
|---|---|---|
| `MAX_TOKENS` | 4000 | Most metadata lookups per refresh |
| `MAX_BLOCKS` | 1,296,000 (~30 days) | How far back to look for mints |
| `LOG_CHUNK` | 2000 | Starting block range for each `eth_getLogs` call. It halves automatically if the RPC refuses. |
| `CONCURRENCY` | 16 | Metadata lookups running in parallel |

If some members show "Not found in recent mints yet", nobody minted their objekts in the window that was scanned. Raise `MAX_TOKENS` or `MAX_BLOCKS`. A paid-tier RPC lets a refresh cover more blocks within the 60-second limit.

## Files

- `public/index.html`: the whole front end
- `api/objekts.js`: reads the chain and the metadata
- `api/img.js`: image proxy for COSMO images
- `api/rankings.js`, `api/submit.js`: community board (Supabase)
- `api/geo.js`: visitor's country from Vercel's IP geolocation
- `supabase.sql`: the database table
