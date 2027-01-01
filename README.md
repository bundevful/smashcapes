# Smashcapes

Smashcapes is a fully vibecoded tool built for one reason. I wanted a single app for checking brackets, scouting opponents, watching sets, and sharing tier lists. If it makes tournament day a little easier, it’s doing its job.

The app supports Super Smash Bros. Ultimate, Super Smash Bros. Melee, and Rivals of Aether II. Choose a game in the top-left menu to change your start.gg profile stats, fighter roster, and Tier Lists. **My tournaments** can show one game or the combined schedule. Event pages show the venue, attendance, seeds and placements where published, and the pools and rounds of the bracket. Player links in attendees and bracket slots open the corresponding profile.

## Start.gg account setup

Open **Connect with start.gg** on first launch and grant access in the browser. Smashcapes requests the identity scope, saves the connection in device secure storage, and syncs the player and event list at startup. A personal access token saved in the previous Android or iOS build is recognized automatically. **Use a developer token** resolves the authenticated start.gg account with a personal access token.

### Browser sign-in

The app uses the public Smashcapes authorization Worker by default. For a separate deployment, set `EXPO_PUBLIC_AUTH_URL` to your gateway origin at build time. The Worker in `auth-worker/` uses the D1 migrations in `worker/migrations/`, an OAuth client ID and redirect URI in its configuration, and a Cloudflare secret named `STARTGG_CLIENT_SECRET`. Keep the secret on the server.

### Self-host the Node gateway

1. Create a start.gg OAuth Application in Developer Settings and give it the HTTPS callback `https://YOUR-API-HOST/auth/startgg/callback`.
2. Run the Node API on that host with `STARTGG_CLIENT_ID`, `STARTGG_CLIENT_SECRET`, and `STARTGG_REDIRECT_URI` set. The redirect URI must match the registration.
3. Set `EXPO_PUBLIC_AUTH_URL` to the API origin when building the app. Keep the OAuth client secret on the API host. The service handles code exchanges and refreshes. The phone reads tournament data directly from start.gg.

