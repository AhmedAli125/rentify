# 09: The home screen

**What to build:** The app opens on what is owed today. Overdue at the top, then tenants expected to pay today, then leases about to expire, then everything else. This month's collected-versus-expected total sits above it all. Recording a payment is one tap from here.

**Blocked by:** 08

**Status:** ready-for-agent

This is the only surface: there is no separate reminders screen. With no remote notifications in v1, this screen *is* the notification system, so it must be the first thing seen on open.

- [ ] Single sorted list: overdue, expected today, leases expiring within 30 days, then the rest
- [ ] Each card shows the tenant, the unit or units, the amount outstanding, and its state at a glance
- [ ] Recording a payment takes one tap from a card
- [ ] Vacant units appear on the list rather than being hidden
- [ ] Collected versus expected for the current month is shown at the top
- [ ] Flat list, sized for around ten units: no grouping, filtering or search
- [ ] The screen renders derived values only and contains no money arithmetic of its own
- [ ] Renders correctly with an empty portfolio, and while offline
