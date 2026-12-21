# Architecture

Reading order: [`CONTEXT.md`](../CONTEXT.md) for vocabulary, [`SPEC.md`](./SPEC.md) for
the rules, this file for how it is built, [`adr/`](./adr) for why.

Vocabulary from the codebase-design skill is used exactly: **module**, **interface**,
**implementation**, **depth**, **seam**, **adapter**, **leverage**, **locality**.

## Shape

Three regions, and the dependency arrow only ever points downward.

```
┌──────────────────────────────────────────────────┐
│  App — screens                                   │
│  render derived views · call commands            │
│  no arithmetic, no writes, no dates              │
└───────────────┬──────────────────┬───────────────┘
                │ reads            │ writes
┌───────────────▼──────────┐  ┌────▼───────────────┐
│  Portfolio store         │  │  Commands          │
│  usePortfolio()          │  │  one per real act  │
└───────────────┬──────────┘  └────┬───────────────┘
                │                  │
┌───────────────▼──────────────────▼───────────────┐
│  Domain — pure functions over plain data         │
│  ledger · rentSchedule · expectedPayDay · money  │
│  no I/O, no clock, no Firestore                  │
└──────────────────────────────────────────────────┘
┌──────────────────────────────────────────────────┐
│  Platform — the seams to the outside             │
│  firestore sync · clock · auth                   │
└──────────────────────────────────────────────────┘
```

The domain does not import from platform, the store, or the app. It cannot: it takes
everything it needs as arguments, including the current date.

## The four seams

Four, and only the last needs adapters at all.

| Seam | Interface | Adapters |
|---|---|---|
| Portfolio store | `usePortfolio()` | one (Firestore) |
| Domain | pure functions | none — plain data |
| Commands | one function per act | one (Firestore) |
| Clock | `today()` | two: system, fixed |

The Clock is the only place two adapters exist, which is what makes it a real seam rather
than a hypothetical one. Everything date-driven takes a Clock, so every date rule is
testable.

## Modules

### Portfolio store

**Interface**

```ts
type SyncStatus = 'loading' | 'ready' | 'offline'

function usePortfolio(): { status: SyncStatus; portfolio: Portfolio }
```

`Portfolio` holds landlords, properties, units, tenants, leases, charges, payments and
settlements — the whole portfolio, in memory.

**Implementation** owns every Firestore listener, cache warm-up, offline reconciliation,
and the once-per-session materialisation of missing rent charges.

**Why deep:** every screen learns one interface and gets the entire portfolio, already
derived. Sync bugs have one home. Offline behaviour is identical on every screen because
there is only one implementation of it.

**Scale ceiling:** loading everything holds to roughly 500 units / 60k charges. Past that,
switch to a rolling window of recent months *inside the implementation*. No caller
changes, no test changes. This is the seam that absorbs growth.

### Ledger

**Interface**

```ts
function deriveLedger(
  lease: Lease,
  charges: Charge[],
  payments: Payment[],
  asOf: PakistanDate,
): LedgerView
```

`LedgerView` carries the statement lines, charged-to-date, paid-to-date, arrears, credit,
advance agreed, advance received, and the lease's collection status.

**Hides:** payment allocation order, proration, partial payments, arrears carry-forward,
credit application, and the separation of advance from rent.

**Why deep:** every money figure the app displays comes from this one function. The
Settlement uses it too. One implementation, N call sites; money bugs concentrate in one
module rather than drifting apart across three screens.

### Rent schedule

**Interface**

```ts
function expectedCharges(lease: Lease, through: Month): Charge[]
```

Returns charges with deterministic identifiers of the form `{leaseId}_{YYYY-MM}`
(ADR-0002), so two devices generating the same month offline converge on one document
rather than two.

**Hides:** rent period lookup, first- and final-month proration, and the identifier
convention.

### Expected pay day

**Interface**

```ts
function expectedPayDay(lease: Lease, payments: Payment[]): DayOfMonth
```

**Hides:** the three-payment threshold, the median of the last six, the lease-start+5
fallback, clamping into the rent window, and the landlord override.

