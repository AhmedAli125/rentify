# 08: Expected Pay Day

**What to build:** The app learns when each tenant actually pays and expects them then, rather than nagging on a fixed date. The lease screen says so in plain words — "Usually pays around the 5th" — and the landlord can overrule it.

**Blocked by:** 07

**Status:** ready-for-agent

- [ ] Fewer than three payments: the lease start date plus five days, clamped into the rent window
- [ ] Three or more payments: the median of the last six payment dates plus one day, clamped into the rent window
- [ ] The date used is the date received, not the date recorded
- [ ] Recomputed after each payment
- [ ] A landlord override always wins and persists
- [ ] Clamping applies at both ends: a tenant who habitually pays past the window surfaces as overdue rather than as expected today
- [ ] The value is shown in words on the lease screen, so the landlord can judge whether it is right
- [ ] Tests as tables of payment histories: below the threshold, at it, with an outlier month, with an override present, with a habitual day outside the window
