# Showcases and the Me page (plan only, 2027-01-01)

Updates `ME_PAGE_PLAN.md`. No app code changes yet.

## 1. Where to add Legends-style showcases

| Priority | Page | What | Size |
|---|---|---|---|
| 1 | Leaderboard | Animated top-3 podium for the current two-month season above the list, numbers counting up | Small |
| 2 | Me | Card flip-in, counting stats, confetti when a milestone unlocks (first hat-trick, 50 goals, first MOTM) | Medium |
| 3 | Season Awards tab | "Award ceremony" for a sealed season: one award revealed at a time, then confetti; replayable | Medium |
| 4 | Match page (finished match only) | Full-time card: final score, top scorer, hat-trick badge, MOTM reveal once voting closes | Medium |
| 5 | Payments | Small tick burst when your payment is marked paid | Small |

Leave alone: live match/referee controls (`DESIGN.md` bans slow animation there), Login, Rules. Players already has tilt cards.

Do first: move `Confetti`, `CountUp` and the podium out of `Seasons/Legends2026.tsx` into shared components. All of these respect reduced motion.

## 2. Replace Home with Me

### Where it stands
Rebuilt from `main` on `feat/me-page`, admin-only at `/me`: Home's content, player card, period stats, milestones and rating breakdown. Home and the nav are unchanged. Not on `main`. `/players/:id` is not built yet.

### Change to the old plan
Launch Me with Phase 1 plus Home's content. Compare, form, records, partnerships, share images and Wrapped come afterwards, instead of all before launch.

### Steps
1. **Me page on `feat/me-page`.** Done.
2. **Move Home's content** (done: all of it is on Me for now; the split below happens at launch):

| On Home | Goes to |
|---|---|
| Unpaid past games (added in v7.9, missing from the old plan) | Me, top, with Pay now |
| Upcoming / live game | Me "Up next" and top of Matches |
| Last result | Top of Matches |
| Season and all-time totals | Leaderboard header |
| Notifications setup | Me settings, plus a one-time prompt |
| Rules link | Me settings |
| Ankita's dashboard | Section on her Me page |

3. **Launch.** `/` opens Me, new nav, names and player cards link to `/players/:id`, delete `Dashboard.tsx`, remove the admin flag. Keep `/leaderboard` and `/seasons?season=N` links working.
4. **Fun extras**, one release each: milestones and confetti, form and records, compare with a friend, partnerships ("best duo", "nemesis"), shareable card, season Wrapped at the end of each two-month season.

### Stale parts of the old plan
- Seasons are now two months, not monthly.
- Version numbers: v6.9 to v7.0 are taken. The launch would be a major release (v9.0 or later).

### To decide
- **Nav:** 5 tabs (Matches, Pay, **Me**, Ranks, Players) with Leaderboard and Hall of Fame merged into Ranks (recommended), or 6 tabs with Me simply taking Home's slot.
