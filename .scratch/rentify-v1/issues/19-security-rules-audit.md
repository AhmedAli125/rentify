# 19: Security rules audit and emulator suite

**What to build:** A pass over the whole ruleset now that every collection exists, closing gaps and locking the result behind tests. With no backend, the rules are the entire enforcement layer, so a gap here is a data-loss bug rather than a hardening task.

**Blocked by:** 16, 17

**Status:** ready-for-agent

- [x] Every read and write is confined to portfolios the signed-in landlord belongs to, checked once at the portfolio document
- [x] No landlord can read, write, or enumerate another portfolio's documents by any path
- [x] The creator cannot be removed by another landlord at the rules level, not merely in the interface
- [x] Financial records cannot be hard-deleted at the rules level
- [ ] A second active lease on a unit is rejected at the rules level, matching the interface refusal — **not expressible**, see Audit notes
- [x] Invites can only be created by a member and accepted only by their addressee
- [x] An emulator test suite covers every rule above, including the negative cases
- [x] The suite runs as part of the normal test command

## Audit notes (done)

Suites: `rules/audit.rules.test.ts` (this ticket), `portfolio.rules.test.ts`, `sharing.rules.test.ts`; shared
bootstrap `rules/testEnv.ts` gives each suite its own emulator projectId; `yarn test` = unit then rules.

Tightened: unknown subcollections and nested paths are default-deny (was a catch-all for anything unlisted);
tenants cannot be hard-deleted; leases have a validated shape on create and an immutable identity on update
(tenant, units, start date, advance agreed; only the five command-touched fields may change); a settlement
requires an existing, non-deleted lease that has an end date.

**Not expressible in rules (command-side only; documented, not enforced):**
- Second active lease on a unit: needs a query over other leases plus today's Karachi date. Refused by `addRental`.
  Only a client that bypasses the commands can create one. (Unticked above.)
- Advance adjustment <= advance held: needs sums over payments.
- Settlement only once the end date has passed: rules cannot see the Karachi date; rules only require an end date.
- Hard-delete of a unit/property with history: rules cannot find leases referencing it; `placeCommands` archives instead.
  Properties and units therefore remain hard-deletable at the rules level.
- Only the first and last rent period are type-checked (no loops); middle appended periods are not.
- `userEmails` trusts the sign-in email; unverified email ownership is not checked (no verification flow in v1).

Unverified: all of this ran only against the local Firestore emulator; nothing deployed or tried on a live project.
