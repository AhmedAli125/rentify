# 01: Project skeleton and a running dev build

**What to build:** An Expo app that installs and launches on a real Android phone from a local development build, with React Native Firebase connected to a live Firestore project. Nothing in the app yet beyond a placeholder screen — the deliverable is that the toolchain works end to end and a real device can run code.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

Requires from the developer: a Firebase project created (Spark plan is sufficient — see ADR-0002), `google-services.json` downloaded (Android app registered, Email/Password auth enabled, Firestore created). No EAS account, SHA fingerprints or iOS files are needed yet. The registered Android package name is `com.rentify.app.development`; the app id must match it. App icon source is `RentifyAppIcon.jpeg` at the project root (flat 1024px; adaptive-icon layers still to be derived). The agent should state exactly what is needed and pause rather than guess.

- [x] Expo project initialised on the New Architecture, TypeScript, targeting Android only
- [x] React Native Firebase app, Firestore and Auth modules installed with their config plugins registered
- [ ] Firebase config files in place and referenced; project connects to live Firestore
- [x] Development build made locally with `expo prebuild` / `expo run:android`; Expo Go is not used. EAS profiles are deferred to ticket 20 (prebuild + `gradlew :app:assembleDebug` verified; `expo run:android` needs a device)
- [ ] A development build installs and launches on a physical Android device
- [ ] A placeholder screen writes a document to Firestore and reads it back, proving the connection
- [x] Package versions pinned deliberately: React Native Firebase's New Architecture cutover confirmed against its migration guide, not assumed
- [x] README records the exact setup steps so the second device can be provisioned without rediscovery
