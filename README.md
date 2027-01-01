# Smashcapes

Check your bracket, scout your next opponent, watch matches, and share tier lists in one app for **Super Smash Bros. Ultimate**, **Super Smash Bros. Melee**, **Project+**, and **Rivals of Aether II**.

> **AI disclosure** · Smashcapes is fully vibecoded. It was built with AI for one purpose — to give players a useful, all-in-one companion for tournament day.

## Get started

1. Download the **Android ARM64 APK** from the [latest release](https://github.com/bundevful/smashcapes/releases/latest). Open the file and follow Android’s installation prompts.
2. Tap **Connect with start.gg**, approve access in your browser, and return to Smashcapes. Your profile and tournament history will load automatically.
3. Open the menu in the top left and pick a game. Your profile, fighter roster, and tier lists switch with it. Project+ includes the community v5 rankings and supports local drafts for your own lists.

## On tournament day

- **Find a tournament.** Use **Discover** to look for upcoming tournaments by game, country, or distance. **My tournaments** shows your registrations and past events across one or all four games.
- **Follow your run.** Open a tournament, select an event, and check **My run** for your next opponent, station, and pool when available. Tap a set to see its score and recorded character picks.
- **Navigate the bracket.** Drag to pan and pinch to zoom. Open **⋮ → Bracket options** to highlight a player by tag or seed, jump to a match, or fit the bracket to your screen.
- **Scout an opponent.** Tap a player in the bracket or attendee list. Check **Head-to-Head** for repeat opponents, **Matchups** for character records, or **⋮ → Compare** to put two profiles side by side.

## Understand the stats

Profiles use the completed singles sets loaded from start.gg. Set records exclude byes and disqualifications. For a longer history, open **⋮ → Load older sets** when available.

Main, secondary, and pocket picks come from recorded game selections. Missing picks stay unknown. You can adjust the minimum pick share for a secondary and one pocket fighter in **Settings**.

Open **VODs** on a profile and tap a replay to watch it on YouTube. Smashcapes searches approved channels and uses fighter names to help identify the game when a title leaves it out. **View set** appears when a replay matches a specific bracket set.

## Tier lists and saved items

Browse curated lists and player posts together in **Tier Lists**. Filter by category or fighter, then sort by **Most recent**, **Most liked**, or **Oldest**. Tap an author’s name or picture to visit their profile.

To make a list, tap **+ Create** and drag fighters from the searchable tray into tiers. Tap a tier label to rename it, or hold and drag it to reorder the tier. Tap **Post** to publish, or close the editor and save a private draft on your device. **My tier lists** holds your drafts and published posts.

Tap the **star** to save a player, event, or tier list. Saved players open in the game you’re currently browsing. Smashcapes caches data on your device. Use **⋮ → Refresh** for the latest results or to update a saved player’s name, team, and avatar.

## Updates and credits

Android checks for updates at launch. Tap **Check for updates** beside the version in the sidebar to read the changelog. You can defer optional updates with **Later**. Android asks for confirmation before installing an update.

The sidebar’s **Credits** link lists artwork and data sources. Most Ultimate stock icons come from [Max_Hamm’s stock icon pack](https://www.reddit.com/r/smashbros/comments/1g8u7ug/i_made_200x200_pixel_versions_of_every_stock_icon/). The launcher uses the Smash Ball symbol by Toomai Glittershine for SmashWiki.

---

## Developer reference

### Run locally

Use Node 24 or newer. Copy `.env.example` to `.env` if you need local configuration.

```sh
npm ci
npm start
npm run check
```

Use `npm run web` for the browser preview. A developer token can be entered in the preview to test the screens. The optional Node API and SQLite tournament-import tools remain available with `npm run api` and `npm run import -- <start.gg event or tournament URL>`.

### Browser sign-in

The app uses the public Smashcapes authorization Worker by default. For a separate deployment, set `EXPO_PUBLIC_AUTH_URL` to your gateway origin at build time. The Worker in `auth-worker/` uses the D1 migrations in `worker/migrations/`, an OAuth client ID and redirect URI in its configuration, and a Cloudflare secret named `STARTGG_CLIENT_SECRET`. Keep the secret on the server.

### Self-host the Node gateway

1. Create a start.gg OAuth Application in Developer Settings and give it the HTTPS callback `https://YOUR-API-HOST/auth/startgg/callback`.
2. Run the Node API on that host with `STARTGG_CLIENT_ID`, `STARTGG_CLIENT_SECRET`, and `STARTGG_REDIRECT_URI` set. The redirect URI must match the registration.
3. Set `EXPO_PUBLIC_AUTH_URL` to the API origin when building the app. Keep the OAuth client secret on the API host. The service handles code exchanges and refreshes. The phone reads tournament data directly from start.gg.

The developer portal documents authorization scopes and the code exchange. [start.gg OAuth documentation](https://developer.start.gg/docs/oauth/oauth-overview/)

### Community tier lists

Community posts use the `smashcapes-tier-posts` D1 database through the Worker in `worker/`. The curated static catalog stays in the separate data repository. On Cloudflare, create a D1 database with that name and set its ID in `worker/wrangler.jsonc`. Authenticate Wrangler and run:

```sh
npx wrangler d1 migrations apply smashcapes-tier-posts --remote --config worker/wrangler.jsonc
npx wrangler deploy --config worker/wrangler.jsonc
```

The app defaults to the production Worker. Set `EXPO_PUBLIC_TIER_POSTS_URL` to an HTTPS Worker origin or a loopback HTTP origin to use another deployment in a build. The Worker uses start.gg to verify the connected account before publishing or liking. It does not store start.gg access tokens.

### Curated catalog and VOD channels

To publish an Ultimate entry, add a JSON document to `publications/` in the data repository and run `node scripts/build-index.mjs`. For Melee, Project+, and Rivals II, use the corresponding `melee/`, `pplus/`, or `roa2/` folder and pass that game key to the script. All catalogs use the categories in `library-categories.json`. Game-specific catalog folders also support `tier_lists/`, `matchup_charts/`, and `fighters/`. Keep document IDs stable so existing bookmarks can reopen them.

New documents use `schemaVersion: 1`, `game: "ssbu"`, `game: "melee"`, or `game: "roa2"`, a unique slug `id`, `title`, `author`, `publishedAt` (YYYY-MM-DD), and one or more `categoryIds`. Optional fields include `sourceUrl`, `summary`, `fighterIds` using roster IDs.

Add an optional `description` (up to 6,000 characters) to explain a publication above its content and an optional `caption` (up to 600 characters) for a note below it. Both are plain text in the publication JSON, and both work with rankings, matchup charts, and Match Play publications. The `summary` appears in the catalog and serves as the description when the publication has no `description`.

| Type | Content |
| --- | --- |
| `tier-board` | `tiers` with a `label` and `entries`. An entry is a text label or an object with a `label` and optional `fighterId`. Set `showFighterLabels: false` for icon-only fighter entries. Text-only entries still show their labels. |
| `table` | `columns` with a `label` and optional `type` (`text`, `number`, `percent`, or `fighter`), and `rows` with cells in the same order. Use `null` for an unknown value. |
| `guide` | `blocks` of type `text` (optional `heading` and required `text`), `tier-board`, or `table`. Use text blocks for conditions and reasoning alongside the data. |

An optional `fighterProfiles` array can list files under a catalog's `fighters/` folder. Each document uses `schemaVersion: 1`, `type: "fighter-profile"`, the matching `game`, and a `fighterId`. Optional arrays accept `players` with `tag`, `playerId`, `detail`, and `sourceUrl`, `results` with `label`, `eventId`, and `url`, and `links` with `label` and `url`. Player and event IDs are start.gg IDs.

Edit `vod_channels.json` in the data repository to approve YouTube channels per game. Under `games.ssbu`, `games.melee`, `games.pplus`, or `games.roa2`, use the channel's stable `UC…` ID as the key and give it a `name`. All channels exclude conflicting game and fighter names. Channels listed for multiple games require a game name or distinctive fighters. Set `requireGameTag: true` to apply the same check to a channel listed for one game. Ambiguous titles are skipped. The app treats Walito_10 as a shared Ultimate and Rivals II channel when an older catalog lists it only under Ultimate. The app checks the video's actual channel ID and caches the last valid list for offline use.

### Android release setup

Publish a stable tag such as `v1.2.0` with a signed `Smashcapes-v1.2.0-android-arm64.apk` asset. Use the existing package ID and signing key, increase Android's version code, and match the app version to the tag. The app checks the asset size and SHA-256 digest from GitHub before handing it to Android.

Releases are optional by default. To require a minimum version, include the following on its own line in the release notes and carry it forward in later releases as long as the minimum applies.

```html
<!-- smashcapes:min-version=1.2.0 -->
```

With this example, Android clients below 1.2.0 must update. Clients already on 1.2.0 or newer can defer the release. A known minimum stays in effect offline. The updater is available in builds that include it.