The developer portal documents authorization scopes and the code exchange. [start.gg OAuth documentation](https://developer.start.gg/docs/oauth/oauth-overview/)

## Run locally

Use Node 24 or newer. Copy `.env.example` to `.env` if you need local configuration.

```sh
npm ci
npm start
npm run check
```

Use `npm run web` for the browser preview. A developer token can be entered in the preview to test the screens. The optional Node API and SQLite tournament-import tools remain available with `npm run api` and `npm run import -- <start.gg event or tournament URL>`.

## Fighter catalog

Tier Lists combines the curated catalog with player posts. Use **Create** to drag fighters into tiers, hold a tier label to reorder it, or choose a fighter for a Matchups or Match Play list. Closing an edited list offers to save a private draft. **My tier lists** lets you reopen or delete drafts and manage published lists. Published lists support editing, deletion, saving, and one reversible like per account.

Community posts use the `smashcapes-tier-posts` D1 database through the Worker in `worker/`. The curated static catalog stays in the separate data repository. On Cloudflare, create a D1 database with that name and set its ID in `worker/wrangler.jsonc`. Authenticate Wrangler and run:

```sh
npx wrangler d1 migrations apply smashcapes-tier-posts --remote --config worker/wrangler.jsonc
npx wrangler deploy --config worker/wrangler.jsonc
```

The app defaults to the production Worker. Set `EXPO_PUBLIC_TIER_POSTS_URL` to an HTTPS Worker origin or a loopback HTTP origin to use another deployment in a build. The Worker uses start.gg to verify the connected account before publishing or liking. It does not store start.gg access tokens.

Tier Lists reads the Smashcapes data project's `index.json` and opens individual publications on demand. The category dropdown includes Rankings, Matchups, and Match Play. Use the fighter filter to find specific publications, or browse them from the relevant fighter's page. Open any publication to save it. Use Refresh in the top-right options menu to update the current view.

To publish an Ultimate entry, add a JSON document to `publications/` in the data repository and run `node scripts/build-index.mjs`. For Melee and Rivals II, use `melee/publications/` or `roa2/publications/` and pass `melee` or `roa2` to the script. All catalogs use the categories in `library-categories.json`. Game-specific catalog folders also support `tier_lists/`, `matchup_charts/`, and `fighters/`. Keep document IDs stable so existing bookmarks can reopen them.

New documents use `schemaVersion: 1`, `game: "ssbu"`, `game: "melee"`, or `game: "roa2"`, a unique slug `id`, `title`, `author`, `publishedAt` (YYYY-MM-DD), and one or more `categoryIds`. Optional fields include `sourceUrl`, `summary`, `fighterIds` using roster IDs, and `tags` for moves, mechanics, and situations.

Add an optional `description` (up to 6,000 characters) to explain a publication above its content and an optional `caption` (up to 600 characters) for a note below it. Both are plain text in the publication JSON, and both work with rankings, matchup charts, and Match Play publications. The `summary` appears in the catalog and serves as the description when the publication has no `description`.

| Type | Content |
| --- | --- |
| `tier-board` | `tiers` with a `label` and `entries`. An entry is a text label or an object with a `label` and optional `fighterId`. Set `showFighterLabels: false` for icon-only fighter entries. Text-only entries still show their labels. |
| `table` | `columns` with a `label` and optional `type` (`text`, `number`, `percent`, or `fighter`), and `rows` with cells in the same order. Use `null` for an unknown value. |
| `guide` | `blocks` of type `text` (optional `heading` and required `text`), `tier-board`, or `table`. Use text blocks for conditions and reasoning alongside the data. |

An optional `fighterProfiles` array can list files under a catalog's `fighters/` folder. Each document uses `schemaVersion: 1`, `type: "fighter-profile"`, the matching `game`, and a `fighterId`. Optional arrays accept `players` with `tag`, `playerId`, `detail`, and `sourceUrl`, `results` with `label`, `eventId`, and `url`, and `links` with `label` and `url`. Player and event IDs are start.gg IDs.

Edit `vod_channels.json` in the data repository to approve YouTube channels per game. Under `games.ssbu`, `games.melee`, or `games.roa2`, use the channel's stable `UC…` ID as the key and give it a `name`. All channels exclude conflicting game and fighter names. Channels listed for multiple games require a game name or distinctive fighters. Set `requireGameTag: true` to apply the same check to a channel listed for one game. Ambiguous titles are skipped. The app treats Walito_10 as a shared Ultimate and Rivals II channel when an older catalog lists it only under Ultimate. The app checks the video's actual channel ID and caches the last valid list for offline use.

## Assets and stats

Ultimate stock icons use the supplied [SSBU Stock Icons by Max_Hamm](https://www.reddit.com/r/smashbros/comments/1g8u7ug/i_made_200x200_pixel_versions_of_every_stock_icon/), with the original Ridley icon retained. The supplied **Super Smash Bros Ultimate Fighters** pack provides portraits and the Ridley and Random icons. The Dreamscapes launcher artwork lives in `mobile/assets/brand` and provides the launcher, Android adaptive icon, and web favicon.

Profile results cover completed Ultimate singles sets loaded so far. Set counts exclude byes and disqualifications. Main, secondary and a single pocket pick follow recorded game picks, matchup stats show their sample sizes, and missing picks stay unknown.

## Data freshness and brackets

Smashcapes keeps account, event, and profile responses on the device and opens saved pages without another API request. Use Refresh in the top-right menu to update the current page. Refreshing a saved player also updates their name, team and avatar in Saved. The star toggles saved items. Settings lets you set separate minimum pick shares for secondary and pocket fighters. Saved players open in the selected game. My tournaments shows upcoming and active start.gg registrations alongside past events. A selected bracket pool loads every published match automatically, with progression lines from start.gg set prerequisites. The Seeding view shows the organizer’s published phase seed order.

The launcher uses the Smash Ball symbol from the supplied Smash Ultimate Assets pack, credited there to Toomai Glittershine for SmashWiki. The bracket view continues to use fighter stock icons in match rows, where character selections are available.

## Android updates

Smashcapes checks the latest stable GitHub release on launch. The **Check for updates** link beside the sidebar version opens the changelog. **Later** dismisses an optional release until another version appears. Android asks for confirmation before installing the downloaded APK.

Publish a stable tag such as `v1.2.0` with a signed `Smashcapes-v1.2.0-android-arm64.apk` asset. Use the existing package ID and signing key, increase Android's version code, and match the app version to the tag. The app checks the asset size and SHA-256 digest from GitHub before handing it to Android.

Releases are optional by default. To require a minimum version, include the following on its own line in the release notes and carry it forward in later releases as long as the minimum applies.

```html
<!-- smashcapes:min-version=1.2.0 -->
```

With this example, Android clients below 1.2.0 must update. Clients already on 1.2.0 or newer can defer the release. A known minimum stays in effect offline. The updater is available in builds that include it.
