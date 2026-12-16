# Smashcapes

A Dreamscapes-style mobile companion for Super Smash Bros. Ultimate. The bottom bar opens your start.gg player profile and event history. Event pages show the venue, attendance, seeds and placements where published, and the pools and rounds of the bracket. Player links in attendees and bracket slots open the corresponding profile.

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

## Assets and stats

The app uses the supplied **Super Smash Bros Ultimate Fighters** pack for fighter stock icons and portraits, including Sora. The Dreamscapes launcher artwork lives in `mobile/assets/brand` and provides the launcher, Android adaptive icon, and web favicon.

Profile results cover completed Ultimate singles sets loaded so far. Set counts exclude byes and disqualifications. Main and secondary follow recorded game picks, matchup stats show their sample sizes, and missing picks stay unknown.

## Data freshness and brackets

Smashcapes keeps account, event, and profile responses on the device and opens saved pages without another API request. Use the Refresh control on a page when you want updated data. My events shows upcoming and active start.gg registrations alongside past events. A selected bracket pool loads every published match automatically, with progression lines from start.gg set prerequisites. The Seeding view shows the organizer’s published phase seed order.

The launcher uses the Smash Ball symbol from the supplied Smash Ultimate Assets pack, credited there to Toomai Glittershine for SmashWiki. The bracket view continues to use fighter stock icons in match rows, where character selections are available.
