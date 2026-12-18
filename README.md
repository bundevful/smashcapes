# Smashcapes

A Dreamscapes-style mobile companion for Super Smash Bros. Ultimate. The top-left menu opens your start.gg profile, event history, the fighter roster, Tier Lists, and Saved. Event pages show the venue, attendance, seeds and placements where published, and the pools and rounds of the bracket. Player links in attendees and bracket slots open the corresponding profile.

## Start.gg account setup

Open **Connect with start.gg** on first launch and grant access in the browser. Smashcapes requests the identity scope, saves the connection in device secure storage, and syncs the player and event list at startup. A personal access token saved in the previous Android or iOS build is recognized automatically. During development, **Use a developer token** resolves the authenticated start.gg account with a personal access token.

### Enable browser sign-in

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

Tier Lists reads the Smashcapes data project's `index.json` and opens individual publications on demand. The category dropdown includes Rankings, Matchups, and Match Play. Use the fighter and topic filters to find specific publications, or browse them from the relevant fighter's page. Open any publication to save it. Use Refresh in the top-right options menu to update the current view.

To publish a new entry, add a JSON document to `publications/` in the data repository and run `node scripts/build-index.mjs` there. Categories are defined in `library-categories.json`. The existing `tier_lists/` and `matchup_charts/` documents still work. Keep document IDs stable so existing bookmarks can reopen them.

New documents use `schemaVersion: 1`, `game: "ssbu"`, a unique slug `id`, `title`, `author`, `publishedAt` (YYYY-MM-DD), and one or more `categoryIds`. Optional fields include `sourceUrl`, `summary`, `fighterIds` using roster IDs, and `tags` for moves, mechanics, and situations.

| Type | Content |
| --- | --- |
| `tier-board` | `tiers` with a `label` and `entries`. An entry is a text label or an object with a `label` and optional `fighterId`. Set `showFighterLabels: false` for icon-only fighter entries. Text-only entries still show their labels. |
| `table` | `columns` with a `label` and optional `type` (`text`, `number`, `percent`, or `fighter`), and `rows` with cells in the same order. Use `null` for an unknown value. |
| `guide` | `blocks` of type `text` (optional `heading` and required `text`), `tier-board`, or `table`. Use text blocks for conditions and reasoning alongside the data. |

An optional `fighterProfiles` array can list files under `fighters/`. Each document uses `schemaVersion: 1`, `type: "fighter-profile"`, `game: "ssbu"`, and a `fighterId`. Optional arrays accept `players` with `tag`, `playerId`, `detail`, and `sourceUrl`, `results` with `label`, `eventId`, and `url`, and `links` with `label` and `url`. Player and event IDs are start.gg IDs.

## Assets and stats

The app uses the supplied **Super Smash Bros Ultimate Fighters** pack for fighter stock icons and portraits, including Sora. The Dreamscapes launcher artwork lives in `mobile/assets/brand` and provides the launcher, Android adaptive icon, and web favicon.

Profile results cover completed Ultimate singles sets loaded so far. Set counts exclude byes and disqualifications. Main and secondary follow recorded game picks, matchup stats show their sample sizes, and missing picks stay unknown.

## Data freshness and brackets

Smashcapes keeps account, event, and profile responses on the device and opens saved pages without another API request. Use the Refresh control on a page when you want updated data. My events shows upcoming and active start.gg registrations alongside past events. A selected bracket pool loads every published match automatically, with progression lines from start.gg set prerequisites. The Seeding view shows the organizer’s published phase seed order.

The launcher uses the Smash Ball symbol from the supplied Smash Ultimate Assets pack, credited there to Toomai Glittershine for SmashWiki. The bracket view continues to use fighter stock icons in match rows, where character selections are available.
