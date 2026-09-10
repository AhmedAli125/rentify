# 16: Settlement

**What to build:** Days after the tenant has gone and the property has been inspected, the landlord settles up: the advance held, less unpaid rent, less itemised deductions for damage, leaving a net figure to hand back — or to ask for. Once made, it is a record, not a working document.

**Blocked by:** 13, 15

**Status:** ready-for-agent

This is the second of the two moments the whole app exists for.

- [ ] Settlement is a deliberate step taken after the lease has ended, never automatic
- [ ] It computes advance held, less arrears, less itemised deductions, giving a net amount payable in either direction
- [ ] Deductions are added by hand, each with a description and an amount
- [ ] It draws down the advance through the same adjustment mechanism used mid-lease
- [ ] A non-refundable advance settles correctly, with no refund arising
- [ ] The result is frozen once made and cannot be silently edited
- [ ] The settlement is readable for the life of the portfolio
- [ ] Tests cover: advance exceeds what is owed, what is owed exceeds the advance, and an advance already partly adjusted mid-lease
