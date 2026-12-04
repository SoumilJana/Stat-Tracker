# Plan: Turf booker + collector + money trail

Status: built (v7.1). Migration: supabase/migrations/20261204000000_turf_booker_money_trail.sql

## How our games actually work

- Turf costs **₹800**. Fee is **₹80 × 10 players**.
- The **booker** pays **₹80 advance** to the turf to book the slot. That advance *is* their share.
- The other 9 pay ₹80 each, by UPI (to the collector's account) or cash (at the turf).
- On game day the **balance of ₹720** is paid to the turf, normally by the collector from what they collected.

## Decisions

1. **Booker**: default from the weekly schedule, changeable per game.
2. **Collector**: who everyone pays. Defaults to the booker (normally Asmit for both), changeable per game.
3. **Money trail**: full view in the admin popup **and** in the WhatsApp text everyone sees.

## Data model (one migration)

| Change | Purpose |
|---|---|
| `games.booked_by`, `games.collector_id` (profile ids, nullable; collector NULL = booker) | Who booked / who collects |
| `games.booking_advance` (default 80) | Advance the booker paid the turf |
| `game_schedule.default_booked_by`, `default_collector_id`, `booking_advance` | Defaults for auto-created games |
| `game_payments.method` allows `'BOOKER'` | Booker's share: VERIFIED, amount = advance |
| `game_payments.collected_by` (profile id, or NULL + `paid_to_turf=true`) | Who actually holds each payment. UPI: account owner. Cash: picked at verify, default collector, or "paid at turf counter" |
| `game_money_moves` (game_id, from_user, to_user or TURF, amount, note, created_by, created_at) | Turf balance payments and transfers between people (e.g. Rahul → Soumil ₹160). Partial amounts allowed |
| Public RPC `get_game_money_trail(game_id)` | Names + amounts only (no UTR/reasons), so anyone's WhatsApp share can show everything |
| Backfill `payment_profiles.owner_user_id` | So UPI payments map to a person |

Admin RPCs (audit-logged): `admin_set_booker`, `admin_set_collector`, `admin_record_money_move`,
`admin_delete_money_move`; cash verify takes optional `collected_by` / `paid_to_turf`.

## The calculation (`lib/moneyTrail.ts`, pure + tested)

- **Turf**: cost 800 = advance (booker) + balance 720. Balance paid = sum of moves to TURF + cash paid at the counter.
- **Collected**: verified payments from squad players (booker's advance included as their share).
- **Waiting to check**: UPI claimed but not yet verified (not counted as collected).
- **Due**: squad players not verified.
- **Holds[p]**: payments collected by p + moves into p − moves out of p − refunds p paid out.
- **Owes**: after the turf balance is paid, anyone with Holds > 0 who isn't the booker owes it to whoever paid the turf;
  anyone who paid more to the turf than they held is owed the difference.
- **Surplus/short**: collected − 800.
- Booker's BOOKER row behaves like any payment for fee changes: amount = advance, so if the fee moves
  away from 80 the booker gets a top-up/refund line like everyone else.

## WhatsApp block (added under the squad)

```
🏟️ Turf ₹800 · booked by Soumil (₹80 advance)
💰 Collected ₹640 of ₹800
   Soumil ₹560 (6 UPI, 1 cash incl. advance)
   Rahul ₹160 (2 cash)
⏳ Due: Amit ₹80
🔁 Rahul → Soumil ₹160
✅ Turf balance ₹720: not paid yet
```

## Scenarios (all with turf ₹800, fee ₹80)

1. **Normal week.** Soumil books (₹80 advance) and collects. 6 pay UPI to Soumil (₹480), 3 pay cash at the turf to Soumil (₹240).
   Soumil holds ₹720, pays the turf ₹720. Collected ₹800 of ₹800. Nobody owes anything.
2. **Cash goes to someone else.** As above, but 2 hand cash to Rahul (₹160). Soumil holds ₹560.
   - Soumil pays the full ₹720 → *Rahul → Soumil ₹160*. Mark settled when Rahul passes it on.
   - Or Rahul pays his ₹160 straight to the turf and Soumil pays ₹560 → nothing owed.
3. **Cash paid at the turf counter.** A player hands ₹80 to the turf staff. Admin marks it "paid at turf"; the balance due drops to ₹640.
4. **Someone hasn't paid.** Amit chose pay later. Soumil holds ₹640, pays the turf ₹720 (₹80 from his pocket).
   Trail: *Due: Amit ₹80 → Soumil*. Disappears once Amit pays.
5. **UPI waiting to check / rejected.** Claimed but unverified shows as "₹160 waiting to check", not collected. A rejected claim goes back to Due.
6. **Collector isn't the booker.** Soumil books (₹80), Rahul collects ₹720 and pays the balance. Soumil's advance was his share, so nothing owed.
   If Soumil pays the balance instead → *Rahul → Soumil ₹720*.
7. **Booker changed.** Ravi booked instead of Soumil: Soumil's BOOKER row goes back to unpaid (he pays like everyone), Ravi gets the BOOKER row.
   Anything Soumil already collected shows as owed to whoever pays the turf.
8. **Booker can't play.** Soumil booked but is OUT; his squad slot goes to the waiting list, he stays the booker.
   - 10 others pay → ₹800 collected, balance ₹720 paid, ₹80 extra → *refund Soumil his ₹80 advance*.
   - Only 9 others → ₹720 covers the balance, Soumil's ₹80 shows as "booker's advance not recovered".
9. **Paid player drops out.** Vikram paid ₹80 UPI to Soumil then taps OUT → *Soumil owes Vikram ₹80 refund*.
   If a waitlisted player takes the slot and pays, totals stay whole; if not, ₹80 short at the turf.
10. **Cash dropout.** Same, but Vikram's cash was with Rahul → *Rahul owes Vikram ₹80*.
11. **Waitlisted player pays early.** Arjun pays ₹80 while waiting: shown as "₹80 held for waiting list". Counts once promoted; refund if not.
12. **Fewer than 10.** Only 8 play (incl. booker): ₹640 vs ₹800 → *₹160 short*. Admin can raise the fee to ₹100: the 7 who paid ₹80
    each get *top-up ₹20 due*, and the booker's ₹80 advance also shows *top-up ₹20* (it's his share now ₹100).
13. **15 players (Winner Stays).** Slot goes up by 30 min, so turf becomes ₹1,200 (₹800 + ₹400). Fee stays ₹80 × 15 = ₹1,200.
    Advance stays ₹80, balance at the turf becomes ₹1,120. When the squad hits 15, the app bumps the game's turf cost
    and duration automatically (same moment `squad_capacity` becomes 15).
14. **Paid the wrong UPI account.** Money counts toward that account's owner, who then owes it to whoever pays the turf.
    An account with no owner shows as "Unassigned account" for an admin to fix.
15. **Collector changed mid-week.** Earlier payments stay with the old collector; only new ones go to the new one.
16. **Admin verifies cash they don't have.** Verify asks "Who has this cash?" (default: collector).
17. **Game cancelled.** Every verified payment becomes a refund owed by whoever holds it. The ₹80 advance is not tracked:
    the turf carries it over to a later game, so the trail ignores it.
18. **Over-settled.** Rahul sends ₹200 but owed ₹160 → *Soumil owes Rahul ₹40*.
19. **Payment reverted after a settlement.** Trail recomputes; amounts can go negative and show as reverse debts.
20. **Old games / no booker set.** No turf block in WhatsApp; everything else unchanged. Not back-filled.

## Build order

1. Migration, RPCs, types.
2. `moneyTrail.ts` + tests for every scenario above.
3. Booker/collector/advance pickers (CreateGame, WeeklySchedule, GameHeader edit).
4. Roster "Booked turf" badge; pay screen defaults to collector's UPI; cash verify asks who has it.
5. Reconciliation "Money trail" section with record/settle moves and "turf balance paid".
6. WhatsApp block + payer's line ("You paid ₹80 to Soumil").
7. README `### v7.1` entry.

## This week (Sat 5 Dec, Prime Turf Zone), real names

- Defaults: **Asmit** books and collects. This week admin sets booker **Rick**, collector **Soumil**.
- Rick paid the ₹80 advance → marked paid (BOOKER).
- UPI to Soumil: Anurag, Biswajit, Choton, Aishik = ₹320. Soumil's own ₹80 counts as held by him (collector paying himself).
- Cash at the turf: Boni, Shibam, AishikRC, Bishal = ₹320 (due until handed over).
- Soumil holds ₹400 now; ₹720 once the cash comes in; pays the turf ₹720. Nobody owes anyone.

## Open questions

None. Plan agreed.
