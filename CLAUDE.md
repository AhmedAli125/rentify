# Rentify

A rent-management mobile app for small private landlords in Pakistan. Records tenancies and
money; never moves money. Offline-first, no backend.

**Status: designed, not built.** No application code exists yet. Everything below was
settled in design and should be treated as decided, not as suggestions.

## Read these first

| File | What it holds |
|---|---|
| [`CONTEXT.md`](./CONTEXT.md) | The glossary. Use these words exactly; they list banned synonyms |
| [`docs/SPEC.md`](./docs/SPEC.md) | Every product rule and decision for v1, plus what is out of scope |
| [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md) | Modules, interfaces, seams, Firestore layout, build order |
| [`docs/adr/`](./docs/adr) | Decisions with their reasons. Do not re-litigate without reading |
| [`.scratch/rentify-v1/issues/`](./.scratch/rentify-v1/issues) | The 20 v1 tickets, in dependency order, with an index README |

## Vocabulary is not optional

`CONTEXT.md` is a glossary, not a style guide. Say **Advance**, never "deposit" or
"security". Say **Unit**, never "portion" or "flat". Say **Arrears**, never "dues" or
"outstanding". The domain terms are load-bearing in code, in the interface, and in
conversation.

`CONTEXT.md` contains no implementation detail. Keep it that way.

## Rules that are easy to break by accident

- **The Advance never enters the Ledger.** It is a separate balance. Conflating them is the
  bug this app exists to avoid.
- **Rent is a series of Rent Periods**, never a single mutable number. Raising rent must not
  change what earlier months were charged.
- **Rent charges use deterministic ids** — `{leaseId}_{YYYY-MM}`. This is what makes offline
  generation safe (ADR-0002). It is not a naming style.
- **Screens never call Firestore.** All writes go through commands (ADR-0004).
- **Domain modules take the date as an argument.** No `new Date()` outside the Clock
  adapter. All dates are calendar dates in `Asia/Karachi`.
- **Nothing financial is hard-deleted.** Payments, charges and leases are soft-deleted.
- **Refuse only impossible states**; warn on everything that legitimately happens. See the
  invariants table in SPEC.
- **No hardcoded `left`/`right` or literal strings.** The app ships English-only but is
  built ready for Urdu: logical `start`/`end`, externalised strings.

## Stack

React Native + Expo, **Android only** · React Native Firebase, **not** the Firebase JS SDK
(ADR-0001) · Firebase, **not** Supabase (ADR-0005) · Firestore with native offline
persistence · **email and password sign-in only** · development builds, built locally for
now (EAS deferred until distribution), Expo Go is unusable · **no Cloud Functions, no
backend** — security rules are the entire enforcement layer (ADR-0002, ADR-0003).

Before pinning versions, check React Native Firebase's New Architecture cutover — it has
churned recently, and the version numbers in the ADRs should be verified rather than trusted.

## Out of scope for v1

Tenant accounts · payment collection · push notifications · SMS or WhatsApp · photos or
documents · utility bills · automatic escalation · export or PDF · per-property and
occupancy reports · Urdu translation · roles beyond the single landlord role · Cloud
Functions · search or filtering · store submission · iOS · Google sign-in.

Full list in [`docs/SPEC.md`](./docs/SPEC.md#out-of-scope). If something on it seems
necessary, that is a conversation to have, not a thing to quietly add.
