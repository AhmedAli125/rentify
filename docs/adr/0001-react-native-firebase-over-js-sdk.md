# React Native Firebase instead of the Firebase JS SDK

Rentify's core act is recording a cash payment in a doorway with no signal, so offline
writes must survive an app restart. The Firebase JS SDK cannot do this on React Native:
its persistence layer is IndexedDB-backed, Firebase's own supported-environments table
lists React Native's Firestore support as "except persistence", and the resulting cache
is memory-only. We therefore use `@react-native-firebase/*`, which wraps the native
Android SDK and has disk-backed persistence enabled by default.

## Consequences

- Expo Go is unavailable. Development requires `expo-dev-client` and a native build
  (local `expo run:android` for now; EAS Build is deferred until distribution), with
  config plugins and `google-services.json` — day-one setup work, not something that can
  be deferred.
- React Native Firebase v26+ requires the New Architecture. A fresh Expo project defaults
  to it; anything stuck on the classic bridge must cap at v25.
- Push notifications, if ever added, should still go through `expo-notifications` — the
  two coexist, and Expo's push service needs an FCM v1 service-account key regardless.
