# 18: Activity feed and restore

**What to build:** A screen showing who did what and when — recorded a payment, ended a lease, deleted a charge — and the ability to bring back a record someone deleted.

**Blocked by:** 06

**Status:** ready-for-agent

With every landlord holding identical powers and no backend to appeal to, this is the only accountability that exists. It is also the reason soft deletion was built into the commands pattern from the start.

- [ ] Every write appends an activity record naming the actor, the act, and the affected record
- [ ] The feed is readable in reverse chronological order across the whole portfolio
- [ ] A soft-deleted payment, charge or lease can be restored from the feed
- [ ] Restoring is itself recorded as activity
- [ ] The feed shows activity from every landlord in the portfolio, not just the current one
- [ ] Deleted financial records never disappear from the underlying data
- [ ] Renders and syncs correctly offline
