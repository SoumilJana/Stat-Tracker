# StatTracker [![Version](https://img.shields.io/badge/version-v9.4-10b981.svg?style=flat-square)](#)

A high-performance football & futsal match tracking Progressive Web App (PWA) built with **React 19**, **Supabase**, **Tailwind CSS v4**, and **Framer Motion**.

---

## ⚡ Features

- **Game Management & UPI Payments:** Match scheduling, 10-player threshold auto-unlock, waitlist management (auto 15-player Winner Stays promotion), direct UPI payments with dynamic pre-filled vector QR codes, cash reconciliation, and dynamic WhatsApp summaries.
- **Live Active Match Center:** Pitch board rotation, single-screen referee control center, 7v7 Special mode, Own Goals handling, and integrated Winner Stays match clock with referee haptics and audio whistles.
- **Smart Sharing:** Instant WhatsApp-formatted lineup and post-match scorecard sharing with deep link generation.
- **Player Profiles & FIFA-Style Tilt Cards:** 3D interactive player cards, career stats, goals, assists, radar ratings, and awards.
- **Leaderboards & Seasons:** Monthly and all-time rankings, top scorers, assisters, MOTM awards, and Hall of Fame.
- **PWA Ready:** Installable standalone app with offline event queueing and native mobile viewport optimization.

---

## 🛠️ Tech Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Framer Motion, Lucide React
- **Backend / Realtime:** Supabase (PostgreSQL, Realtime Broadcast, Row-Level Security, Edge Functions)
- **State & Data:** TanStack React Query v5
- **PWA & Offline:** `vite-plugin-pwa`, Service Worker, Screen Wake Lock API, Vibration API

---

## 📌 Release & Versioning Policy

