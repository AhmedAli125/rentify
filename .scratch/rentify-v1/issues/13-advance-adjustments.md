# 13: Advance adjustments

**What to build:** A tenant in month ten says "don't pay the last two months, take it from the advance." The landlord taps adjust-from-advance on that month's charge, and the amount moves out of the advance balance and settles the charge — no cash involved.

**Blocked by:** 07, 12

**Status:** ready-for-agent

This one mechanism covers both mid-lease drawdown and the final settlement, which is why the refundability of an advance never has to be declared when the lease is created.

- [ ] An adjustment is a payment against a specific charge whose source is the advance rather than cash
- [ ] The advance balance decreases and the charge is settled, in one batched write
- [ ] An adjustment larger than the remaining advance balance is refused
- [ ] Adjustments are visible as such in the statement, distinguishable from cash payments
- [ ] Adjustments appear in the activity record like any other write
- [ ] Adjusting a charge that is already settled produces a warning
- [ ] Tests cover a partial adjustment, a full adjustment, and exhausting the advance
