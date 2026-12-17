# objekt ranker

A fan site for idntt, tripleS and ARTMS: rank your favourite members, make tier lists, and see what everyone else picked. The cards use each member's real objekts from COSMO. Switch between the three groups at the top of the page.

## What's on the site

- **Bias ranker:** pick between two members at a time until you have your full ranking. You can tie, undo or start again. Ties come back at the end for a second look. Rank the whole group or just one unit.
- **Collection ranker:** pick a season and collection number, such as Autumn26 105Z, and rank every member's version of that objekt.
- **Compare with a friend:** share a link to your ranking. When your friend finishes theirs, the site shows how in sync you are.
- **Tier list:** drag members into tiers and rename or recolour them.
- **Community:** a leaderboard built from everyone's rankings, plus a live feed of recent rankings with each person's country flag.
- **Objekts:** tap any member's objekt to see all their objekts, then tap one to flip it over like on Apollo. You can choose which objekt shows on that member's cards.
- **Export:** save your ranking or tier list as an image sized for Instagram stories, Instagram posts, square posts or X.

## Where the objekts come from

Objekts are digital photocards stored on the Base blockchain. The site reads them itself, the same way Apollo does. Every 30 minutes it checks for new ones and saves them, so member pages fill up over the first few days and stay up to date after that.

## What runs it (all free)

- **Vercel** hosts the site.
- **Supabase** stores the rankings and the objekt list.
- **Alchemy** connects the site to the blockchain.
- **GitHub** holds the files and runs the 30-minute check.

## Making changes

Edit or upload files in the GitHub repo. Vercel updates the live site by itself about two minutes later.

To check for new objekts straight away instead of waiting, open `your-site.vercel.app/api/refresh`.

## Settings kept in Vercel

These are saved under Settings → Environment Variables. Never share them.

- `SUPABASE_URL` and `SUPABASE_SECRET_KEY`: connect the site to the database
- `BASE_RPC_URL`: the Alchemy link
- `HASH_SALT`: any random words, used to stop people spamming rankings
