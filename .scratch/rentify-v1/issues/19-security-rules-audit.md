# 19: Security rules audit and emulator suite

**What to build:** A pass over the whole ruleset now that every collection exists, closing gaps and locking the result behind tests. With no backend, the rules are the entire enforcement layer, so a gap here is a data-loss bug rather than a hardening task.

**Blocked by:** 16, 17

**Status:** ready-for-agent

- [ ] Every read and write is confined to portfolios the signed-in landlord belongs to, checked once at the portfolio document
- [ ] No landlord can read, write, or enumerate another portfolio's documents by any path
- [ ] The creator cannot be removed by another landlord at the rules level, not merely in the interface
- [ ] Financial records cannot be hard-deleted at the rules level
- [ ] A second active lease on a unit is rejected at the rules level, matching the interface refusal
- [ ] Invites can only be created by a member and accepted only by their addressee
- [ ] An emulator test suite covers every rule above, including the negative cases
- [ ] The suite runs as part of the normal test command
