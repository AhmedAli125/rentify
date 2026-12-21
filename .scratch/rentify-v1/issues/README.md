# Rentify v1 — tickets

Twenty tracer-bullet tickets covering the whole of v1, from
[`docs/SPEC.md`](../../../docs/SPEC.md) and
[`docs/ARCHITECTURE.md`](../../../docs/ARCHITECTURE.md).

Each ticket cuts a complete path through every layer and is verifiable on its own.
Numbering is dependency order: a ticket's blockers always have lower numbers.

| # | Ticket | Blocked by |
|---|---|---|
| 01 | Project skeleton and a running dev build | — |
| 02 | Clock, Money, and localisation scaffolding | 01 |
| 03 | Sign in and land in a portfolio | 01 |
| 04 | Add a rental and see it listed | 02, 03 |
| 05 | Rent charges appear each month | 04 |
| 06 | Record a payment | 05 |
| 07 | Arrears, credit and the rent window | 06 |
| 08 | Expected Pay Day | 07 |
| 09 | The home screen | 08 |
| 10 | Repairs and late fees | 07 |
| 11 | Lease statement | 07, 10 |
| 12 | Advance: agreed, received, and balance | 06 |
| 13 | Advance adjustments | 07, 12 |
| 14 | Rent increases | 05 |
| 15 | Ending a lease and vacancy | 09 |
| 16 | Settlement | 13, 15 |
| 17 | Invite a second landlord | 03 |
| 18 | Activity feed and restore | 06 |
| 19 | Security rules audit and emulator suite | 16, 17 |
| 20 | Ship to two devices | 19 |

**Critical path:** 01 → 03 → 04 → 05 → 06 → 07 → 08 → 09 → 15 → 16 → 19 → 20.

**Can be picked up whenever their blockers clear:** 02, 10, 11, 12, 13, 14, 17, 18.
Ticket 17 needs only sign-in and could be done at almost any point.

Three tickets establish patterns everything after them inherits, so they deserve care:

- **04** establishes the portfolio store — one subscription, screens never query (ADR-0003)
- **05** establishes deterministic charge identifiers (ADR-0002)
- **06** establishes the commands pattern: validate, batch, log activity, soft delete (ADR-0004)

Requires the developer, in ticket 01: a Firebase project (Android app, Email/Password
auth, Firestore) and its `google-services.json`. EAS is not needed until ticket 20.
