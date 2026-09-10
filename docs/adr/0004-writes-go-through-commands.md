# All writes go through commands; screens never touch Firestore

Every change to a portfolio is made by calling one of a small set of commands named after
real-world acts — record a payment, adjust from the advance, raise the rent, end a lease,
settle a lease. Each command validates the invariants, performs a single batched write, and
appends an activity record. No screen calls Firestore directly.

## Considered options

Writing through Firestore's client API from the screen that happens to need it is the
obvious path and was rejected. Rentify's invariants — refusing a second active lease on a
unit, warning on an overpayment, soft-deleting rather than deleting, recording who did it —
would then hold only where the author of that screen remembered them, and there is no
backend to catch what they missed.

## Consequences

- The write interface reads as the domain rather than as a database, and it maps
  one-to-one onto what the security rules enforce.
- The activity record is automatic, which matters because every landlord in a portfolio has
  identical powers: "who deleted this payment" is the only accountability that exists.
- Commands are the natural place for emulator tests; screens need none.
- A future contributor adding a direct Firestore write from a screen is undoing this
  decision, not taking a shortcut.
