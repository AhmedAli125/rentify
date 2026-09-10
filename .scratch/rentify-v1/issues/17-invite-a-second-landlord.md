# 17: Invite a second landlord

**What to build:** A landlord invites a family member by email. The family member — who has already signed up — accepts, and immediately sees exactly the same records on their own phone, with exactly the same powers.

**Blocked by:** 03

**Status:** ready-for-agent

There is one role. The single exception is the creator, who cannot be removed by anyone else — the only guard against a portfolio locking out its owner when there is no backend to undo it.

- [ ] A landlord can invite another by email address
- [ ] Invites are only for people who have already signed up
- [ ] Access begins on acceptance, never before
- [ ] An accepted invite gives identical powers to every other landlord in the portfolio
- [ ] The creator cannot be removed by another landlord
- [ ] The creator cannot leave without transferring creator status or deleting the portfolio
- [ ] Any other landlord may leave voluntarily
- [ ] A pending invite can be revoked
- [ ] Security rules enforce all of the above; an emulator test proves a removed landlord loses access
- [ ] No portfolio switcher is built, though membership remains many-to-many in the model
