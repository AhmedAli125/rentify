# 15: Ending a lease and vacancy

**What to build:** A tenant hands back the keys. The landlord ends the lease, the unit shows as vacant on the home screen, and nothing is deleted — the tenancy stays readable years later. If the tenant still owes money and pays two months later, that payment can still be recorded.

**Blocked by:** 09

**Status:** ready-for-agent

- [x] Ending a lease sets an end date and deletes nothing
- [x] The final month is prorated by days as a proposed, overwritable amount
- [x] The unit becomes vacant and is shown as such on the home screen (from the day after the move-out day, see Decision)
- [x] A closed lease still accepts payments, so arrears paid later are captured
- [x] Ending a lease with outstanding arrears produces a warning naming the amount, not a refusal
- [x] Deleting a unit that is currently leased is refused
- [x] A unit or property carrying history can be archived but not hard-deleted (commands only, see Decision: no screen reaches them yet; Firestore rules cannot see history, so hard-delete is refused by the command, not by rules)
- [x] The same tenant record is reused if they take a new lease later, and their history is visible
- [x] Ending a lease does not create a settlement; that is a separate deliberate step

## Decision: what "ended" means (settled in this ticket)

A lease has one date field, `endDate`, and it is **the last day the lease runs** (inclusive, like the start day).
It plays both roles the SPEC gives it: the term end that a renewal extends, and the move-out day that ending a
lease sets. Ending early just moves it earlier.

- **Running** = not deleted, and `endDate` is null (open-ended) or `endDate >= today`. **Ended** from the day after.
  One function, `isRunning` (`src/domain/portfolio/rentals.ts`), is used by Home, add-rental (`activeLeaseOnUnit`,
  judged on the new lease's start date), place removal and the rentals list. The rent schedule already stopped
  charging after the end month.
- **Vacant** = no running lease covers the unit (and the unit is not archived). Ending on the move-out day itself
  leaves the lease running that day ("Ends {date}" on the rentals list); the unit is vacant from the next day.
- **Arrears on an ended lease stay visible.** Home keeps an ended lease as a card (marked "Lease ended", overdue when
  its arrears are closed) while anything on it is unpaid, and drops it once paid. Ended leases still count in the
  month's collected/expected. The rentals list always shows every lease, ended ones with "Ended {date}".
- **Final month**: `expectedCharges` prorates the end month by days to the end date (and a same-month start and
  end by the days it ran). `endLease` re-proposes the existing end-month charge (a typed `amountOverride` is never
  touched), soft-deletes rent charges generated for later months, and returns the arrears still owed (the warning).
  The End screen shows the proposal and an optional typed amount that overwrites it.
- **Not an automatic expiry model**: a term that lapses without renewal reads as ended (unit vacant, unpaid rent
  stays on Home). The 30-day "expiring" card is the prompt to renew before that happens.
- **Tenant reuse**: add-rental can pick an existing tenant (`tenant: { existingId }`) and shows their earlier leases.

Unverified: no device or live Firebase run; the rules were exercised on the emulator only. Known gaps: no screen yet
calls `removeUnit` / `removeProperty`; extending a lease that ended does not restore a prorated final month's
proposal; the "typed amount" test in `planEnd` treats `amount !== proposedAmount` as typed.
