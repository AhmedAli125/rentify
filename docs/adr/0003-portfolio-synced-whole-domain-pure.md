# The portfolio is synced whole, and the domain is pure

A rentify portfolio is small — ten units is roughly 2,400 charge documents and a couple of
megabytes over a decade — so the app subscribes to the entire portfolio once and holds it
in memory, rather than each screen issuing its own queries. Every domain rule is then a
pure function taking plain data and returning plain data: the ledger, the rent schedule and
the expected pay day never fetch anything and never read the clock.

## Considered options

Per-screen queries are the default React Native Firebase shape and were rejected: they
scatter listeners, give each screen its own offline behaviour, and push money arithmetic
into components, where three screens end up with three implementations that drift apart.

## Consequences

- Domain modules are testable with plain data and no mocks. This is where the test weight
  goes, and it is only possible because the data is already in memory.
- Screens render derived views and hold no arithmetic.
- The growth strategy is an implementation detail. Loading everything holds to roughly
  500 units / 60k charges; beyond that, a rolling window of recent months replaces it
  behind an unchanged interface, with no caller or test changes.
- The current date enters through the Clock seam rather than being read ambiently, which
  is what makes date-driven rules — the 1st, the 16th, the rent window — testable at all.
