# Rentify v1 — Specification

Vocabulary is defined in [`CONTEXT.md`](../CONTEXT.md) and used exactly here.
Decisions with lasting consequences are recorded in [`docs/adr/`](./adr).
How it is built is in [`docs/ARCHITECTURE.md`](./ARCHITECTURE.md).

## Problem Statement

A landlord with about ten units in Pakistan cannot answer, on the 5th of the month,
who has paid and who has not. The information exists — in a notebook, in WhatsApp, in
memory — but not in one place, and not in a form anyone else in the family can see.

Two moments hurt most:

1. **Collection.** Mid-month, rent has come in from some tenants and not others, several
   paid part of it, one is two months behind, and reconstructing that takes an evening.
2. **Move-out.** A tenant leaves, and the advance taken two years ago has to be settled
   against unpaid rent and damage. The advance was never tracked separately from rent, so
   the arithmetic is a negotiation rather than a record.

Underneath both: only one person holds the state. A brother or a rent collector cannot
help without asking, and nothing they do is visible to anyone else.

## Solution

A mobile app for the landlord side only. Tenants have no account and never see it.

The app opens on what is owed today, sorted so that overdue money is the first thing
visible. Recording a payment takes one tap, works with no signal, and accepts a partial
amount. Anything unpaid when the rent window closes carries forward as arrears on its own.

The advance is kept as its own balance, never mixed into the ledger, and can be drawn
down against a specific month or settled in full when the lease ends.

Rather than reminding on a fixed date, the app learns when each tenant actually pays and
expects them then — so a tenant who reliably pays on the 9th is not flagged on the 2nd.

A second landlord can be invited into the same portfolio and sees exactly the same records,
immediately.

## User Stories

### Access and identity

1. ~~Sign in with Google~~ — deferred past v1; email and password is the only sign-in method.
2. As a landlord, I want to sign in with email and password, so that I need nothing but an email address to use the app.
3. As a landlord, I want a portfolio created for me on first sign-in, so that I can add a rental immediately.
4. As a landlord, I want to invite a family member by email, so that they can see the same records I see.
5. As a landlord, I want an invite to require acceptance, so that access is never granted silently.
6. As a landlord, I want everyone in my portfolio to have identical powers, so that I never have to think about permissions.
7. As the creator of a portfolio, I want to be un-removable by other landlords, so that I cannot be locked out of my own records.
8. As a landlord, I want to leave a portfolio I was invited into, so that I stop seeing records that are not mine.

### Getting set up

9. As a landlord, I want to add a rental in one form — address, rent, tenant, advance, start date — so that entering ten units does not take an evening.
10. As a landlord, I want a single-house property to need no unit setup, so that the common case is not burdened by the rare one.
11. As a landlord, I want to add units to a property that is subdivided, so that an upper and lower portion can be rented separately.
12. As a landlord, I want one lease to cover several units, so that a shopkeeper renting two shops on one handshake is one tenancy, not two.
13. As a landlord, I want a tenant recorded once, so that renting to the same person years later reuses their history.
14. As a landlord, I want to store a tenant's name, phone, CNIC number, an alternate contact and free notes, so that I can reach and identify them.

### Collection — the daily job

15. As a landlord, I want the app to open on what is owed today, so that I do not have to go looking for it.
16. As a landlord, I want overdue units at the top, so that money at risk is the first thing I see.
17. As a landlord, I want to record a payment in one tap from that screen, so that I can do it standing at the door.
18. As a landlord, I want to record a partial payment, so that a tenant paying part of the rent is not a special case.
19. As a landlord, I want the unpaid remainder to carry forward as arrears, so that I do not have to remember what is outstanding.
20. As a landlord, I want to record the date I received money separately from the date I entered it, so that entering Monday's cash on Wednesday does not distort the record.
21. As a landlord, I want to record how a payment arrived — cash, bank transfer, JazzCash, Easypaisa, cheque — so that I can reconcile against my bank.
22. As a landlord, I want to see who recorded each payment, so that I can ask my brother about an entry I do not recognise.
23. As a landlord, I want a warning when a payment would overpay a charge, so that the same rent recorded twice is caught.
24. As a landlord, I want an overpayment to become credit against the next charge, so that a tenant paying a round number does not break the ledger.
25. As a landlord, I want to add repairs and late fees to a lease, so that everything a tenant owes is in one place.
26. As a landlord, I want late fees never applied automatically, so that waiving one for a good tenant does not mean undoing anything.

