# 17: Invite a second landlord

**What to build:** A landlord invites a family member by email. The family member — who has already signed up — accepts, and immediately sees exactly the same records on their own phone, with exactly the same powers.

**Blocked by:** 03

**Status:** ready-for-agent

There is one role. The single exception is the creator, who cannot be removed by anyone else — the only guard against a portfolio locking out its owner when there is no backend to undo it.

- [x] A landlord can invite another by email address
- [x] Invites are only for people who have already signed up
- [x] Access begins on acceptance, never before
- [x] An accepted invite gives identical powers to every other landlord in the portfolio
- [x] The creator cannot be removed by another landlord
- [x] The creator cannot leave without transferring creator status or deleting the portfolio
- [x] Any other landlord may leave voluntarily
- [x] A pending invite can be revoked
- [x] Security rules enforce all of the above; an emulator test proves a removed landlord loses access
- [x] No portfolio switcher is built, though membership remains many-to-many in the model
- [x] A Landlords screen reaches invite, accept, decline, withdraw, remove, leave and transfer, each through a command that logs activity
