# 03: Sign in and land in a portfolio

**What to build:** A landlord opens the app, signs in with Google or with email and password, and lands in a portfolio of their own. Signing in on a second device with a different account gives that landlord a separate, empty portfolio that the first landlord cannot see.

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] Google Sign-In works on Android and iOS; check the sign-in library's current major against its releases before pinning
- [ ] Email and password sign-in and registration work
- [ ] A portfolio is created on first sign-in, with the signing-in landlord recorded as its creator
- [ ] Session survives closing and reopening the app, including with no network
- [ ] Sign out returns to the sign-in screen and clears cached portfolio data
- [ ] Security rules confine every read and write to portfolios the signed-in landlord is a member of
- [ ] An emulator test proves a landlord in one portfolio can neither read nor write another's documents
- [ ] Membership is modelled many-to-many; no portfolio switcher is built
