<div align="center">

<img src="apps/mobile/assets/vgen-title-logo.png" width="220" alt="VGen Android" />

# VGen Android

**An unofficial, open-source Android client for [vgen.co](https://vgen.co/)**

Browse commissions, digital shop items, and Artists+ galleries natively on Android — with autoplaying `.webm`/`.mp4` previews, synced Saved Lists, real-time notifications, and Stream Chat DMs powered by a UI-independent TypeScript SDK.

[![Release](https://img.shields.io/github/v/release/gregvp00/VGen-android?style=flat-square&label=release&color=4C8BF5)](https://github.com/gregvp00/VGen-android/releases/latest)
[![Stars](https://img.shields.io/github/stars/gregvp00/VGen-android?style=flat-square&logo=github&color=4C8BF5)](https://github.com/gregvp00/VGen-android/stargazers)
[![License](https://img.shields.io/badge/license-AGPL--3.0-blue?style=flat-square)](./LICENSE)
[![Platform](https://img.shields.io/badge/platform-Android%207.0+-3DDC84?style=flat-square&logo=android&logoColor=white)](#build)
[![Expo](https://img.shields.io/badge/Expo-SDK%2058-000020?style=flat-square&logo=expo&logoColor=white)](https://expo.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)

[Download Latest](https://github.com/gregvp00/VGen-android/releases/latest) · [Screenshots](#screenshots) · [Features](#features) · [Tech Stack](#tech-stack) · [Build](#build) · [License](#license)

</div>

***

> **Free & Open Source (GNU AGPL-3.0-or-later).** This is an unofficial Android client for [vgen.co](https://vgen.co/), not affiliated with or endorsed by VGen. Any modified redistribution or network-hosted derivative must remain open source under AGPL-3.0.

## Screenshots

| <br /> | <br /> | <br /> |
| :---: | :---: | :---: |
| ![Explore](docs/screenshots/explore.jpg) | ![Services](docs/screenshots/services.jpg) | ![Digital Shop](docs/screenshots/shop.jpg) |
| Explore | Commission Services | Digital Shop |
| ![Artists+](docs/screenshots/artists.jpg) | ![Service Detail](docs/screenshots/service-detail.jpg) | ![Artist Profile](docs/screenshots/artist-profile.jpg) |
| Artists+ Masonry | Service Detail & Licenses | Artist Profile |

## Features

- **Explore, Services & Shop** — Browse commissions (`16:9` previews with dominant-color backdrop), digital shop products (`1:1` thumbnails, ratings, sale prices, license tiers), collapsible terms/reviews, and full-width media galleries
- **Artists+ Masonry Gallery** — Uncropped masonry showcase feed for discovering human artists
- **Autoplaying Video Previews** — Pooled, viewability-gated `.webm` / `.mp4` playback across feeds, thumbnails, and product carousels
- **Synced VGen Saved Lists** — Create, edit, and organize bookmarks into your VGen public and private lists
- **Messages & Notifications** — Stream Chat DMs with emojis, reactions, replies, pins, file/photo attachments, archive/report/block, plus unread notification badge and full-width media alerts
- **Hardened & Isolated** — Scoped HTTPS-only auth transport, hardened login WebView (no autologin), R8 release minification, and a pure-TS `@vgen/sdk` decoupled from React Native

## Tech Stack

| Category | Choice |
| --- | --- |
| Language | TypeScript |
| Framework | React Native (Expo SDK 58 + Expo Router) |
| Styling | React Native `StyleSheet` |
| Data & Cache | TanStack Query + `@vgen/sdk` (Zod + `node-html-parser`) |
| Media & Lists | `expo-image`, `expo-video`, FlashList v2 |
| Auth & Storage | `react-native-webview`, `expo-secure-store`, `expo-web-browser` |

## Architecture

```text
VGen-android/
├── packages/vgen-sdk/   # Pure TypeScript VGen & Stream Chat SDK (zero React/Expo deps)
└── apps/mobile/         # Expo Router Android app (imports only from @vgen/sdk)
```

## Build

Requires **Node.js**, **pnpm**, **JDK 21**, and **Android SDK** (`minSdk 24`, `targetSdk 36`).

```bash
git clone https://github.com/gregvp00/VGen-android.git
cd VGen-android
pnpm install

# Typecheck & run isolated SDK tests
pnpm typecheck
pnpm test

# Build a standalone arm64-v8a release APK
cd apps/mobile/android
./gradlew :app:assembleRelease -PreactNativeArchitectures=arm64-v8a
# Output: apps/mobile/android/app/build/outputs/apk/release/app-release.apk
```

## FAQ

<details>
<summary><b>Is this an official VGen app?</b></summary>

No. This is an unofficial personal sideloadable Android client built for convenience and learning. Checkout and commission requests hand off to the official VGen web flow.

</details>

<details>
<summary><b>How does login work?</b></summary>

Sign-in happens directly against `https://vgen.co` inside a restricted HTTPS-only WebView. Session credentials are stored locally in Android `SecureStore` and are only sent to `vgen.co` / `api.vgen.co`.

</details>

## Disclaimer

This project is for personal use and technical exploration only. All artwork, listings, and trademarks belong to their respective creators and VGen. Use at your own responsibility.

## License

Copyright (C) 2026 **gregvp00**

This project is licensed under the **[GNU Affero General Public License v3.0 or later (AGPL-3.0-or-later)](https://www.gnu.org/licenses/agpl-3.0.html)** — an FSF/OSI-approved FOSS license compatible with F-Droid. See [LICENSE](./LICENSE) for the full text.

Bundled third-party dependencies retain their respective open-source licenses (MIT, ISC, BSD, Apache-2.0, and OFL-1.1 for the Pixelify Sans font).

## Contributors

<a href="https://github.com/gregvp00/VGen-android/graphs/contributors">
  <img alt="contributors" src="https://contrib.rocks/image?repo=gregvp00/VGen-android" />
</a>
