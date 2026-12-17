# idntt OT24 bias ranker

A bias ranker, tier list maker and community leaderboard for idntt. The objekt art is read from the Base chain.

## How the objekt images work (same approach as Apollo)

- **Reading the chain** (`api/_scan.js`): finds the newest mint on COSMO's objekt contract on Base (`0xfff1b07ea8439d571c35dd36e942c66e3f63f56c`), then counts down through token ids and reads each token's metadata from COSMO's metadata endpoint, which is the one Apollo's indexer uses. The newest idntt objekt for each member is saved in Supabase. Each refresh only reads tokens minted since the last one, then goes further back for any members still missing.
- **When it refreshes:** every 30 minutes from a GitHub Action (`.github/workflows/refresh.yml`), once a day from Vercel's cron, and in the background when a visitor finds the data over an hour old. Open `/api/refresh` to run one by hand.
- **Collections catalogue:** every idntt collection the scanner sees is saved in the `collections` table, which powers the "see all their objekts" view. Going back through history it samples every 15th token (`BACKFILL_STRIDE`), so it covers COSMO's whole history in a few days.
- **Serving** (`api/objekts.js`): reads from Supabase, so the list loads instantly.
- **Images** (`api/img.js`): resized to WebP at 300, 600 or 1200 pixels wide, the same sizes Apollo mirrors, and cached on Vercel's CDN for a year.

## Setup (about 15 minutes, all free tiers)

1. **GitHub:** create a new repository and upload everything in this folder.
2. **Supabase** (stores community rankings): create a project at supabase.com. Open SQL Editor and run `supabase.sql`, then `supabase-update.sql`, then `supabase-update-2.sql`. Then copy the **Project URL** (Project Settings → Data API) and the **secret key** (Project Settings → API Keys → Secret keys, starts with `sb_secret_`).
3. **Vercel:** at vercel.com choose Add New → Project, import the GitHub repo, and add these environment variables:
   - `SUPABASE_URL`: the Project URL
   - `SUPABASE_SECRET_KEY`: the `sb_secret_…` key. Keep it secret: it only lives in Vercel and never reaches the browser.
   - `HASH_SALT`: any random string. It's used to rate-limit submissions without storing anyone's IP.
   - `BASE_RPC_URL` (recommended): a Base mainnet RPC link from a free Alchemy or QuickNode account. If you leave it out, the site uses the public `https://mainnet.base.org`, which has tighter limits.
4. Click Deploy. Open `your-site.vercel.app/api/refresh` a few times, waiting for each to finish, until `stillMissing` is empty.

## Tuning (optional environment variables)

| Variable | Default | What it does |
|---|---|---|
| `CONCURRENCY` | 24 | Metadata lookups running in parallel |

If some members show "Not found in recent mints yet", open `/api/refresh` a few more times. Each run goes further back through older tokens.

## Files

- `public/index.html`: the whole front end
- `api/_scan.js`: reads the chain and the metadata into Supabase
- `api/objekts.js`: the objekt list, from Supabase
- `api/refresh.js`: runs a refresh (cron, or by hand)
- `api/collections.js`: every collection found for one member
- `api/img.js`: resizes COSMO images and caches them
- `api/rankings.js`, `api/submit.js`: community board (Supabase)
- `api/geo.js`: visitor's country from Vercel's IP geolocation
- `supabase.sql`, `supabase-update.sql`: the database tables
