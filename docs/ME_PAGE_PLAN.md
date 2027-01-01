# StatTracker — "Me" Page & Navigation Plan

**Created:** 2026-11-15 (app version v6.8)
**Goal:** replace the little-used Home page with a personal **Me** page that sits in the centre of the bottom nav and becomes the app's landing screen.
**Status:** Planned. Nothing here is implemented yet. Update the status column in §9 as phases ship.

---

## 0. Release strategy — build hidden, launch once

The Me page is built **inside the live app but invisible to normal players**, then switched on in one launch release once it is finished.

- **Route:** `/me` (and `/players/:id` for other players' pages) exists in production but has **no nav link** and no links from other pages.
- **Gate:** `lib/featureFlags.ts` → `canSeeMePage(profile)` returns true only for `role === 'admin'` (decided 2026-11-15: admins only, no tester allowlist). Everyone else hitting `/me` is redirected to `/`.
- **Nothing existing changes** until launch: Home, nav, Players modal, Leaderboard and Hall of Fame stay exactly as they are. Decisions D1–D3 and D6 below are only needed for the launch phase.
- **Safe to ship continuously:** the page is a separate lazy-loaded chunk, so normal players never download it. New RPCs are additive (no changes to existing views). `html-to-image` is imported only inside the Me chunk.
- **Admins** open `/me` directly or via a "Preview Me page" link in the account menu shown only to them, and test on real data.
- **Launch release** = flip the flag for everyone + nav restructure + move Home content + name links. Because the page is already proven, that release is mostly wiring.

Why not a separate branch/preview deploy: it would drift from `main` for weeks, preview URLs need Vercel auth for testers, and it would test against the same DB anyway. A flag on `main` keeps one codebase and real data.

---

## 1. Decisions needed at launch (not before)

| # | Decision | Assumed answer | Why |
|---|---|---|---|
| D1 | Tab count | **5 tabs**, Me in the centre | Centre needs an odd count; 6 labels already truncate on phones. |
| D2 | What merges to get to 5 | **Leaderboard + Hall of Fame → "Ranks"** (two segments on one page) | Both answer "who's best"; Hall of Fame is the least-visited remaining tab. |
| D3 | Landing screen | `/` opens **Me** | Players open the app to check themselves and what's next. |
| D4 | Other players' pages | Same page at `/players/:id`, read-only, visible to all signed-in users | One component, every name in the app becomes a link. |
| D5 | Attribute scale | Squad-relative, 40–99 (FIFA feel), with small-sample smoothing | Raw per-game numbers look tiny and are unfair to new players. |
| D6 | `AnkitaDashboard` | Becomes a section on Ankita's Me page (pink theme already global) | Keeps the personal touch without a separate page. |

---

## 2. Navigation (5 tabs)

```
 Matches    Pay     ( ME )    Ranks    Players
   ⚽        ₹      [avatar]    🏆        👥
```

- **Me** is a raised circular button showing the user's own photo (initials fallback). Active state = green ring around the photo. Badge dot when something needs action (payment due, poll open).
- **Pay** shows a count badge for unpaid dues.
- **Matches** shows a red dot while a match is live.
- Desktop sidebar mirrors the same order; Me at the top.
- The header avatar dropdown is removed — its content (mini stats, sign-out) moves into Me.

### Route map

| Route | Page | Notes |
|---|---|---|
| `/` | **Me** (own) | Replaces `Dashboard` |
| `/players/:id` | **Player page** (same component, read-only) | `/players/<own id>` redirects to `/` |
| `/players/:id/compare/:otherId` | Me page, compare section open | Shareable deep link |
| `/matches`, `/matches/new`, `/matches/:id` | unchanged | Gains "Up next / Live / Last result" strip from Home |
| `/payments` | unchanged | |
| `/ranks` | Leaderboard + Hall of Fame segments | `/leaderboard` and `/seasons` redirect here (old links, notifications) |
| `/players` | Roster | Card tap → `/players/:id` instead of `PlayerDetailModal` |
| `/rules` | unchanged | Linked from Me settings and Matches |

---

## 3. Where Home's content goes

| Home section today | New home |
|---|---|
| "Welcome back" header | Me hero greeting |
| Upcoming / live session card | Matches top strip **and** Me "Up next" card (personalised) |
| Last result card | Matches top strip |
| Season + overall global totals (goals, sessions) | Ranks page header |
| `NotificationsSetup` | Me → Settings (plus a one-time prompt card on Me if notifications are off) |
| Rules link | Me → Settings, Matches header |
| `AnkitaDashboard` | Section on Ankita's Me page (D6) |

After the move, delete `pages/Dashboard.tsx` and its tests' Home-specific parts. Also confirm `PlayersLegacy.tsx` (1,342 lines) is unused and delete it.

---

## 4. Me page — section by section

Order is top-to-bottom on a phone. Sections marked **own** only render on the user's own page.

### 4.0 Up next — **own**
One contextual card, whichever applies first:
1. Live match you're in → "Live · Red 2–1 Blue · Resume"
2. Upcoming game: date/time, your registration (IN / OUT / not answered) with one-tap toggle, payment state (Due ₹80 → Pay / Awaiting verification / Paid ✓)
3. Open award poll → "Vote MOTM for Saturday"
4. Nothing → hidden

Data: `games` + `game_registrations` + `game_payments` for `auth.uid()`, `poll_votes`. Reuses existing Payments queries/hooks.

### 4.1 Player card (hero)
- **The existing player card** (`PlayerTiltCard` look from the Players page), shown large: photo, name, position, OVR from the existing `calculatePlayerRating`, existing tier colours from `PlayerRatingBadge` (Bronze < 75, Silver 75–79, Gold 80–89, Elite 90+), Manager diamond style, on-fire flame from `getOnFirePlayers`.
- No new card design, no new tiers, no new rating.
- Underneath: leaderboard rank for the current season ("#3 this season") using the Leaderboard's existing sort (goals → assists → games → awards).

### 4.2 Rating breakdown (spider chart) — all time
The spider chart shows **the five components the existing rating is already built from** (`lib/playerRating.ts`), nothing invented:

| Axis | Existing component | Raw stat behind it |
|---|---|---|
| Goals | `goalScore` | goals per game vs. position benchmark |
| Assists | `assistScore` | assists per game vs. position benchmark |
| Defence | `gaaScore` | team goals conceded per mini-match (lower is better) |
| Awards | `awardScore` | MOTM + Best Defender + Best GK per game |
| Reliability | `reliabilityScore` | games played |

- Each axis shows the component score 0–100. Dashed outline = squad average of the same component.
- Below the chart, "How your rating is built": `70 base + Goals 8.1 + Assists 2.6 + Defence 3.0 + Awards 1.7 + Reliability 2.9 = 88`, where each part = score × the position weight × 29. Shows which weights apply to the player's position (FWD/MID/DEF/GK).
- Tap an axis → the raw number ("0.8 assists per game, MID benchmark 2.0").
- Requires one refactor: export `calculateRatingBreakdown()` from `playerRating.ts` returning the five scores and weights; `calculatePlayerRating()` calls it so every existing rating stays identical (covered by a test comparing old vs new output for all players).
- **All time only.** `get_player_stats_in_range` does not return goals conceded, mini-matches or MOTM, so a season rating would be wrong (see §6 note).
- Hand-written SVG component, no chart library.

### 4.3 Period filter + stat strip
- Chips: `All time · This season · Last season` (seasons are monthly from S3, so "this month" would duplicate "this season"). They drive the stat strip only (not the rating).
- Season MOTM is counted from `match_awards_view` for the season's sessions because the range RPC lacks it; the season leaderboard rank still uses the Leaderboard page's exact rule so the two always match.
- Stat strip, all already tracked: **Games · Goals · Assists · Wins** (W–D–L for season/month from the range RPC) **· Awards** (MOTM / Best Def / Best GK counts).
- Each stat shows the player's squad rank for that stat in the selected period.
- Data: `player_stats` (all time), `get_player_stats_in_range` (season/month; same call Leaderboard makes).

### 4.4 (merged into 4.2)

### 4.5 Compare
- "Compare" button → bottom sheet with player search (photos, OVR) and quick picks: closest OVR, most-played-with, top of leaderboard.
- Result: both polygons overlaid (green vs. amber), side-by-side mini cards, head-to-head bars for each stat with the winner highlighted.
- **Together vs against** (Phase 3): sessions on the same team (W–L), sessions on opposing teams (who won more), assists between them.
- Deep link `/players/:id/compare/:otherId` so it can be shared.

### 4.6 Form
- Last 5 sessions as W / L chips (session won = team had the most mini-match wins, same rule as the `player_stats` view).
- Goals + assists per session, last 10 sessions, as a small bar chart.
- "On fire" flag if G+A in last 3 sessions is above the player's own average (Leaderboard already has an `onFire` concept — reuse its rule).

### 4.7 Records & milestones
- Records: most goals in a session, most assists in a session, longest scoring streak (sessions), longest unbeaten streak, best partner (most wins together).
- Milestones with progress bars: next of 10/25/50/100/250 goals, assists, games; first hat-trick; first MOTM. Unlocked milestones show a date.

### 4.8 Partnerships
- **Best duo:** teammate who assisted you most / you assisted most.
- **Win-rate partners:** top 3 teammates by win % together (min 3 sessions).
- **Nemesis:** opponent you've lost to most (min 3 sessions).
Each row links to that player's page.

### 4.9 Trophy cabinet
Season awards from `seasons` (Golden Boot top 3, Playmaker top 3, Best Defender, Golden Glove), plus MOTM / Best Defender / Best GK match-award counts. Empty slots shown greyed as goals to chase.

### 4.10 Match log
List of every session: date, mode, team, result, G/A, awards. Tap → `/matches/:id`. Paged 20 at a time.

### 4.11 Share & download — **own** (others' pages get "Share card" only)
| Output | Size | Source |
|---|---|---|
| Player card | 1080×1920 story, 1080×1080 square | 4.1 |
| Comparison | 1080×1350 | 4.5 |
| Season recap ("Wrapped") | 1080×1920, 4 slides | season stats, records, partner, award |
| Match log | CSV | 4.10 |

- Rendered off-screen at fixed size, captured with `html-to-image` (only new dependency).
- Shared via the OS share sheet (generalise `shareQrImage` / `dataUrlToFile` from `lib/upiUtils.ts` into `lib/share.ts`), fallback to download.
- Photos from Supabase Storage need `crossOrigin="anonymous"`; fonts must be embedded or the export falls back to system fonts.

### 4.12 Settings — **own**
Edit photo / position / display name (moves the self-edit part of `PlayerEditModal`), notifications (`NotificationsSetup`), rules, app version + update status, sign out.

### Empty / edge states
- **0 games:** bronze card with "?" attributes, "Play your first game to unlock your card", Up next and Settings still shown.
- **< 3 games:** attributes shown but marked "provisional".
- **GK:** Finishing/Playmaking axes still shown; card leads with Defence + Clutch.
- **Own goals** never count toward Finishing.
- **Deleted/renamed opponents** in compare/partnerships show as "Former player".
- **Not signed in:** `/` redirects to `/login` (same as today's protected index route).

---

## 5. Rule: only stats we already track

Every number on the Me page comes from data the app already records — no new attributes, no new rating, no new data entry.

**Tracked today:** goals (excl. own goals), assists, games (sessions), session wins / draws / losses, team mini-matches and goals conceded, MOTM / Best Defender / Best GK awards, position, season awards (`seasons`), game registration and payment status.

**Derived only by existing logic:** OVR and its five components (`playerRating.ts`), leaderboard rank and sort, on-fire (`streaks.ts`), tier colours (`PlayerRatingBadge`).

Later phases (form, records, partnerships, head-to-head) are new *views* of the same tracked events and team data, not new stats.

---

## 6. Data layer

### Existing (no change)
- `player_stats` view — all-time totals for every player.
- `get_player_stats_in_range(start, end)` — period totals for every player.
- `seasons`, `games`, `game_registrations`, `game_payments`, `poll_votes`.
- Indexes already exist on `events(player_id)`, `events(assisted_by)`, `team_players(player_id)`.

### Existing gap found (not fixed in Phase 1)
`get_player_stats_in_range` returns goals, assists, wins/losses/draws and Best Def / Best GK awards, but **not MOTM, mini-matches or goals conceded**. Leaderboard reads `row.motm_awards || 0`, so season ratings there currently ignore MOTM and use a fixed Defence score. Fixing it would change visible season ratings, so it's a separate decision; the Me page avoids it by showing the rating all-time only.

### New RPCs (one migration per phase)
| RPC | Returns | Feeds |
|---|---|---|
| `get_player_match_log(p_player_id)` | one row per completed session: date, mode, team, team wins, session won?, mini-matches, goals conceded, goals, assists, own goals, awards | Form, records, milestones, match log, CSV |
| `get_player_partnerships(p_player_id)` | per other player: sessions together, wins together, assists to/from, sessions against, wins against | Partnerships, compare quick picks |
| `get_head_to_head(p_a, p_b)` | together W–L, against W–L, assists between | Compare |

All `SECURITY INVOKER`, read-only, completed sessions only, own goals excluded the same way as the `player_stats` view.

### Client
- All Me queries through TanStack Query (per `PERFORMANCE_PLAN.md`): keys `['me', id, period]`, `['matchLog', id]`, `['partners', id]`, `['h2h', a, b]`; `staleTime` 5 min; invalidate on session completion.
- Page is lazy-loaded; card + stat strip render from the shared all-players query first, deeper sections stream in with skeletons.
- No `backdrop-blur` on scrolling content (per performance plan).

---

## 7. Other pages touched

| Page | Change |
|---|---|
| Matches | New top strip: live / up next / last result (from Home). Scorer and award names link to player pages. |
| Ranks (new wrapper) | Segments: Leaderboard · Hall of Fame. Global season/overall totals in header. Rows and award winners link to player pages; "Compare with me" on each row. |
| Players | Card tap navigates to `/players/:id`; admin edit/delete stay as modals launched from the player page. Remove `PlayerDetailModal`. |
| AppLayout | New 5-tab nav with centre avatar button; header avatar dropdown removed; redirects for `/leaderboard`, `/seasons`. |
| Payments | Exposes a small hook for "my due for next game" used by Me Up next and the nav badge. |

---

## 8. Testing

- Unit: `calculateRatingBreakdown` (parts sum to the existing OVR for every position; zero-game player; identical ratings before/after refactor), per-period stat ranks, milestone/streak calculators, share helpers.
- Component: Me renders own vs other (own-only sections hidden), empty states, period switch, compare sheet.
- SQL: each RPC checked against hand-counted fixtures (own goals, undone goals, Winner Stays sessions, 7v7 special mode).
- Manual on device: centre button reach, export images on Android + iOS share sheet, reduced motion.

---

## 9. Phases

Phases 1–6 ship hidden behind `canSeeMePage` (§0). Players see no change until Phase 7.

| Phase | Version | Scope | Visible to | Needs DB? | Status |
|---|---|---|---|---|---|
| 1 | v6.9 | Feature flag + hidden `/me` route. Me page: Up next, card, period filter, stat strip, radar, settings, empty states. `/players/:id` read-only view. | Admins | No | Built (not yet deployed) |
| 2 | v6.10 | Compare (sheet, overlay radar, bars, deep link) | Admins + testers | No | Planned |
| 3 | v6.11 | `get_player_match_log` → form, records, milestones, match log | Admins + testers | Yes (additive) | Planned |
| 4 | v6.12 | `get_player_partnerships`, `get_head_to_head` → partnerships, together/against, trophy cabinet | Admins + testers | Yes (additive) | Planned |
| 5 | v6.13 | Share & download (card, compare, CSV) with `html-to-image` | Admins + testers | No | Planned |
| 6 | v6.14 | Season "Wrapped" recap; polish pass from tester feedback | Admins + testers | No | Planned |
| 7 | **v7.0 launch** | Remove flag. Decide D1–D6. New 5-tab nav with centre Me, `/` → Me, Ranks merge + redirects, Home content moved (§3), Dashboard + `PlayerDetailModal` removed, names link to player pages (§7). | Everyone | No | Planned |

Each release adds a `### vX.Y` entry to the README changelog (hidden phases can say "internal preview").