### Knowing when to ask

27. As a landlord, I want the app to learn when each tenant usually pays, so that I am reminded when *that tenant* is late rather than when the calendar says so.
28. As a landlord, I want a new tenant to get a sensible expected day, so that the app is useful before it has history.
29. As a landlord, I want the expected day shown in plain words on the lease, so that I can judge whether the guess is right.
30. As a landlord, I want to override the expected day, so that a wrong prediction does not train me to ignore the app.
31. As a landlord, I want a chronically late tenant shown as overdue rather than expected, so that the screen is not misleading.
32. As a landlord, I want leases expiring within 30 days flagged, so that I renew before losing the chance to raise rent.
33. As a landlord, I want a vacant unit shown on the same screen, so that the thing costing me money is visible.

### Rent over time

34. As a landlord, I want to raise rent from a month I choose, so that the increase applies going forward.
35. As a landlord, I want earlier months to keep showing the old rent, so that raising rent never corrupts history.
36. As a landlord, I want increases to be manual, so that nothing a tenant owes changes without my saying so.
37. As a landlord, I want the first month prorated by days, so that a mid-month move-in is charged fairly.
38. As a landlord, I want to overwrite any prorated amount, so that what I actually agreed is what the ledger says.
39. As a landlord, I want to extend a lease rather than replace it, so that the ledger stays continuous across renewals.

### Advance

40. As a landlord, I want the advance kept separate from rent, so that money I am holding is never mistaken for income.
41. As a landlord, I want to see the advance agreed and the advance received separately, so that a part-paid advance is visible.
42. As a landlord, I want to receive the advance in instalments, so that a tenant paying it in two parts is not a special case.
43. As a landlord, I want to settle a specific month's rent out of the advance, so that "don't pay the last two months" is a normal action.
44. As a landlord, I want a settlement at move-out subtracting arrears and itemised deductions from the advance, so that I know exactly what to hand back.
45. As a landlord, I want to make the settlement days after the tenant leaves, so that I can inspect the property first.
46. As a landlord, I want the settlement frozen once made, so that it is a record of what was agreed.

### Ending and history

47. As a landlord, I want ending a lease to delete nothing, so that I can look up an old tenancy years later.
48. As a landlord, I want to record a payment against a lease that has already ended, so that arrears paid later are captured.
49. As a landlord, I want a warning, not a refusal, when ending a lease with arrears, so that the app does not block a normal event.
50. As a landlord, I want to be refused when creating a second active lease on the same unit, so that the records cannot become nonsense.
51. As a landlord, I want to be refused when deleting a unit that is currently leased, so that I cannot destroy a live tenancy.

### Records and trust

52. As a landlord, I want a full statement for a lease, so that I can settle an argument about a payment.
53. As a landlord, I want this month's collected-versus-expected total, so that I know where I stand.
54. As a landlord, I want deleted payments to be recoverable, so that a mistake by anyone is not permanent.
55. As a landlord, I want a record of who changed what, so that shared access does not mean untraceable changes.

### Offline

56. As a landlord, I want to record a payment with no signal, so that I can work at the property.
57. As a landlord, I want an offline entry to survive closing the app, so that I never lose one.
58. As a landlord, I want two of us recording offline not to double-charge a tenant, so that shared use is safe.

## Implementation Decisions

### Product boundary

- **Landlord side only.** Tenants are records, not accounts. No tenant-facing surface of any kind.
- **Ledger, not collection.** The app records money that moved elsewhere. No payment gateway, no reconciliation with a provider.
- **Pakistan-first.** PKR, calendar dates in Asia/Karachi, an 11-month agreement norm, cash-dominant payments.
- **Self-serve.** Other landlords can sign up and create their own portfolio; the portfolio is the isolation boundary from day one.

### Places and tenancies

- `Property → Unit`. A property with no subdivisions still has exactly one unit, created automatically and hidden from the interface until a second is added.
- A **Lease** binds one **Tenant** to one *or more* **Units**, with a single combined rent, one **Ledger** and one **Advance**. A tenant vacating some units but not others ends the lease and starts a new one.
- A **Tenant** outlives their leases and is reused across them.
- A unit with no active lease is **Vacant**, and vacancy is surfaced rather than hidden.

### Rent cycle

