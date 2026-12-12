# VGen Android Client (Expo + TypeScript)

Unofficial personal Android client for [vgen.co](https://vgen.co/), built with **React Native (Expo SDK 58 + TypeScript + `StyleSheet`)** and a **strictly isolated, UI-independent data/scraping package** (`@vgen/sdk`).

## Architecture & Isolation

```text
vgen-android/
├── packages/vgen-sdk/   # Pure TypeScript scraping & api.vgen.co client (ZERO React/Expo deps)
└── apps/mobile/         # Expo Router Android UI (imports ONLY from `@vgen/sdk`)
```

- **`packages/vgen-sdk`** runs identically in **Android Hermes** and **Node.js (Vitest)** with zero DOM, Node core, or React Native dependencies.
- All `api.vgen.co` JSON endpoints, Next.js App Router RSC Flight parsers (`self.__next_f.push`), Slate rich-text extraction, currency conversion, rate limiting, and error classification (`BotChallengeError`, `ParseDriftError`, `RateLimitError`) live behind the `createVGenClient()` seam.
- **`apps/mobile`** injects `ReactNativeHttpTransport` at runtime and renders native Android UI using `StyleSheet`, `FlashList` v2, `expo-image`, TanStack Query, and Chrome Custom Tabs (`expo-web-browser`) for checkout/commission request/login handoff.

## Commands

```bash
# Install workspace dependencies
pnpm install

# Typecheck & run isolated SDK unit + contract tests (no Android emulator needed)
pnpm --filter @vgen/sdk typecheck
pnpm --filter @vgen/sdk test

# Opt-in live smoke test against public api.vgen.co endpoints
pnpm --filter @vgen/sdk test:live

# Typecheck the Expo Android app
pnpm --filter @vgen/mobile typecheck

# Start Expo dev server for Android
pnpm --filter @vgen/mobile android
```

## Building a Sideloadable Android APK

### Option A — Local Gradle Build (requires Android SDK + JDK 17)
```bash
cd apps/mobile
npx expo prebuild --platform android
cd android
./gradlew assembleRelease
# Output: apps/mobile/android/app/build/outputs/apk/release/app-release.apk
```

### Option B — EAS Cloud / Local Build
```bash
cd apps/mobile
npx eas build --platform android --profile preview
```
