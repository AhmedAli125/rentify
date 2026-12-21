# 05: Rent charges appear each month

**What to build:** On the first of each month, every active lease acquires that month's rent charge without anyone doing anything. A lease that started mid-month gets a prorated first charge, proposed by the app and overwritable by the landlord. Two landlords whose devices are both offline on the 1st do not produce two charges.

**Blocked by:** 04

**Status:** ready-for-agent

Charges are derived on the client and written under deterministic identifiers (ADR-0002). Generation happens in the portfolio store's sync, not in a screen: it must not depend on which screen the landlord opens first, and must not run twice per session.

- [x] Rent charges are generated from the lease's rent periods and the calendar month
- [x] Charge identifiers are deterministic; generating twice produces one charge, not two
- [ ] Two devices generating the same month while offline converge on a single charge after sync
- [x] A lease starting mid-month produces a first charge prorated by days
- [ ] Any proposed prorated amount can be overwritten with a typed figure
- [x] Generation is verifiable by advancing the fixed clock, without waiting for a real month boundary
- [x] Generation is independent of navigation: it happens whichever screen is opened first
- [x] Tests cover a mid-month start, a full month, and a month with no active lease
