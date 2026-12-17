# Real SocialDads

A small web app for a weekly 5, 6, 7 or (rarely) 8-a-side game among friends.

- **Sign in with just an email address.** No password, and no GitHub account needed. Friends get a link (or a 6-digit code) by email
- **Balanced or random team draw** shown on a pitch, with players dropping into place. Balanced evens the teams out using past results
- **Draw rules:** keep chosen players on the *same* team (e.g. a guest with whoever invited them) or on *opposite* teams
- **Regulars can run the draw:** the admin can give any member the "organiser" role
- **Every line-up is saved** and can be reviewed any time
- **A fresh season each calendar year:** games and stats run 1 Jan to 31 Dec, and past years stay viewable
- **Merge a guest into a member** when they join, so their history carries over
- **Share to WhatsApp:** one tap sends the line-up (or result) to your group chat
- **Record the final score** and who played
- **Players add their own goals** after each game
- **Anonymous man of the match vote** for every game
- **Stats per player:** games played, W/D/L, team goals for and against (totals and per game), own goals (total and per game) and man of the match awards

It's a static site (no build step) hosted free on **GitHub Pages**, with **Supabase** (free tier) providing the database and sign-in. Only *you* need a GitHub account (to host the site).

---

## Setup (about 30 minutes, once)

You'll need a GitHub account, a free Supabase account, and an email account you can send from (see step 4).

### 1. Create the Supabase project
1. Go to <https://supabase.com>, sign in, and click **New project**. Pick any name and region, and save the database password somewhere safe.
2. When it's ready, open **SQL Editor → New query**, paste in the whole of `supabase/schema.sql`, and click **Run**.
   **Do this before anyone signs in.**
3. Open **Project Settings → API** and note the **Project URL** and the **anon / publishable key**.

### 2. Put your project details in `config.js`
Replace `SUPABASE_URL` and `SUPABASE_ANON_KEY`. The anon key is meant to be public. **Never** paste the `service_role` / secret key anywhere in this project.

### 3. Host it on GitHub Pages
1. Create a new GitHub repository (public is fine; the anon key is designed to be public).
2. Upload all of these files to it (or push with git).
3. In the repo go to **Settings → Pages**, set **Source** to *Deploy from a branch*, choose `main` and `/ (root)`, and save.
4. After a minute your site is live at `https://YOUR-USERNAME.github.io/YOUR-REPO/`. Note that exact address, including the trailing `/`.

### 4. Set up email sign-in (important: needs your own email sender)
Supabase's built-in email service is for testing only: it sends about 2 emails an hour and **only to people on your Supabase team**, so your friends would never receive a link. You need to plug in your own email account. It's a one-off job:

1. Pick a sender. Any of these work, and you should check their current free limits:
   - **Gmail** (simplest if you have one): turn on 2-Step Verification, then create an **App Password** in your Google account. Host `smtp.gmail.com`, port `587`, username = your Gmail address, password = the app password.
   - **Brevo** (free plan): verify a sender email address (no domain needed), then use the SMTP details from Brevo's *SMTP & API* page.
   - **Resend / SendGrid / etc.** also work, but most make you verify a domain you own first.
2. In Supabase go to **Authentication → Emails → SMTP Settings**, switch on **Custom SMTP**, and enter the host, port, username, password and a sender address/name.
3. Still in **Authentication → Emails → Templates**, edit **both** the **Magic link** and the **Confirm sign up** templates (new friends get the second one the first time). Set the subject to something like `Your Real SocialDads sign-in` and paste this as the body, so the email contains the link *and* a code:

```html
<h2>Sign in to Real SocialDads</h2>
<p><a href="{{ .SiteURL }}?token_hash={{ .TokenHash }}&type=email">Tap here to sign in</a></p>
<p>Or type this code into the app: <b>{{ .Token }}</b></p>
<p>If you didn't ask for this, you can ignore this email.</p>
```

4. Go to **Authentication → URL Configuration** and set:
   - **Site URL:** your GitHub Pages address, exactly, with the `/` at the end (the sign-in link in the email is built from it)
   - **Redirect URLs:** add `https://YOUR-USERNAME.github.io/YOUR-REPO/**`

