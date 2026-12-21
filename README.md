# Rentify

Rent-management app for small private landlords in Pakistan. Android only, offline-first, no
backend. Read [`CLAUDE.md`](./CLAUDE.md), [`docs/SPEC.md`](./docs/SPEC.md) and
[`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md) first.

## Stack and pinned versions

| Package | Version | Why |
|---|---|---|
| expo | ~58.1.4 (RN 0.88.2, React 19.3.0) | New Architecture is the only architecture from SDK 55; there is no `newArchEnabled` toggle to set, and `android/gradle.properties` is generated with `newArchEnabled=true` |
| @react-native-firebase/{app,auth,firestore} | **26.4.2** (exact) | v26+ requires the New Architecture and removes the namespaced API (use modular `getFirestore`, `doc`, `setDoc`...). Per RNFB's v26 migration guide. v27.x also supports it, but its `firebase` JS dependency declares `node >=24.12` and breaks `yarn install` on Node 22 LTS. Move to v27 when the toolchain is on Node 24 |
| expo-dev-client | ~58.0.23 | Dev build, Expo Go is unusable (ADR-0001) |

RNFB packages are pinned exactly and must share one version. Check `npx expo install --check`
after any Expo upgrade.

## One-time machine setup

1. Node 22 LTS or newer, Yarn 1 (`yarn -v`).
2. JDK 17 (`java -version`).
3. Android SDK at `~/Library/Android/sdk` (platform 36 + build-tools installed works). Export:
   ```
   export ANDROID_HOME=$HOME/Library/Android/sdk
   export PATH=$PATH:$ANDROID_HOME/platform-tools
   ```
4. `yarn install`.
5. Put `google-services.json` (Firebase console > Project settings > Android app
   `com.rentify.app.development`) at the repo root. It is committed.
6. In Firebase console: Authentication > enable Email/Password; Firestore Database > create.
   For the ticket-01 connection check the rules must allow read/write on `_setup/{doc}`
   (test-mode rules are fine at this stage; ticket 19 writes the real rules).

## Build and run on a device

The `android/` folder is **generated** (Continuous Native Generation) and git-ignored. Config
lives in `app.json`; the `google-services.json` and RNFB plugins are applied by prebuild.

1. Enable Developer options + USB debugging on the phone, connect by USB, accept the prompt.
   Verify: `adb devices` lists it.
2. `yarn android` (runs `expo run:android`: prebuild, gradle build, install, launch). First
   build takes several minutes.
3. Later runs: `yarn start` (Metro with dev client) and open the installed Rentify app.
4. Register an account on the sign-in screen. Expected: the landing screen, and a document at
   `portfolios/p_<uid>` in the Firebase console.

Regenerate native code from scratch any time: `yarn prebuild --clean`.
Build without a device: `cd android && ./gradlew :app:assembleDebug` (needs
`android/local.properties` with `sdk.dir=...`, which prebuild does not create).

To provision a second device: steps 1-4 only; same APK works (`adb -s <serial> install -r
android/app/build/outputs/apk/debug/app-debug.apk`) or rerun `yarn android` with that device
attached. No SHA fingerprints are needed until Google sign-in (out of scope).

## Scripts

- `yarn test` unit tests, then the rules suite (needs Java)
- `yarn test:unit` jest only (jest-expo + @testing-library/react-native)
- `yarn test:rules` security-rules suite against the Firestore emulator (port 8080; fails if busy, wait and retry). Suites run in band, each with its own emulator projectId via `rules/testEnv.ts`
- `yarn typecheck` tsc
- No EAS profiles yet (ticket 20).

## Security rules

`firestore.rules` is the enforcement layer. Publish with `firebase deploy --only firestore:rules`
(not done by this repo's tooling). Test suite: `yarn test:rules` (starts the Firestore emulator;
needs Java 17+, the firebase-tools pin is `^14` because v15 wants JDK 21+; rules-unit-testing is
`^5` and firebase `^11` because newer majors require Node 24).

Rules cannot express, and so leave to commands (ticket 19 audit): a second active lease on a unit
(needs queries and today's Karachi date); advance adjustments not exceeding the advance held (needs
sums); hard-deleting a unit or property that has history (needs to find leases referencing it);
whether a settled lease's end date has passed (needs today's date). Also unverifiable in rules:
email ownership (`userEmails` trusts the sign-in email; no email verification flow in v1).
The suite was only run against the local emulator, never a live project.

The ticket-01 `_setup` rules are gone: remove any test-mode rules in the console and deploy
`firestore.rules`.

## Notes

- Screens never call Firestore or auth directly: they use commands (`src/auth/authCommands.ts`)
  and hooks (ADR-0004).
- Adaptive icon layers in `assets/` were derived from `RentifyAppIcon.jpeg` (teal keyed out for
  the foreground, solid teal background, white-alpha monochrome). Replace with designer
  exports if available.
- `src/test/fakeFirebase.ts` is an in-memory stand-in for the RN Firebase native modules, used
  by jest tests. It is not a substitute for a device run.