StatTracker uses a two-tier **Major.Minor (`X.Y`)** versioning system:
- **Minor Version (`Y`):** Incremented for small upgrades, UI/UX polish, micro-optimizations, and bugfixes (e.g. `2.3` → `2.4`).
- **Major Version (`X`):** Incremented whenever a major feature is added, an architectural overhaul occurs, or a core module is replaced/removed, resetting the minor version to `0` (e.g. `2.x` → `3.0`).
- **Source of Truth:** Defined in `frontend/src/version.ts`, displayed live in the app header (desktop sidebar and mobile top bar) and synced with this README.
- **Changelog:** Every release adds a short entry to the [Changelog](#-changelog) below, listing what changed in that version.

---

## 📝 Changelog

### v9.4
- Full time cards on the Me page: after a match, the winning team and the award winners get a story-sized card to share.
- The Pay page shows the game time as 7:00 AM.

### v9.3
- Head to head on the Me page: pick any player to compare stats and your record on opposite teams, and share it as a story-sized image.

### v9.2
- The manager can follow games but can no longer join or pay for them.
- Players who haven't played yet get a card without numbers on their Me page, and no empty stats panel.

### v9.1
- Switching to the Me tab should no longer stutter: the player card now draws after the navigation slide finishes.

### v9.0
- The app now opens on your own Me page: your player card to share, your stats, how your rating is built, payments due and the next match.
- New five-tab navigation for everyone: Matches, Pay, Me, Ranks (Leaderboard and Hall of Fame) and Players.
- The old Home page is gone, along with its squad match and goal totals.

### v8.2
- Preview (admins only): new five-tab navigation with Me in the middle, and a redesigned player card you can share as an image, with your favourite club and country on it.
- Starting a match from a weekly game no longer fails with "Invalid time value".
- Tighter database permissions: only admins can change matches, seasons and roles, and players can change only their own profile and photos.

### v8.1
- Internal preview (admins only): a new Me page at `/me`, reached from "Preview Me page" in the account menu. Players see no change.
- Shows everything on Home plus your player card, your stats and squad ranks by period, next milestones and how your rating is built.

### v8.0
- Seasons cover two months from 2027 (Jan–Feb, Mar–Apr and so on), so awards are given six times a year. 2026 seasons stay monthly.
- Hall of Fame → All-Time Legends now shows the final 2026 awards, with podiums, confetti and animated cards.

### v7.9
- Players can pay after the game ends. Anyone who played and hasn't been marked paid sees "You haven't paid" on Payments and the Dashboard, with Pay now, until the admin marks them paid.
- Admins get a "Still unpaid from finished games" list on Payments, with Paid UPI and Paid cash buttons. A past game opens from it even after a newer game exists.
- A game is marked finished when its match ends.
- The match page shows who has paid for the game, and warns admins when the squad changed after the teams were set.
- A match, its teams and players are saved together, so a failed save no longer leaves a half-made match behind.

### v7.8
- Hall of Fame has a Share button. It shares the top 3 for each award (Golden Boot, Playmaker, Best Defender, Golden Glove, Man of the Season) with a link that opens that season.
- Man of the Season shows again for seasons not yet sealed, and MOTM counts are back on the monthly leaderboard. The database had stopped returning them on 7 Nov.

### v7.6
- Once a game on the Payments page has been turned into a match, a View Match button opens that match. Convert to Game no longer shows.
- In the Admin Center, Start Match Now becomes Open Match for a game that already has a match.
- A game can only become one match: opening the new-match page for it again goes straight to the existing match.

### v7.5
- A payment stays with whoever received it. Changing who to pay only affects payments marked paid after the change.
- When the collector hands the money to someone else, say the booker, that person gathers the rest and pays the turf. The app no longer asks for it back.
- Who has the money shows who handed it over, e.g. "from Soumil".

### v7.4
- Once 10 players are in, the player count bar moves to the bottom of the Payments page.
- The Turf money card shows Still to pay first, in bigger text, above who has the money.
- New games default to Prime Turf Zone, and the weekly schedule uses it.
- The Payments page header drops its subtitle.

### v7.3
- The green checkmark beside a player now records them as paid by UPI (it used to record cash). Players already ticked on this week's game are corrected.

### v7.2
- The Turf money card's Still to pay list shows just each name and amount, without repeating "cash".

### v7.1
- Each game records who booked the turf and who collects the money. The weekly schedule sets the usual booker and collector; admins can change both, and the booking advance, for any game.
- The booker is always in the squad and shows as "Booked turf": their ₹80 advance counts as their share.
- A new Turf money card shows what's collected against the turf cost, who holds the money, who still has to pay, refunds owed, and the hand-overs that square everyone up. Admins tap Done on a hand-over or record one by hand, and can undo it.
- When marking a payment paid, admins can say who has the money, including cash paid at the turf counter.
- The WhatsApp message now includes the turf money block. Paid players see who they paid.
- At 15 players the slot grows by 30 minutes and the turf cost by half (₹800 → ₹1,200).

### v7.0
- Admins can change the fee per player and the total turf cost at any time, even after payments open.
- Unpaid players owe the new fee. Paid players keep what they paid: if the fee drops they get the extra back, if it rises they owe the rest. The Admin Center lists each difference to settle.
- A player who withdraws after paying is refunded what they paid.
- Admins can remove a player straight from the squad or waiting list on the game page.

### v6.9
- Once 10 players are IN, players on the waiting list can pay too (UPI only), as long as someone in the squad hasn't paid.
- Paying moves them above unpaid squad players; the last unpaid squad player drops to the waiting list and gets a push notification.
- When every squad spot is already paid, payment stays locked for the waiting list so nobody pays for a spot they can't get.

### v6.8
- Winner Stays (3/4 teams) uses the same side-by-side board: both teams on the pitch at once, scores on top, tap a name to record a goal.
- The timer is now a slim strip (countdown, Start/Pause, Reset, settings), and the separate score box and team tabs are gone.
- A "Next up" row shows the waiting teams in order, with "No Goal / Time Up" (now confirmed first) and "Undo last goal" under the board.
- Teams keep their side of the screen when they rotate, so the winner no longer jumps to the left.
- The section under the board is a compact "Teams & Queue" card: every team in play order with its goals and bib colour, a Reorder queue button and End Match Day.
- The match page's Copy button is now a WhatsApp button: it opens WhatsApp with the teams (or final stats) ready to send, like the Payments summary, and still copies the text.

### v6.7
- Live match screen is compact: both teams sit side by side, each with its score on top. The separate score box is gone.
- Tap a player's name to record a goal. The assist / own goal prompt opens as before.
- Goals, assists and own goals show next to each name, and a large "Undo last goal" button sits under the board.
- Works the same for 7v7 (substitutes under a divider); players see the board read-only.

### v6.6
- The app updates itself: it checks for a new version when reopened and every 30 minutes, then reloads on its own.
- Updates wait while you're on New Match or a live match, and load once you leave the screen.
- Clearer WhatsApp message: date, time, place and fee up top, players grouped by Paid, Cash, Checking and Not paid, plus the waiting list.

### v6.5
- Admins can tap a player's payment badge to change their status: Paid (UPI), Paid (Cash), Cash Due, Pay Later or Not paid.
- Fixes old cash payments that showed as Paid. Every change is recorded in the audit log.

### v6.4
- **Convert to Game:** once 10 players are IN, the admin can send the squad straight to New Match to pick teams.
- New Match loads the squad and picks the team count from its size (10 → 2 teams, 15 → 3 teams Winner Stays). "Show all players" adds people outside the squad.
- Players can tap OUT after the roster is locked, until kickoff. Admins can remove a player.
- Anyone who drops out is refunded automatically, the next player on the waiting list moves up, and admins get a notification.

### v6.3
- Cash now shows as **Cash Due** until the admin confirms the money was received on game day.
- Cash players can switch to UPI with "Pay with UPI Instead".

### v6.2
- Players with an unconfirmed payment can pay again or change their payment method.

### v6.1
- UPI "Pay Now" shares the QR code to the payment app.

### v6.0
- Weekly game schedule.
- Push notifications for payments and roster changes.
- Payment privacy, plus automated CI checks and releases.

### v5.4
- Squad order puts paid players first, then those awaiting confirmation, then everyone else.
- A game that reaches 15 players stays at 15, so a dropout no longer bumps paid players to the waiting list.

### v5.3
- Admins can confirm their own payments and enlist several players at once.

### v5.2
- UPI payments can go to more than one recipient.

### v5.1
- Admins can add players to the roster directly.

### v5.0
- Game Management and UPI payment tracking.

### v4.0
- The Drafts page is replaced by the Payments page.
