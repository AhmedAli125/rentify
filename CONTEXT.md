# Rentify

A rent-management app for small private landlords in Pakistan. A landlord — alone, or
sharing a portfolio with family — records who occupies which unit, what they owe, and
what they have paid. The app keeps a ledger; it never moves money.

## Language

### Ownership and people

**Portfolio**:
The unit of ownership and data isolation. Everything belongs to exactly one portfolio,
and access is granted per portfolio.
_Avoid_: Account, organization, workspace, tenant (in the SaaS sense)

**Landlord**:
A person who signs in to the app. Every landlord in a portfolio has identical powers over
it; there are no lesser roles.
_Avoid_: Owner, user, admin, member

**Creator**:
The landlord who made the portfolio. Identical to any other landlord except that no one
else can remove them — the one guard against a portfolio locking its owner out.
_Avoid_: Super admin, primary owner, root

**Invite**:
An offer of access to a portfolio, sent to a landlord who has already signed up. Access
begins only once it is accepted.
_Avoid_: Share, add member, permission

**Tenant**:
A person the landlord rents to. A record in the app, not someone who signs in — tenants
have no account and never see the app. One tenant outlives their leases: the same record
is reused if they rent again years later.
_Avoid_: Renter, occupant, client, customer, user

### Places

**Property**:
A building or plot at a single address. Never the thing that gets rented — it is the
container for units.
_Avoid_: House, building, plot

**Unit**:
The smallest independently rentable space: a whole house, an upper portion, a shop, a
rooftop room. A property with no subdivisions still has exactly one unit.
_Avoid_: Portion, flat, apartment, room, house

**Vacant**:
The state of a unit no active lease covers. Vacancy is shown, never hidden — it is the
condition that costs the landlord money.
_Avoid_: Empty, available, unoccupied

### The agreement

**Lease**:
The agreement binding one tenant to one or more units for a period, at a rent. A tenant
renting three shops under one handshake has one lease, not three.
_Avoid_: Agreement, contract, rental, tenancy

**Rent**:
The recurring monthly amount a lease obliges the tenant to pay.

**Rent Period**:
An amount of rent and the date it took effect. A lease holds a series of them, so raising
the rent never rewrites what earlier months were charged.
_Avoid_: Rent change, increment, escalation

**Rent Window**:
The days of the month within which that month's rent may be paid without being late.
_Avoid_: Due date, grace period

### Money

**Charge**:
A single amount owed on a lease — the month's rent, a repair billed back to the tenant,
or a late fee. Rent charges appear on their own each month; every other kind is entered
by hand.
_Avoid_: Bill, invoice, item, due

**Payment**:
Money actually received from a tenant, on a date, for a stated purpose. Recorded by hand
— the app observes payments, it does not collect them.
_Avoid_: Transaction, receipt, collection

**Arrears**:
The part of a charge still unpaid once its rent window has closed, carried forward.
_Avoid_: Balance, outstanding, overdue amount, dues

**Advance**:
Money the tenant hands over at the start of the lease, held by the landlord and settled
when the lease ends. Distinct from rent, kept outside the ledger, and never income.
_Avoid_: Deposit, security, security deposit, pagri

**Advance Adjustment**:
A payment settled out of the advance rather than out of cash, applied to a particular
charge. The mechanism behind both "skip the last two months" and the final settlement.
_Avoid_: Deduction, offset, write-off

**Settlement**:
The frozen reckoning made when a lease ends: advance held, less arrears, less deductions,
leaving a net amount owed in one direction or the other.
_Avoid_: Move-out, closing, final bill, refund

**Ledger**:
The running record of what a lease was charged and what was paid against it. Contains
rent, repairs and late fees; never the advance.
_Avoid_: History, statement, account

### Prediction

**Expected Pay Day**:
The day of the month this tenant is likely to pay, learned from when they have actually
paid rather than from what the lease says. Confined to the rent window, and a landlord
may overrule it.
_Avoid_: Due date, predicted date, usual date
