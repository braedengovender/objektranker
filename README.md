# objekt ranker

A fan site for idntt, tripleS and ARTMS: rank your favourite members, make tier lists, and see what everyone else picked. The cards use each member's real objekts from COSMO. Switch between the three groups at the top of the page.

## What's on the site

- **Bias ranker:** pick between two members at a time until you have your full ranking. You can tie, undo or start again. Ties come back at the end for a second look. Rank the whole group, just one unit, or the units against each other.
- **Collection ranker:** pick a season and collection number, such as Autumn26 105Z, and rank every member's version of that objekt.
- **Compare with a friend:** share a link to your ranking. When your friend finishes theirs, the site shows how in sync you are.
- **Tier list:** drag members or whole units into tiers, and rename or recolour the tiers.
- **Community:** a leaderboard built from everyone's rankings, plus a live feed of recent rankings with each person's country flag.
- **Objekts:** browse every objekt found so far and filter by member, season or class, like on Apollo. Tap one to flip it over, or choose it as the objekt that shows on that member's cards.
- **Print objekts:** pick up to 9 objekts from any group and print them on A4, fronts on page 1 and backs on page 2, ready to print double-sided and cut out.
- **Light and dark mode:** follows your device, or switch with the button at the top.
- **Export:** save your ranking or tier list as an image sized for Instagram stories, Instagram posts, square posts or X.

## Where the objekts come from

Objekts are digital photocards stored on the Base blockchain. The site reads them itself, the same way Apollo does. Every 5 minutes it checks for new ones and saves them, so member pages fill up over the first few days and stay up to date after that.

## What runs it (all free)

- **Vercel Analytics** counts visitors.

- **Vercel** hosts the site.
- **Supabase** stores the rankings and the objekt list.
- **Alchemy** connects the site to the blockchain.
- **GitHub** holds the files and runs the 5-minute check.

## Making changes

Edit or upload files in the GitHub repo. Vercel updates the live site by itself about two minutes later.

To check for new objekts straight away instead of waiting, open `objektranker.vercel.app/api/refresh`.

## Settings kept in Vercel

These are saved under Settings → Environment Variables. Never share them.

- `SUPABASE_URL` and `SUPABASE_SECRET_KEY`: connect the site to the database
- `BASE_RPC_URL`: the Alchemy link
- `HASH_SALT`: any random words, used to stop people spamming rankings
