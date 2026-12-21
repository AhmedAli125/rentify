# 16: Settlement

**What to build:** Days after the tenant has gone and the property has been inspected, the landlord settles up: the advance held, less unpaid rent, less itemised deductions for damage, leaving a net figure to hand back — or to ask for. Once made, it is a record, not a working document.

**Blocked by:** 13, 15

**Status:** ready-for-agent

This is the second of the two moments the whole app exists for.

- [x] Settlement is a deliberate step taken after the lease has ended, never automatic
- [x] It computes advance held, less arrears, less itemised deductions, giving a net amount payable in either direction
- [x] Deductions are added by hand, each with a description and an amount
- [x] It draws down the advance through the same adjustment mechanism used mid-lease
- [x] A non-refundable advance settles correctly, with no refund arising
- [x] The result is frozen once made and cannot be silently edited
- [x] The settlement is readable for the life of the portfolio
- [x] Tests cover: advance exceeds what is owed, what is owed exceeds the advance, and an advance already partly adjusted mid-lease

## Decision (settled in this ticket)

- **Pure figures**: `deriveSettlement` (`src/domain/settlement`) = advance held (`deriveAdvance`) less arrears less deductions. Arrears is everything still unpaid on the lease (`deriveLedger().remaining`), including a final month whose window has not closed. Net is signed: refund, or what the tenant owes.
- **Deductions become `repair` charges** on the lease (dated to the settlement month), so the ledger, statement and later payments treat them like any charge. The advance is then drawn down against unpaid charges (oldest first) and the deduction charges as ordinary Advance Adjustments (`source: 'advance'`). Whatever the advance cannot cover stays an unpaid charge, i.e. arrears the tenant still owes.
- **Non-refundable**: it still meets what is owed; the leftover is `forfeited`, `refund` is 0.
- **Frozen**: `/settlements/{leaseId}` is create-only in rules (no update, no delete, strict shape, server time, own uid). One per lease. The command refuses only: unknown lease, lease still running (`isRunning`), already settled, malformed deduction.
- **Not recorded**: the refund handed over, or later cash from the tenant, is not a record; later cash goes in as an ordinary payment on the unpaid charge.

Unverified: no device or live Firebase run; rules exercised on the emulator only. A rule cannot check the lease has ended (needs today's Karachi date), so that is command-side only.
