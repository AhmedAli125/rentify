# 02: Clock, Money, and localisation scaffolding

**What to build:** The three foundations every later ticket depends on: time that comes from a seam rather than the device, money that cannot lose a rupee to rounding, and a string/layout setup that is ready for Urdu without shipping it. Demonstrated on a throwaway screen showing today's date in Pakistan and a formatted rent figure.

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] A Clock interface returning a calendar date, with two adapters: a system clock pinned to Asia/Karachi, and a fixed clock for tests
- [ ] No date is read ambiently anywhere in the codebase; changing the device timezone does not change what the app considers today
- [ ] Money as a branded integer PKR type; raw numbers are rejected by the type system
- [ ] Money supports proration by days and allocation across parts, with allocation guaranteed to sum exactly to the original
- [ ] Money formatting produces Latin digits in every locale
- [ ] Every user-facing string is externalised; no literal strings in components
- [ ] Logical `start`/`end` styling throughout; a lint rule fails the build on `left`/`right` layout properties
- [ ] Tests cover Clock substitution, proration remainders, and allocation summing exactly
