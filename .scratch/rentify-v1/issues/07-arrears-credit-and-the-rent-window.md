# 07: Arrears, credit and the rent window

**What to build:** Rent is payable from the 1st to the 15th. Whatever is unpaid when the window closes carries forward on its own as arrears, and a landlord never has to remember what is outstanding. Money paid over and above a charge becomes credit against the next one.

**Blocked by:** 06

**Status:** ready-for-agent

Completes the ledger derivation. All of this is pure computation over charges and payments plus a date — no writes, no scheduled job.

- [ ] Unpaid amounts become arrears the day after the rent window closes, with no further grace
- [ ] Arrears carry forward and accumulate across months
- [ ] Overpayment becomes credit and is applied to the next charge automatically
- [ ] Payment allocation across several outstanding charges is deterministic and documented
- [ ] The advance is never touched by any of this: it does not appear in the ledger
- [ ] A lease's collection state is derivable at any date: within window, partly paid, in arrears, settled
- [ ] Behaviour on the 15th and the 16th is verified by moving the fixed clock, not by waiting
- [ ] Tests cover: unpaid rolls to arrears, part payment leaves a remainder, overpayment credits forward, several months of accumulated arrears
