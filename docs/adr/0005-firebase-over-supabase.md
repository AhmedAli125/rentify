# Firebase instead of Supabase

Rentify's core act is recording a cash payment with no signal, and two landlords may both
be offline at once. Firestore, through React Native Firebase, gives disk-backed offline
writes that survive an app restart and replay on reconnect, with no code of ours
(ADR-0001). Supabase is Postgres and has no native offline layer on React Native; it
would need PowerSync, WatermelonDB or a hand-built write queue, which the spec lists as
out of scope. We therefore use Firebase.

## Consequences

- No server-side invariants. Supabase's real constraints (one active lease per unit,
  enforced by the database) are given up; security rules and commands are the only
  guard (ADR-0002, ADR-0004). This was accepted knowingly.
- The Spark plan never pauses a project; Supabase's free tier pauses after about a week
  idle, which would hurt a two-device personal app.
- Firebase Data Connect (Firebase's SQL option) was considered and rejected: it needs the
  Blaze plan and a billed Cloud SQL instance, is online-first with no persistent offline
  write queue, has no React Native Firebase support, and adds a server layer.
- Revisit only if offline stops being required, or server-side rules, reporting or
  tenant-facing features arrive. The Ledger sits behind interfaces, so a move is possible
  but not free.
