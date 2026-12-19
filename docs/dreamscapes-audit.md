# Smashcapes code and Dreamscapes interface audit

Reviewed the main navigation, profiles and rankings, Saved, tournament discovery and details, brackets, fighter pages, and the tier list catalog. Compared Smashcapes with the Dreamscapes palettes and control styles in Tunescapes and Flashcapes. This was a source and interface review. Performance recommendations below identify work to measure on a phone.

## Changes made

| Area | Change |
| --- | --- |
| Rankings | Profiles still show placements. Saving or reopening ranking favorites is now hidden. Previously saved rankings stay in local storage, including when another bookmark is changed. |
| Shared controls | Standard buttons went from 40 to 36 dp. Secondary tabs went from 43 to 38 dp, and dropdown rows from 44 to 40 dp. Dropdown triggers and buttons now line up at 36 dp. Standard buttons and dropdown triggers have 4 dp of vertical hit slop where their containers allow it. |
| App chrome | The standard top bar went from 54 to 50 dp, its icon buttons from 44 to 40 dp, the options menu rows from 48 to 42 dp, and sidebar rows and game buttons to 38 dp. The edge-swipe and options menu offsets now share the header sizing. |
| Dreamscapes | The mobile palette matches the shared base, surface, text, button, border, hover, selection, and accent colors. The compact controls keep the bordered surfaces, understated corner radii, and cyan selected-tab underline used by the desktop apps. Fighter source links now use the shared button implementation. |
| Queries and lists | Refresh invalidates only matching in-flight queries and cache entries. Shared paginated views discard rows when the query changes, while a refresh of the same query can keep the previous results visible. Profile renders reuse the unfiltered statistics while a date or venue filter is active. |

## Code follow-ups

| Priority | Finding and proposed change |
| --- | --- |
| High | Large brackets render every match card and connector together. Live polls also rebuild the layout. Profile a large double-elimination bracket on the Galaxy S10+, then render visible cards and links with a margin around the viewport. Reuse the layout when live updates leave its geometry unchanged. See [the bracket board](../mobile/event-screens.tsx) and [the viewport](../mobile/bracket-viewport.tsx). |
| Medium | Discovery, tournament details, event details, and the bracket viewer share one large module. Extract discovery and bracket screens into focused files and move the paginated hook into a shared module. This would let profiles use pagination without importing the event-screen module for the hook. See [event screens](../mobile/event-screens.tsx) and [profiles](../mobile/profile-screen.tsx). |
| Medium | Tournament overviews show supported side events and teams, while the participation query filters non-singles in Melee and Rivals II. A player who enters only one of those team brackets can miss the parent in My tournaments. Use all supported registrations for that list, and keep singles eligibility in the statistics pipeline. See [account data](../shared/account-data.mjs). |

## Interface upgrades to consider

- **Consistent navigation cues.** Add an event breadcrumb or a compact tournament link in the same position across event details, brackets, and set details. Use the existing Dreamscapes text, icons, and cyan accent.
- **Clearer tournament schedules.** Give the tournament overview a compact day or game filter for larger schedules and label registrations next to the events the player entered. Keep bracket rows tappable and visually distinct from actions.
- **Predictable refresh and filters.** Standardize whether each scrollable data screen uses pull-to-refresh, the options menu, or both. Where a game or date filter is important, keep its label visible at narrow widths and verify the layout with enlarged system text.

## Verification

All 44 tests passed, including a regression for targeted query invalidation. At a 310 px browser viewport, the standard button, category tab, and header icon measured 36, 38, and 40 px respectively. The browser check also confirmed that a ranking still appears on its profile, a legacy ranking favorite stays hidden after editing the saved list, and tournament navigation still opens Resurrection. The Android APK built and passed signature verification.
