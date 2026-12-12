# followUp-tracker

An Expo and React Native mobile app for tracking sales opportunities and their follow-ups. The app is local-first: opportunity data and related photos are stored on the device.

## Status

This project is under active development. Core opportunity, agenda, follow-up, and local persistence flows are present, but the app is not presented as release-ready.

> [!WARNING]
> **Known issue:** The custom Android Quick Settings secure-capture activity currently fails to show or use the camera on the tested physical Samsung device. This is not fixed. The activity provides its own CameraX interface; it is not Samsung's stock camera UI.

## Prerequisites

- Node.js 22.13 or newer
- npm
- An Android or iOS development environment for native builds

## Install and run

```bash
npm ci
npm start
```

The package scripts also expose platform-specific entry points:

```bash
npm run android
npm run ios
npm run web
```

This repository includes a custom Android native module under `modules/secure-capture`. Expo Go cannot load custom native code, so testing the Quick Settings tile and secure-capture activity requires a development build. For a local Android build, use:

```bash
npx expo run:android
```

## Quality checks

```bash
npm run lint
npm run typecheck
npm test
```

## Project structure

| Path | Purpose |
| --- | --- |
| `app/` | Expo Router screens and layouts |
| `src/domain/` | Opportunity and follow-up domain rules |
| `src/application/` | Use cases, queries, and application ports |
| `src/infrastructure/` | SQLite, file storage, device, and secure-capture adapters |
| `src/ui/` | Screens, providers, components, and theme code |
| `modules/secure-capture/` | Custom Android Quick Settings and CameraX module |
| `drizzle/` | Generated SQLite migrations |

## Privacy and local data

The app stores its SQLite data and persisted photos locally in the app's device storage. Do not commit environment files, credentials, signing material, local databases, generated reference exports, or mobile build artifacts.

## License

Licensed under the [MIT License](LICENSE).