- **Rent Window is the 1st to the 15th.** A charge exists from the 1st; whatever is unpaid on the 16th becomes **Arrears** and carries forward. There is no further grace — the window is the grace.
- **Rent charges are generated automatically on the 1st**, derived on the client from the lease's rent periods (see ADR-0002). Every other kind of **Charge** — repairs, late fees — is entered by hand with a typed amount.
- **Late fees are never applied automatically.** The app may surface lateness; the landlord decides whether a fee follows.
- **First and final months are prorated by days as a proposed amount, always overwritable.** The negotiated number wins over the computed one.
- **Partial payments are the normal case.** Overpayment becomes credit applied to the next charge.
- **Rent is a series of Rent Periods** (effective-from, amount). Increases are manual, take effect from a chosen month, and never rewrite what earlier months were charged. There is no automatic escalation.
- **Renewal extends a lease's end date** rather than creating a new lease, so the ledger stays continuous.

### Payments

- A payment records amount, method (cash, bank transfer, JazzCash, Easypaisa, cheque), **date received**, note, and who recorded it.
- **Date received is distinct from date recorded**, and it is date received that feeds the Expected Pay Day prediction.
- A payment targets either a specific charge or the advance.

### Advance

- The advance is held as **its own balance, outside the Ledger**, and is never treated as income.
- The lease carries an **agreed** advance; the **received** amount is built from payments targeted at the advance, so a part-paid advance is visible.
- An **Advance Adjustment** is a payment against a specific charge whose source is the advance rather than cash. This single mechanism covers both mid-lease drawdown ("skip the last two months") and the final settlement. The advance's refundability is never declared up front.
- A non-refundable advance is the same record with a flag.

### Settlement

- **A deliberate step after the lease ends**, not an automatic consequence of ending it.
- Computes: advance held, less arrears, less itemised deductions, giving a net amount payable in either direction.
- Frozen once made.

### Expected Pay Day

- Fewer than three payments: **lease start + 5 days**, clamped into the rent window.
- Three or more: **median of the last six payment dates, plus one day**, clamped into the rent window.
- Recomputed after each payment. A landlord override always wins.
- Clamping at both ends is deliberate: a tenant who reliably pays on the 20th should surface as *overdue*, not as *expected today*.
- Displayed in plain words on the lease ("Usually pays around the 5th") so the prediction is inspectable rather than hidden.

### Home screen

- **One surface**, which is both the collection board and the reminder list. There is no separate reminders screen.
- Sorted by urgency: overdue, then expected today, then leases expiring within 30 days, then everything else.
- Portfolio totals — collected versus expected this month — sit at the top.
- Flat list, no grouping, filtering or search, sized for ~10 units.
- With no remote notifications in v1, **this screen is the notification system**.

### Access

- Sign-in by email and password only. Google sign-in is deferred past v1.
- **One role.** Every landlord in a portfolio has identical powers.
- Exactly one exception: the **Creator** cannot be removed by anyone else, and cannot leave without transferring creator status or deleting the portfolio. This guards the only unrecoverable action in an app with no server.
- Invites go by email to people who have already signed up, and take effect only on acceptance.
- **Membership is many-to-many in the data model**; v1 ships no portfolio switcher. A landlord normally belongs to one portfolio; an invitee belongs to two (their own empty one, auto-created at first sign-in, and the shared one), so the shared one opens: the portfolio with more than one landlord wins, then one they were invited into over one they created, then the most recently joined. Leaving the shared portfolio returns them to their own.

### Invariants

| Situation | Behaviour |
|---|---|
| Second active lease on a unit | **Refused** |
| Deleting a unit that is currently leased | **Refused** |
| Ending a lease that still has arrears | **Warned** — arrears carry to settlement |
| Payment dated before the lease started | **Warned** |
| Payment that would overpay a charge | **Warned** |

Refusals are reserved for states with no honest reading. Everything that legitimately
happens in real life is a warning, never a block.

### History and deletion

- Payments, charges and leases are **soft-deleted**.
- Properties and units may be hard-deleted only when they carry no history; otherwise archived.
- Every write records who performed it, surfaced as an activity record. With a single
  all-powerful role, this is the only accountability that exists.

### Platform

- React Native with Expo, targeting **Android only**. iOS is dropped from v1.
- React Native Firebase, not the Firebase JS SDK, because the JS SDK has no Firestore
  offline persistence on React Native (ADR-0001). Development builds are made locally
  (`expo prebuild` / `expo run:android`); EAS is deferred until distribution. Expo Go is
  not usable.