Small, but it is the feature that distinguishes the product. Keeping it a module means the
rule can be tuned in one place, tested as tables of payment histories, and changed without
touching a screen.

### Money

**Interface**

```ts
type Money  // branded integer PKR

add · subtract · prorate(amount, days, ofDays) · allocate(amount, weights) · format(money, locale)
```

**Hides:** rounding. Proration and allocation both produce fractions, and a ledger has to
balance exactly — `allocate` guarantees the parts sum to the whole with no rupee lost.
Formatting lives here too, so Urdu formatting has one home rather than one per screen.

### Commands

**Interface** — one function per real-world act:

```
addRental · recordPayment · addCharge · adjustFromAdvance
raiseRent · endLease · settleLease · softDelete
inviteLandlord · acceptInvite · leavePortfolio
```

Each one validates the invariants from SPEC, performs a **single batched write**, and
appends an activity record. Screens never touch Firestore directly.

**Why deep:** refusing overlapping leases, warning on overpayment, soft deletion and the
activity feed stop depending on whoever wrote the screen remembering to do them. The
interface reads as the domain, and it maps one-to-one onto what the security rules
enforce.

### Clock

**Interface**

```ts
interface Clock { today(): PakistanDate }
```

Two adapters: a system clock pinned to `Asia/Karachi`, and a fixed clock for tests.

Without this seam, nothing date-driven is testable and the device's timezone silently
decides when the 1st is.

## Firestore layout

```
/portfolios/{portfolioId}
    name, createdBy, memberUids[], members{}, createdAt
  /invites/{inviteId}
  /properties/{propertyId}
  /units/{unitId}
  /tenants/{tenantId}
  /leases/{leaseId}
  /charges/{leaseId}_{YYYY-MM}      ← deterministic, ADR-0002
  /payments/{paymentId}
  /settlements/{leaseId}
  /activity/{eventId}
```

Nesting under the portfolio means security rules make **one membership check at the
portfolio document**, rather than denormalising a member list onto every document.

## Security rules

With no backend, rules are the entire enforcement layer. They must:

- confine every read and write to portfolios the signed-in landlord is a member of
- prevent removal of the Creator
- mirror the refusals in SPEC (no second active lease on a unit; no deleting a leased unit)
- forbid hard deletion of anything financial

They get their own emulator test suite. Treat a gap in the rules as a data-loss bug.

## Testing

The domain is where the test weight goes: plain data in, plain data out, no mocks. Commands
run against the Firestore emulator. Screens are not where behaviour is tested — if a screen
test is needed to check a number, the number is in the wrong module.

Details in [SPEC.md § Testing Decisions](./SPEC.md#testing-decisions).

## Build order

| # | Step | Notes |
|---|---|---|
| 0 | Project setup | Expo, dev client, local Android builds (EAS deferred), React Native Firebase, New Architecture. i18n scaffolding and logical `start`/`end` styling from the first component |
| 1 | Clock | Small; everything downstream depends on it being a seam |
| 2 | Portfolio store | The load-bearing decision — see ADR-0003 |
| 3 | Auth | Email/password only; portfolio created on first sign-in |
| 4 | Add a rental | One form creating Property + Unit + Tenant + Lease. Get the ten units in |
| 5 | Money, Rent schedule | Charge generation, prorated ends |
| 6 | Ledger | The statement, arrears, credit |
| 7 | Home screen | The single sorted surface |
| 8 | Commands, payments | Recording money, invariants, activity |
| 9 | Expected pay day | Prediction and override |
| 10 | Advance | Panel, receipts, adjustments |
| 11 | Rent increases | Rent periods |
| 12 | Ending a lease | Vacancy, then Settlement |
| 13 | Expiry | 30-day cards |
| 14 | Sharing | Invites, membership, activity feed, soft delete |

Localisation readiness is not a step. It is a discipline in every step.

## Rejected

**A custom offline write queue.** React Native Firebase already persists and replays writes
natively (ADR-0001). A second queue on top fails the deletion test: remove it and complexity
does not reappear across callers, it simply goes away. Revisit only if writes ever need
ordering guarantees Firestore does not provide.
