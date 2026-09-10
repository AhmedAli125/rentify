# Monthly rent charges are generated on the client, with deterministic IDs

A month's rent charge is fully determined by the lease's rent periods and the calendar
month, so it needs no server to compute. Each app materialises missing charges when it
opens, and every charge is written under a deterministic ID of `{leaseId}_{YYYY-MM}`.
Two landlords who are both offline on the 1st will generate the same document rather than
two, so concurrency is harmless without any coordination.

## Considered options

A scheduled Cloud Function generating charges server-side was the obvious alternative. It
was rejected because it requires the Blaze plan and a deployed backend for a job the
client can do correctly on its own, and because a landlord offline on the 1st would not
see the month's charge until they regained signal.

## Consequences

- Rentify v1 has no backend at all: no Cloud Functions, no Blaze plan, and Firestore
  security rules are the entire enforcement layer.
- The deterministic-ID convention is load-bearing, not stylistic. Any future record that
  is derived rather than entered must follow it.
- If server-side work is ever genuinely needed (remote push, exports, webhooks), this
  decision is what will have to be revisited first.
