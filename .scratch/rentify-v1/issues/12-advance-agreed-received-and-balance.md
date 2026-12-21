# 12: Advance: agreed, received, and balance

**What to build:** The advance a tenant hands over is tracked as its own balance, entirely separate from rent, so money being held is never mistaken for money earned. A lease can honestly show "₨90,000 agreed, ₨60,000 received" when the tenant paid it in two parts.

**Blocked by:** 06

**Status:** ready-for-agent

Keeping the advance out of the ledger is the highest-value modelling rule in the app; conflating the two is the failure this product exists to prevent.

- [x] The lease carries an agreed advance amount
- [x] The received amount is built from payments targeted at the advance, using the same payment record as rent
- [x] Agreed and received are shown separately, so a part-paid advance is visible
- [x] The advance can be received in any number of instalments
- [x] The advance has its own panel and its own running balance on the lease screen
- [x] Nothing about the advance appears in the ledger or in the statement
- [x] An advance may be flagged non-refundable; this changes no mechanics, only the settlement
- [x] Tests assert that no advance payment ever alters rent arrears