### 5. First sign-in
Open your site, enter your email and tap the link (or type the code). **The first person to sign in becomes the admin**, so make sure that's you. You'll be asked what to call yourself; that name appears on the pitch and in the stats.

Send the site address to your friends. When they sign in and enter their name they'll see "Waiting for approval". Approve them in the **Admin** tab (it shows their email so you know who's who) and they're in.

### 6. Add it to your home screen (optional but nice)
- **iPhone:** open the site in Safari → Share button → **Add to Home Screen**
- **Android:** open it in Chrome → ⋮ menu → **Install app** / **Add to Home screen**

### Optional: GitHub sign-in as well
Set `ENABLE_GITHUB = true` in `config.js`, then in Supabase enable **Authentication → Providers → GitHub** using a GitHub OAuth App (callback URL = the one Supabase shows you). Most groups don't need this.

---

## Signing in: how often?

Not every time. Once someone has signed in on a phone they **stay signed in on that device** until they tap *Sign out* (in the profile page, top-right avatar) or clear their browser data. A new link or code is only needed on a new device or after signing out.

Two small things to know:
- **iPhone home-screen app:** it keeps its own storage separate from Safari, and the emailed link opens in Safari. So if someone signs in from the home-screen icon, they should **type the 6-digit code** instead of tapping the link.
- Links work once. Some email apps "pre-open" links and use them up. If a link says it has expired, the code in the same email still works, or just request a new one.

## The weekly routine

1. **An organiser:** *New game* → pick the date and format → tick who's playing (the counter turns green at exactly 10, 12, 14 or 16). Someone brought a mate? Type their name under the player list and tap **Add guest**. Then **Draw teams**. Tap **Shuffle again** if you want another draw, then **Save game**.
2. **Share it:** on the saved game, tap **Share to WhatsApp**, pick your group chat, and send.
3. **After the match, an organiser:** open the game and **Save final score**.
4. **Everyone who played:** open the game, enter **your own goals**, and **vote for man of the match**. Matches in the list show "Add your goals" and "Vote man of the match" badges until you've done them.
5. Voting **closes automatically** once everyone who has a login has voted. An organiser can also close it early (**Close voting and reveal**) and can reopen it. Man of the match awards count in the stats once voting is closed. If two players tie, both get the award.