- Firestore documents nested under the portfolio, so security rules make one membership
  check at the portfolio document.
- **No backend.** No Cloud Functions, no Blaze plan. Security rules are the entire
  enforcement layer (ADR-0002).
- All dates are calendar dates pinned to Asia/Karachi, never device local time.
- Distribution is to two Android devices, by a local release build or EAS internal —
  chosen at ticket 20. No store submission in v1.

### Localisation

- Built ready for Urdu, shipped English-only: every string externalised, logical
  start/end styling throughout, no hardcoded left or right.
- **Latin digits and Latin date formats in every language.** Pakistani banking, bills and
  receipts all use Latin digits; Arabic-Indic numerals would read as less trustworthy.
- RTL flipping requires an app restart, so switching language reloads the app.

## Testing Decisions

**A good test here exercises a module through its interface and asserts on returned
values.** It does not reach into implementation, does not assert on how many writes
happened, and does not need a rendered screen to check arithmetic. The domain modules were
shaped specifically so that testing them requires plain data in and plain data out.

- **The Ledger derivation is where the test weight goes.** It takes a lease, its charges,
  its payments and a date, and returns every figure the app displays. Proration, partial
  payments, arrears carry-forward, credit, allocation order and the separation of advance
  from rent are all asserted here, as tables of cases, with no mocks and no I/O.
- **Rent schedule generation** is tested by asserting the set of charges expected for a
  lease through a given month — including a mid-month start, a mid-month end, and a rent
  increase partway through. Idempotence is asserted by generating twice and comparing
  identifiers.
- **Expected Pay Day** is tested as pure input/output over payment histories: below the
  three-payment threshold, at it, with an outlier month, with an override present, and
  with a habitual day outside the rent window.
- **Money** is tested for the rounding cases that matter — proration leaving fractions,
  and allocation across parts summing exactly to the original.
- **The Clock is the seam that makes all of the above testable.** Production uses a
  system clock pinned to Asia/Karachi; tests pass a fixed clock. Two adapters, one real
  seam. Without it, "what happens on the 16th" cannot be tested at all.
- **Commands** are tested against the Firestore emulator, asserting the refusals, the
  warnings, that each write lands as a single batch, and that an activity record is
  always written.
- **Security rules** are tested against the emulator as their own suite, since with no
  backend they are the only enforcement: a landlord from one portfolio must not read or
  write another's documents.
- **Screens are not where behaviour is tested.** They render derived views and call
  commands; if a screen test seems necessary to check a number, the number is in the
  wrong module.

No prior art exists in the repository — this is the first code. These conventions are the
prior art for everything that follows.

## Out of Scope

Locked for v1, and deliberately so:

- Tenant accounts, tenant logins, and any tenant-facing screen
- Payment collection, gateways, JazzCash/Easypaisa integration, reconciliation
- Remote push notifications, SMS, WhatsApp messaging
- Photographs, document scans, file storage of any kind, CNIC images
- Utility bills, meter readings, bill splitting
- Automatic rent escalation
- Export, PDF, sharing a statement outside the app
- Per-property earnings reports, occupancy reports, tax reporting
- Urdu translation (the app is built ready for it, but ships English-only)
- Any role beyond the single landlord role
- Cloud Functions, or any backend
- Search, filtering, or grouping on the home screen
- Store submission
- iOS
- Google sign-in (email and password only in v1)
- A custom offline write queue — React Native Firebase already persists and replays writes

## Further Notes

- **The advance/rent separation is the highest-value modelling decision in the spec.**
  Conflating them is what makes homemade rent spreadsheets fail at move-out, which is
  exactly the moment the record matters most.
- **Expected Pay Day is what distinguishes this from a spreadsheet with reminders**, and
  it is also the feature most likely to be abandoned if it gets the day wrong and cannot
  be corrected. The override is not a nicety.
- **Scale is not a constraint.** Ten units is roughly 2,400 charge documents over a decade
  and a couple of megabytes in memory. The architecture holds to roughly 500 units before
  the load-everything sync strategy needs replacing, and that replacement sits behind an
  unchanged interface.
- **Version churn to check before pinning:** React Native Firebase's New Architecture
  cutover version should be confirmed against its migration guide rather than trusted
  from this document.
- **First real test of the product** is entering ten existing units and using it for three
  months against real tenants, before deciding whether it is worth publishing.
