# 14: Rent increases

**What to build:** A landlord raises the rent from a month of their choosing. From that month on the new amount applies; every earlier month still shows what was actually charged at the time.

**Blocked by:** 05

**Status:** ready-for-agent

Rent is a series of periods, never a single mutable number. Increases are always manual — nothing a tenant owes changes without the landlord saying so, and there is no automatic escalation.

- [x] Rent is stored as a series of periods, each with an effective-from date and an amount
- [x] Raising the rent adds a period; it never edits an existing one
- [x] Charges already generated for earlier months keep their original amounts
- [x] Charges generated after the increase use the new amount
- [ ] The statement shows the correct rent for each month across an increase
- [x] No automatic escalation of any kind is built
- [x] Renewal extends a lease's end date rather than creating a new lease, keeping the ledger continuous
- [x] Tests cover an increase mid-lease and a statement spanning it
