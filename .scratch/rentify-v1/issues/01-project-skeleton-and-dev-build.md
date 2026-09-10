# 01: Project skeleton and a running dev build

**What to build:** An Expo app that installs and launches on a real Android phone and a real iPhone from an EAS development build, with React Native Firebase connected to a live Firestore project. Nothing in the app yet beyond a placeholder screen — the deliverable is that the toolchain works end to end and both devices can run code.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

Requires from the developer: a Firebase project created (Spark plan is sufficient — see ADR-0002), `google-services.json` and `GoogleService-Info.plist` downloaded, an Expo/EAS account, and Android SHA-1/SHA-256 fingerprints registered. The agent should state exactly what is needed and pause rather than guess.

- [ ] Expo project initialised on the New Architecture, TypeScript, targeting Android and iOS
- [ ] React Native Firebase app, Firestore and Auth modules installed with their config plugins registered
- [ ] Firebase config files in place and referenced; project connects to live Firestore
- [ ] EAS build profiles for `development` and `preview` (internal distribution); Expo Go is not used
- [ ] A development build installs and launches on a physical Android device and a physical iPhone
- [ ] A placeholder screen writes a document to Firestore and reads it back, proving the connection
- [ ] Package versions pinned deliberately: React Native Firebase's New Architecture cutover confirmed against its migration guide, not assumed
- [ ] README records the exact setup steps so the second device can be provisioned without rediscovery
