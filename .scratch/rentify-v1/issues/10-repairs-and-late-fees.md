# 10: Repairs and late fees

**What to build:** A landlord adds a repair charged back to the tenant, or a late fee, with a typed amount — so everything a tenant owes sits in one place. The app may point out that a tenant is late; it never charges a fee on its own.

**Blocked by:** 07

**Status:** ready-for-agent

- [ ] A charge can be added by hand against a lease with a category and a typed amount
- [ ] Categories: rent, repair, late fee, other. Rent charges are still generated automatically and are not entered this way
- [ ] Manual charges enter the ledger exactly as rent does: payable, partly payable, and falling into arrears the same way
- [ ] Late fees are never applied automatically under any circumstance
- [ ] A late lease may be flagged with an offer to add a fee, which the landlord accepts or ignores
- [ ] Manual charges are soft-deleted like any other financial record
- [ ] Utility bills, meter readings and bill splitting are explicitly not built
