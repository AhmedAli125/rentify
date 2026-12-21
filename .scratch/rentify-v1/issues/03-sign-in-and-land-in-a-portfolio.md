# 03: Sign in and land in a portfolio

**What to build:** A landlord opens the app, signs in with email and password, and lands in a portfolio of their own. Signing in on a second device with a different account gives that landlord a separate, empty portfolio that the first landlord cannot see.

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] Email and password sign-in and registration work
- [ ] A portfolio is created on first sign-in, with the signing-in landlord recorded as its creator
- [ ] Session survives closing and reopening the app, including with no network
- [ ] Sign out returns to the sign-in screen and clears cached portfolio data
- [x] Security rules confine every read and write to portfolios the signed-in landlord is a member of
- [x] An emulator test proves a landlord in one portfolio can neither read nor write another's documents
- [x] Membership is modelled many-to-many; no portfolio switcher is built

**Unverified (no device / live Firebase):** sign-in, registration, session persistence offline, sign-out cache clear and first-sign-in portfolio creation are tested against an in-memory fake of the RN Firebase modules only. Rules are verified on the Firestore emulator. See the branch report for the device checks to run.
