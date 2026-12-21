# 06: Record a payment

**What to build:** A landlord records money received against a lease — the full amount or part of it — while standing at the property with no signal, and the lease immediately shows what is still outstanding.

**Blocked by:** 05

**Status:** ready-for-agent

Establishes the commands pattern that every later write inherits (ADR-0004): one function per real-world act, invariants validated inside it, a single batched write, and an activity record appended. Screens never call Firestore. Soft deletion is part of this pattern from the start, not retrofitted.

Also establishes the ledger derivation: one pure function taking a lease, its charges, its payments and a date, returning every money figure the app displays.

- [x] A payment records amount, method (cash, bank transfer, JazzCash, Easypaisa, cheque), date received, note, and who recorded it
- [x] Date received is separate from date recorded and defaults to today but is editable
- [x] Partial payments are accepted normally; the lease shows the remaining amount
- [x] A payment that would overpay a charge produces a warning, not a refusal
- [x] A payment dated before the lease started produces a warning, not a refusal
- [x] Every command writes in a single batch and appends an activity record naming the actor
- [x] Payments are soft-deleted, never removed
- [ ] Recording works fully offline and survives a force-quit before sync
- [x] Ledger derivation is a pure function with no I/O and no ambient clock, tested as tables of cases with no mocks