**Guest players** (people who don't sign in) can be picked for teams and an organiser can enter their goals, but they can't vote.

### Draw rules

Once you've picked the players, a **Draw rules** card appears:
- **Play together:** pick 2 or more players who must end up on the same team (a guest and the friend who invited them, say).
- **Play apart:** pick exactly 2 players who must end up on opposite teams.

You can add as many rules as you like. The app tells you straight away if rules clash (for example "together" and "apart" for the same pair) or can't fit the team sizes. Within the rules a random draw is still fully random (and a balanced one picks at random among the fairest splits), and a group set to play together is just as likely to land on Blue as on Orange. If you untick a player, any rules involving them are removed.

### Balanced or random

On **New game**, the **How to pick teams** card has two choices:
- **Balanced** (fair on past results): the app looks at every finished game (who played on which team, and the final score) and works out who tends to help their team win, allowing for who they played with. Someone who keeps winning with different team-mates rises; someone who only wins alongside the same strong player doesn't get that player's credit. It then picks at random from the fairest ways to split the players, so **Shuffle again** still gives different teams, and every draw rule is kept.
- **Random** (pure luck): anyone can end up with anyone, as before.

After a balanced draw, one line under the pitch shows each team's chance of winning, like **Balance 52% / 48%**. Nobody's own score is shown anywhere, and nothing about it is saved: it's worked out on the organiser's phone each time from the games already in the app.

Balanced teams is **off until an admin switches it on** in **Admin → Features**. Until then the draw is random, as before: organisers don't see the card, and admins see it with a "Preview" note (Random picked) so they can try it. Once it's on, Balanced is picked for organisers unless they tap Random. It also needs at least 4 games with a final score; before that the draw stays random, and the card says why. New players and guests count as average until they've played. Players need several games before they stand out, older games count for less (a game 6 months ago counts half as much), and one big win counts as 6 goals at most. Individual goals and man of the match votes aren't used, so defenders and keepers count as much as scorers. It gets better the more games you play, but single games are noisy, so expect "fairer", not "perfect".

The choice stays while the app is open; tap the other button at any time (it clears the drawn teams). The switch is stored with the other feature switches (`migration_release_2.sql`); the balancing itself needs no database change.

### The pitch and formations

Each team is shown on the pitch in a fixed shape, goalkeeper at the back:

| Format | Formation |
|---|---|
| 5-a-side | 1 - 2 - 2 |
| 6-a-side | 1 - 3 - 2 |
| 7-a-side | 1 - 3 - 3 |
| 8-a-side | 1 - 3 - 3 - 1 |

Players are placed in the shape at random, so the player at the back is just the first one drawn. Swap keepers between yourselves if you need to. The pitch grows to fit every row so no names are cut off, and if two players share a first name both get a last initial (for example "Tom O." and "Tom B.").

### Team names and colours (just for fun)

On the New game page, give each team a name and pick its colour from eight options (red, orange, yellow, green, blue, purple, black, white). Leave a name blank and the team is simply called by its colour. Picking the colour the other team already has swaps the two. The names and colours show on the pitch, the scores, the goal lists and the WhatsApp message (with a matching coloured circle). An organiser can change them later from the bottom of any saved game.

They are purely cosmetic: stats only ever count which side a player was on, never the name or colour, so nothing about the numbers can change. Games with no name or colour set (including every game from before this feature) still show as Blue and Orange.

### Not happy with the draw?

After you tap **Draw teams**, the button changes to **Shuffle again**, sitting next to **Save game** under the pitch. Shuffle as many times as you like. Nothing is recorded until you tap **Save game**, and your draw rules stay in place for every reshuffle. With **Balanced**, every shuffle is another fair split.

### Who can do what

| | Everyone approved | Organiser | Admin |
|---|:--:|:--:|:--:|
| See games, line-ups, stats | ✓ | ✓ | ✓ |
| Record own goals, vote, share to WhatsApp | ✓ | ✓ | ✓ |
| Draw teams, add guests, enter scores, close voting, fill in anyone's goals | | ✓ | ✓ |
| Approve people, give roles, edit players, merge guests, delete games, download backups | | | ✓ |

Admins give the organiser role in **Admin → Members → Let them draw teams**.

---

## Seasons: a fresh start each year

The **Matches** page groups the season's games by month, newest first. The newest month is open, and so is any month with something for you to do (a score to enter, goals to add or a vote); older months fold away under their heading, which shows how many games were played and your own wins, draws and losses. Tap a month to open or close it.

**The Screamer 🚀** is an optional award for the goal of the game. Once the final score is in, the organiser who drew the game (or an admin) can give it to one player on the game page, change it or remove it. If nobody gets it, nothing shows and nobody is told. A Screamer puts a rocket on that player on the pitch and on their player card (🚀 for one this season, 🚀 x2 for two, and so on), and on that game in their list of games. The **Screamer** award on the Awards page and the season picture goes to whoever has the most. Counts start again each season.

On a game's page, each box (Share, Goals, Man of the match, Screamer and so on) folds away like the months and the Admin sections. A box with something for you to do starts open; tap a heading to open or close the rest.

**Who has the bibs** 🎽: after a game, the organiser who drew it (or an admin) picks who took the bibs home from a dropdown on the game, or anyone who played ticks **I've got the bibs**. Once someone is recorded, only the organiser or an admin can change it. Who has them shows at the top of Matches, on the next game and in its WhatsApp text.

**Saved teams** 🛡️: admins save the sides you usually play as in **Admin → Teams**, each with a name, a colour and a badge (one of the club crests in `badges/`, or one made from a shape, colours, a pattern and letters or an emoji). Organisers pick them on New game instead of typing names; the first two saved teams are picked to start with. A team's badge shows faintly in its half of the pitch, beside its name and the score, and on the shared picture. Each game keeps its own copy, so changing a team never changes old games.

Games and stats run for a **calendar year**. Every game belongs to the year of its date, so on 1 January the Matches and Stats pages start empty for the new season. The numbered year buttons at the top of both pages switch between seasons, and earlier years stay available as an archive (nothing is deleted).

- Stats for a season only count games dated in that year, including goals, goals for/against and man of the match awards.
- A game dated 31 December counts towards that year even if the final score is entered on 2 January.
- Players who haven't played yet this year show with zeros in the current season.

## When a guest joins the group

If a guest later becomes a regular and signs in, you can move their whole history onto their new login:

1. Have them sign in, enter their name, and approve them in **Admin** as usual. They now appear as a player.
2. In **Admin → Players**, find the guest and tap **Merge…**.
3. Choose the new member from the list and confirm.

All of the guest's games, goals, man of the match awards and draw rules move onto the member, across every season, and the guest entry is removed. The member keeps their own name. It **can't be undone**, so check the choice first. Merging is refused if both appeared in the same game (they can't be the same person). Only admins can merge, and only guests can be merged away (never someone with a login). This also works for tidying up a guest entered twice under slightly different names.

---

## Are line-ups recorded? Can I look back?

Yes. When a game is saved, the database stores the date, format, both teams, who drew them, and any draw rules that were set. Every game stays in the **Matches** list, and tapping one shows the pitch with the exact line-up, the score, each player's goals and the man of the match result, whenever you like. Once saved, line-ups can't be changed by organisers (only an admin could, directly in the database), and only an admin can delete a game.

Things worth knowing:
- If someone changes their name in their profile, it updates across past games too.
- The draw itself happens on the organiser's phone, and only the saved result is recorded. Shuffles tried before saving aren't logged.
- Supabase's free plan doesn't guarantee backups, so use **Admin → Download backup** now and then to keep a copy of all your history. (It never includes individual votes.)

## Sharing to WhatsApp

On any game, **Share to WhatsApp** opens WhatsApp with a ready-made message: the date, format, both line-ups, the final score once it's in, and a link to the game in the app. You pick the group and press send. **Copy text** does the same for any other app.

The app can't post into a group *by itself*. WhatsApp only allows that through its paid business tools, and a one-tap share is what's available for free. The link only opens for people who've signed in to the app.

---

## How the anonymous vote works

Votes are stored in two separate tables: one records *that* you voted (to stop double voting), the other records *who received a vote* with nothing linking back to the voter. The app and every normal user have no way to see who voted for whom, and vote counts are hidden until voting closes.

Be aware that whoever owns the Supabase project (you) could in theory dig through the raw database. That's the case for any small app like this, and the app never exposes it.

---

## Rules built into the database

These are enforced by the database itself (Row Level Security), not just the screen, so they hold even if someone pokes at the app:

- Only **approved** people can see anything.
- Only **organisers and admins** can create games, enter scores and add guests; only **admins** can approve people, give roles, edit players or delete games.
- You can only record **your own goals** (organisers and admins can do anyone's), between 0 and your team's score.
- You can only vote in games **you played**, once, and not for yourself.

---

## Updating an existing install safely

When an update comes with a `migration_….sql` file, run it once in Supabase (SQL Editor → New query → Run) and re-upload the changed site files. The migrations only **add** optional columns, recreate saved queries (views) and replace functions. They don't delete or overwrite your games, players, scores or goals, and they're safe to run twice. As a precaution, tap **Admin → Download backup** first.

## Customising

- **App name:** `APP_NAME` in `config.js`.
- **Default team colours:** a game with no choice set shows Blue and Orange. The colour options live in `PALETTE` at the top of `app.js` and the `.tc-…` rules in `styles.css`.
- **Colours and look:** the variables at the top of `styles.css`. It follows each phone's light/dark mode.

## Troubleshooting

| Problem | Fix |
|---|---|
| "Almost there" screen | `config.js` still has the placeholder URL/key. |
| Friends never receive the email | Custom SMTP isn't set up (step 4). Supabase's built-in sender only emails your own team. Check spam too. |
| "Email rate limit exceeded" | Too many emails requested in a short time. Wait a few minutes. With custom SMTP the limit is much higher. |
| Email arrives but has no code | The Magic link / Confirm sign up templates need the `{{ .Token }}` line (step 4.3). |
| Link lands on a blank page or an error | Check Site URL / Redirect URLs in Supabase (step 4.4) match your GitHub Pages address exactly. |
| "No profile found" | That email signed in before you ran `schema.sql`. In Supabase → Authentication → Users, delete the user and sign in again. |
| "Couldn't load … relation does not exist" | `schema.sql` wasn't run (or failed). Run it again; it's safe to re-run. |
| Nobody is admin | In Supabase → Table Editor → `profiles`, set `is_approved` and `is_admin` to true on your row. |
| Site is slow to wake after a quiet spell | Supabase free projects can pause when unused for a while. Open the Supabase dashboard and click **Restore**. |

## Files

```
index.html          page shell
app.js              the app screens and logic
draw.js             the team draw (random or balanced) and its rules (kept separate so it can be tested)
styles.css          styling
config.js           your Supabase URL + key (edit this)
manifest.json       lets phones install it like an app
icons/              app icons
supabase/schema.sql database tables, security rules, stats views (for a fresh install)
supabase/migration_seasons_merge.sql  one-off update if you installed an earlier version
supabase/migration_lineup_order.sql   one-off update: keeps saved line-ups in the order they were drawn
supabase/migration_team_names_colours.sql  one-off update: fun team names and colours
supabase/migration_home_screen.sql    one-off update (Release 1.3): admins see who uses the app from the home screen
supabase/migration_release_2.sql      one-off update (Release 2): feature switches and the editable award list
```

## Keep-alive (stop the free Supabase project pausing)

`.github/workflows/keepalive.yml` pings the database every 3 days.
One-off setup: in GitHub go to **Settings -> Secrets and variables -> Actions -> New repository secret** and add
`SUPABASE_URL` (e.g. `https://xxxx.supabase.co`, no trailing slash or `/rest/v1`) and `SUPABASE_KEY` (the publishable key).
Then open the **Actions** tab, pick *Keep Supabase awake* and press **Run workflow** once to check it shows a green tick.
Note: GitHub switches scheduled workflows off after 60 days with no repository activity; re-enable it from the Actions tab if that happens.
If the project is ever paused, press **Restore** in the Supabase dashboard (your data is kept).

## Goals rule (collective goals)

Personal goals recorded for a team can't exceed that team's final score. Existing installs: run `supabase/migration_collective_goals.sql` once (the corrected version in this pack).

## Profile photos (optional, tiny)

Run `supabase/migration_photos.sql` once in the Supabase SQL Editor. Then each person can use **Profile -> Add photo**.
Photos are shrunk on the phone to 160x160 (about 5-12 KB), stored in a Supabase Storage bucket called `avatars`
(100 KB cap per file), and only the web address is kept in the database. 20 players use well under 1 MB of the 1 GB free storage.
Until the SQL is run, adding a photo shows a friendly message and nothing breaks.

## Invite links for guests

Run `supabase/migration_invites.sql` once in the Supabase SQL Editor. Then in **Admin -> Players**, tap **Invite link** next to a guest,
and copy it or send it on WhatsApp. When the guest opens the link and signs in with their email they are approved automatically and the guest's
games, goals and man of the match awards move onto their new login (they take the guest's name and can change it on their profile).
Each link works once and expires after 14 days; tapping Invite link again replaces the old one. Anyone holding an unused link can join,
so send it privately. If the person can't be matched (e.g. they already played in the same game as the guest), they get a clear message and you can use **Merge** instead.

### Invite someone new (not a guest)
In **Admin -> Invite someone new**, type their name and tap **Create link** (needs the updated `migration_invites.sql`). The link works once and skips approval;
they sign in with their email and are approved with that name. Send it only to the person it's for.

## Sharing a game to WhatsApp (text or picture)

On a game, the **Share** card has a choice: **Text list** (the names as a message, as before) or **Picture** (the pitch with players, colours, goals and score).
For a picture, tap **Share picture** and choose WhatsApp from the phone's share menu, then the chat. The message starts with the app name, date and format.
If a browser can't share pictures directly (some desktop browsers), the picture is saved instead and you attach it in WhatsApp. **Save picture** always saves it.

## Who can do what

- **Everyone (approved):** view games and stats, record their own goals, cast one anonymous man of the match vote, set their name and photo, share games.
- **Organisers:** draw (create) games, add guests, and enter the final score on any game. On **games they drew** they can also correct the score, fill in goals for anyone,
  name teams/colours, close or reopen voting, and delete the game until the final score is entered. On other people's games they are a normal player.
- **Admins:** everything, on every game, plus members, invites, merging and backups.

Existing installs: run `supabase/migration_organiser_scope.sql` once. Games saved before teams were drawn in the app (no creator recorded) can only be managed by admins.

## Editing a saved line-up (drop-outs)

Run `supabase/migration_edit_lineup.sql` once (after `migration_organiser_scope.sql`). On a game without a final score, the organiser who drew it
(or an admin) sees **Line-up changes -> Edit line-up**. Tap a player, then either replace them (with someone not in the game, or a new guest)
or swap them with a player on the other team. Teams always stay the same size and everyone else keeps their place on the pitch.

**After the final score is in, admins can still correct the line-up** (organisers can't). Open the game; **Line-up changes** is near the bottom.
- **Replace** someone who didn't actually play: the new player takes their place in the team, along with any goals and man of the match votes recorded for that place.
- **Swap** two players between teams: wins, losses and stats update straight away. A moved player's goals stay if they still fit their new team's score; otherwise they're cleared so the player can add them again.
Needs `migration_admin_lineup.sql` (included in `migration_release_1.sql`).

## Admin page: folding sections

**Members**, **Players** and **Draw rules** fold away to keep the Admin page short. Tap the heading to open or close one; the summary on the right shows how many there are. They stay as you left them while the app is open, and Players opens by itself when you're merging a guest or making a guest's invite link. **Waiting for approval**, **Invite someone new** and **Back up your data** are always open.

## Who can see draw rules

Run `supabase/migration_rules_visibility.sql` once in the Supabase SQL Editor (it's also in `schema.sql`). Then go to **Admin → Draw rules** and choose who can see a game's draw rules (like "Ben and Tom play apart") on the game page once teams are saved:

- **Everyone** (the default, same as before)
- **Organisers** and admins only
- **Nobody**: not shown on game pages. Admins still get them in the backup file.

Organisers always see the rules while drawing, and the New game page tells them who will see them. The setting is enforced by the database: the rules are kept in their own protected table, so a hidden rule can't be looked up another way. You can change the setting at any time and it applies to every game, old and new.



## Sign-in links and work or university email

Some email systems (Microsoft 365 at many universities and workplaces, for example) open every link in an incoming email to check it's safe. A normal one-time sign-in link would be used up by that check before the person taps it. So the link in the sign-in email opens the site with a **Finish signing in** button, and the sign-in only happens when the person taps it. The 6-digit code in the same email works too. This needs the email templates from step 4.3 (the link uses `{{ .TokenHash }}`, not `{{ .ConfirmationURL }}`).

## Adding it to the home screen (Release 1.2)

The site recognises iPhones/iPads and Android phones and shows the right steps: a card on the Matches page (hidden on computers, once it's on the home screen, or for 30 days after **Not now**) and **Profile → Add to your home screen** any time, with iPhone and Android tabs. Android phones using Chrome usually get a one-tap **Install app** button. On an iPhone the home-screen icon keeps its own sign-in, so people sign in once more there with the 6-digit code; the sign-in screen suggests adding it to the Home Screen first to avoid that.

## Who has it on their home screen (Release 1.3)

**Admin → Members** shows how many members have opened Real SocialDads from the icon on their home screen, and under each name their phone and when they last did. It's recorded automatically (at most once a day) when someone opens the app from the icon; the line fades after 30 days without one, in case they've deleted the icon. **Copy a reminder** gives you a WhatsApp message naming everyone who hasn't done it yet. Only admins can see any of this, and each person can only ever mark themselves. Needs `supabase/migration_home_screen.sql`.

To change the wording of the note under the iPhone steps, edit the `IPHONE_NOTE` line in `app.js` (near the top of the home-screen section). It always shows under the list, whatever it says.

## Player cards, awards and the season picture (Release 2)

Four features an admin switches on in **Admin → Features**. Until then only admins see them, with a "Preview" note.

- **Balanced teams** (added 31 Oct 2026): organisers choose Balanced or Random on New game (see *Balanced or random* above). Until it's switched on, the draw is random, as before.

- **Player cards:** tap a name in Stats, on a finished game's pitch or on the Awards page. Your own is also on your profile. Players with fewer than 5 games in the season get an "Early form" note until their card settles.
- **Awards:** worked out from every finished game in the season; ties share. If nobody has the minimum games yet, the leader so far shows as Provisional. Admins can rename awards, change icons and games needed, switch any off, put the standard ones back, and add their own from a list of measures (goals, wins, defeats, win rate, clean sheets and more). Award definitions are stored with a context of "casual" so the future league section can reuse them.
- **Season picture:** the season's award winners as a picture for WhatsApp.
- **Last on the app and Still to do:** admins see when each member last opened the app (Admin → Members). On a finished game, admins and the organiser who drew it see who hasn't added goals or voted yet, with a copyable WhatsApp reminder. Only who still has to vote is shown, never anyone's vote.

Needs `supabase/migration_release_2.sql`.

## Release history

- **Release 2.2 (12 Nov 2026):** the Screamer 🚀, a game award the organiser gives for the goal of the game, and folding boxes on a game's page. One small SQL file.
- **Release 2.3** (14 Nov 2026): who has the bibs. One small SQL file.
- **Release 2.4** (21 Nov 2026): saved teams with badges, starting with Boca and River. One small SQL file and a new `badges` folder.
- **Release 2.4.1** (23 Nov 2026): the badge watermark on the WhatsApp picture is faint on every phone. App files only.
- **Release 2.5** (5 Dec 2026): game awards: Bicycle kick 🚲 and Header (a drawn icon) alongside the Screamer, in one Game awards box. One small SQL file.
- **Release 2.5.1** (7 Dec 2026): new wording at the top of the Game awards box. App files only.
- **Release 2.6** (8 Dec 2026): own goals. One small SQL file.
- **Release 2.7** (17 Dec 2026): admins can close a season once its last game is in (Admin → Season); awards become final and On Fire goes to the longest unbeaten run of the season. Plus notifications: line-up, full time, and the man of the match and game awards (needs the `push` Edge Function; see RELEASE-2.7.md).
- **Release 2.6.1** (9 Dec 2026): Balanced teams settles more calmly: a game's margin counts up to 4 goals (was 6) and ratings are pulled a little more towards average (5, was 3). draw.js, app.js and index.html.
- **Release 2.1 (7 Nov 2026):** the Matches list grouped by month, with older months folded away. App files only.
- **Pre-release (21 Oct 2026):** Admin setting for who can see draw rules (everyone / organisers and admins / nobody). Needs `migration_rules_visibility.sql`.
- **Release 2 (29 Oct 2026; balanced teams added 31 Oct):** balanced or random team draw, player cards (with early-form note), editable awards page (provisional leaders), season picture, Admin → Features switches. Needs `migration_release_2.sql`.
- **Release 1.3 (28 Oct 2026):** Admin → Members shows who has the app on their home screen (phone and last opened from the icon), with a count and a copyable WhatsApp reminder. Admin-only. Needs `migration_home_screen.sql`.
- **Release 1.2 (26 Oct 2026):** add-to-home-screen how-to matched to the phone (iPhone / Android / already installed), one-tap Install app on Android Chrome. App files only.
- **Release 1.1 (22 Oct 2026):** sign-in links survive work/university email scanners (tap **Finish signing in**). App files + new email templates. Plus `migration_view_security.sql`, which clears Supabase's "Security Definer View" warnings for `motm_results` and `player_stats`, and `migration_function_permissions.sql`, which stops signed-out visitors running any database function.
- **Release 1:** current look; edit a saved line-up for late drop-outs (replace or swap players), and admins can correct it after the final score; man of the match star on the shared picture; folding Members, Players and Draw rules sections in Admin. Includes the Pre-release draw rules setting.
