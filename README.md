# objekt ranker

**Live site: [objektranker.vercel.app](https://objektranker.vercel.app)**

A fan site for idntt, tripleS and ARTMS: rank your favourite members, make tier lists, and see what everyone else picked. The cards use each member's real objekts from COSMO. Switch between the three groups at the top of the page.

## What's on the site

- **Bias ranker:** pick between two members at a time until you have your full ranking. You can tie, undo or start again. Ties come back at the end for a second look. Rank the whole group or just one unit.
- **Compare with a friend:** share a link to your ranking. When your friend finishes theirs, the site shows how in sync you are.
- **Tier list:** drag members or whole units into tiers, and rename or recolour the tiers.
- **Community:** a leaderboard built from everyone's rankings, plus a live feed of recent rankings with each person's country flag.
- **Objekts:** browse every objekt found so far and filter by member, season or class and sort them like on Apollo. Search understands each group's own shortcuts, like `id7` or `unevermet` for idntt, `s1` or `aaa` for tripleS and `oec` for ARTMS, and **Share link** copies a link to exactly what you're looking at. Tap one to flip it over, tap its season, class or collection to see the matching objekts (a collection shows its whole set, like 101Z–108Z and their rewards), or choose it as the objekt that shows on that member's cards. Unit objekts show under every member on them.
- **Print objekts:** pick up to 9 objekts from any group and print them on A4, fronts on page 1 and backs on page 2, ready to print double-sided and cut out.
- **Make your own objekt:** upload any picture, pick a name, number, colour and group style, then flip it, print it or download it. Pictures stay on your own device.
- **Light and dark mode:** follows your device, or switch with the button at the top.
- **Export:** save your ranking or tier list as an image sized for Instagram stories, Instagram posts, square posts or X.

## Where the objekts come from

Objekts are digital photocards stored on the Base blockchain. The site reads them itself, the same way Apollo does. Every 5 minutes it checks for new ones and saves them. When it finds something new, it also looks closely at the objekts minted around it, so rare sets turn up quickly. A separate scanner that runs on a computer (kept outside this repo, because it holds the database key) can fill in the full history in one go.

## What runs it (all free)

- **Vercel** hosts the site, and **Vercel Analytics** counts visitors.
- **Supabase** stores the rankings and the objekt list.
- **Alchemy** connects the site to the blockchain.
- **GitHub** holds the files and runs the 5-minute check.

## Making changes

Edit or upload files in the GitHub repo. Vercel updates the live site by itself about two minutes later.

To check for new objekts straight away instead of waiting, open `objektranker.vercel.app/api/refresh`.

## Setting up the database from scratch

In Supabase's SQL Editor, run `supabase.sql`, then `supabase-update.sql`, `supabase-update-2.sql`, `supabase-update-3.sql`, `supabase-update-4.sql` and `supabase-update-5.sql`, in that order.

## Settings kept in Vercel

These are saved under Settings → Environment Variables. Never share them.

- `SUPABASE_URL` and `SUPABASE_SECRET_KEY`: connect the site to the database
- `BASE_RPC_URL`: the Alchemy link
- `HASH_SALT`: any random words, used to stop people spamming rankings

## Credits

Made by Braeden Govender. Fan-made, and not affiliated with MODHAUS or COSMO. Parts are adapted from Apollo (MIT licence), see `NOTICE.md`.
