# FleetOps Mobile

Native iOS + Android app for the FleetOps fleet management system. Built with
**Expo SDK 54** + **TypeScript** + **expo-router** so the same codebase ships
to both Apple App Store and Google Play.

Talks to the same backend as the web app at
`https://repair.handatransportation.com/api/v1`.

---

## Quick start (development)

```bash
cd fleet-mobile
npm install        # already done; re-run if you nuke node_modules
npx expo start     # opens Metro bundler

# Then, in Expo Go on your phone, scan the QR code.
# Or press 'i' for iOS simulator, 'a' for Android emulator.
```

Login with your existing FleetOps credentials (same backend as web).

---

## Architecture

```
fleet-mobile/
├── app/                       # expo-router file-based routes
│   ├── _layout.tsx            # Root layout — providers + auth-aware navigator
│   ├── (auth)/                # Group: login + register (no tabs)
│   │   ├── _layout.tsx
│   │   ├── login.tsx
│   │   └── register.tsx
│   ├── (tabs)/                # Group: main app with bottom tab bar
│   │   ├── _layout.tsx        # Tab bar (Reports hidden for non-admin)
│   │   ├── index.tsx          # Dashboard
│   │   ├── inspections.tsx
│   │   ├── work-orders.tsx
│   │   ├── reports.tsx
│   │   └── settings.tsx
│   ├── inspection-submit.tsx  # Modal: new DOT inspection
│   └── +not-found.tsx
├── src/
│   ├── config.ts              # API base URL, constants
│   ├── theme.ts               # Design tokens
│   ├── contexts/
│   │   └── AuthContext.tsx    # Login/register/refresh/logout via SecureStore
│   ├── services/
│   │   └── api.ts             # Fetch wrapper w/ refresh-token rotation
│   ├── i18n/
│   │   ├── config.ts          # i18next bootstrap + AsyncStorage persistence
│   │   └── locales/en.ts      # canonical strings (copy es.ts/es-MX.ts from web/)
│   └── components/            # Button, Input, StatCard, Spinner
├── assets/                    # icons, splash, fonts
├── app.json                   # Expo + native config (bundle IDs, permissions)
├── eas.json                   # EAS Build/Submit profiles
└── package.json
```

### Auth flow

1. SecureStore holds `accessToken`, `refreshToken`, `user` JSON.
2. On launch, `AuthContext` reads SecureStore → sets `isHydrated=true`.
3. `app/_layout.tsx` redirects to `(auth)/login` or `(tabs)` based on
   `isAuthenticated`. No flash because we wait for `isHydrated`.
4. Every API call goes through `src/services/api.ts` which:
   - injects `Authorization: Bearer <accessToken>`
   - on 401, attempts ONE `POST /users/refresh-token` (coalesced)
   - retries the original request once with the fresh token
   - if refresh fails → clears SecureStore → forces re-login

This matches the web app's `AuthContext.authFetch` behavior so both clients
play nicely with the same backend.

### Photo split for inspections

Per-item photos are named `pass-<itemId>.jpg` or `issue-<itemId>.jpg`. The
backend strips the timestamp prefix multer adds, peeks at the remainder, and
routes the GCS URL to either the Airtable `photos_pass` or `photos_fail`
attachment field. Generic gallery uploads go to the `photos` field. See
[`app/inspection-submit.tsx`](app/inspection-submit.tsx) lines 130–155.

---

## Building for the stores

We use **EAS Build** (Expo Application Services) — cloud build for both iOS
and Android, no Mac required for iOS builds.

### One-time setup

```bash
# 1. Install the EAS CLI globally (once per machine)
npm install -g eas-cli

# 2. Log in to your Expo account (or create one at expo.dev)
eas login

# 3. Link this project to a new EAS project
cd fleet-mobile
eas init

# This prints a projectId — paste it into app.json under "extra.eas.projectId"
```

### iOS — Apple App Store

**Prerequisites:**
- Apple Developer Program membership ($99/year) — https://developer.apple.com/programs/
- An App Store Connect app record:
  1. Go to https://appstoreconnect.apple.com → My Apps → "+"
  2. Bundle ID: `com.handatransportation.fleetops` (matches `app.json` `ios.bundleIdentifier`)
  3. Note the **Apple ID (numeric)** of the app — paste into `eas.json` → `submit.production.ios.ascAppId`
- Your **Apple Team ID** (from https://developer.apple.com/account → Membership) — paste into `eas.json` → `submit.production.ios.appleTeamId`
- Your **Apple ID email** — paste into `eas.json` → `submit.production.ios.appleId`

**Build:**
```bash
eas build --platform ios --profile production
```
EAS will:
1. Ask you to log in to Apple (browser flow). It auto-generates the
   provisioning profile + distribution certificate the first time.
2. Spin up a Mac builder in the cloud (~15 min).
3. Hand you a `.ipa` URL when done.

**Submit:**
```bash
eas submit --platform ios --latest
```
This pushes the `.ipa` to TestFlight under your App Store Connect account. From
TestFlight you submit for App Store review via Apple's web console.

### Android — Google Play Store

**Prerequisites:**
- Google Play Console account ($25 one-time) — https://play.google.com/console
- A Play Console app record:
  1. Create app → Package name: `com.handatransportation.fleetops` (matches `app.json` `android.package`)
  2. Complete the "App content" forms (content rating, privacy policy, etc.)
- A **service account JSON key** for automated submission:
  1. Play Console → Setup → API access → Create new service account in Google Cloud
  2. Grant "Release manager" role in Play Console
  3. Download the JSON key → save as `./play-store-service-account.json` in this folder
  4. Already gitignored — verify it's NOT in `git status` before committing

**Build:**
```bash
eas build --platform android --profile production
```
EAS produces an `.aab` (Android App Bundle).

**Submit:**
```bash
eas submit --platform android --latest --track internal
```
This uploads to the **Internal testing** track. Promote to Production from the
Play Console once you've smoke-tested it on the internal track.

### Both at once

```bash
eas build --platform all --profile production
eas submit --platform all --latest
```

---

## Updating after first publish

For **JS-only changes** (most updates — new screens, bug fixes, copy changes),
you can ship via EAS Update without a new store review (only for users on a
specific runtime version):

```bash
eas update --branch production --message "Fix WO list crash"
```

For **native changes** (new permission, new native module, app icon, version
bump in app.json), do a full build + submit again.

### Bumping version

Edit `app.json`:
```json
"version": "1.0.1",
"ios": { "buildNumber": "2", ... },
"android": { "versionCode": 2, ... }
```

(Or set `"autoIncrement": true` in `eas.json` build profile — already enabled
for production — and EAS bumps `buildNumber` / `versionCode` automatically.)

---

## Switching backend URL

By default the app talks to production. To point at a different backend (local
dev, staging, etc.):

- **Development:** create `.env.local` in this folder:
  ```
  EXPO_PUBLIC_API_BASE_URL=http://192.168.1.80:8000/api/v1
  ```
  (Replace IP with your LAN IP. `localhost` doesn't work from a phone — must
  be reachable on the same WiFi.)

- **Build profiles:** see `eas.json` — the `development` profile points at
  localhost, `preview` and `production` point at the prod backend.

---

## Replacing placeholder icons + splash

The scaffold ships generic Expo icons. Before submitting to the stores, replace:

| File | What it's used for | Size |
|---|---|---|
| `assets/images/icon.png` | App icon — iOS + fallback | **1024 × 1024 PNG**, no transparency |
| `assets/images/adaptive-icon.png` | Android adaptive icon foreground | 1024 × 1024 PNG, transparent OK |
| `assets/images/splash-icon.png` | Splash screen logo | 1242 × 2436 PNG (or square) |
| `assets/images/favicon.png` | Web favicon | 48 × 48 PNG |

After replacing, you don't need to rebuild for icon changes during dev — Expo
Go picks them up. For a store build, EAS will use them automatically.

---

## Known gaps (v1)

This is an MVP. Not yet ported from web:

- [ ] Bill scan / OCR purchase order
- [ ] Geofencing map view
- [ ] Inventory list + low-stock alerts
- [ ] Work order completion flow (labor hours, parts picker, invoice PDF)
- [ ] Full DOT inspection (60+ checklist items — currently 12 most-failed)
- [ ] Reports PDF download (mobile uses share sheet instead)
- [ ] Multi-language past `en` + `es` skeleton — copy `es-MX.ts` from web

Each is a self-contained screen — add as new routes under `app/(tabs)/` or
`app/<screen>.tsx`. The `src/services/api.ts` layer is identical to the web's
`authFetch`, so endpoint calls are 1-line copies.

---

## Backend dependency

The app talks to:
- `https://repair.handatransportation.com/api/v1/users/...` — your existing
  Express + Mongoose backend (same VM that serves the web app).

No new backend changes are needed for this app to ship — the web app already
exercises every endpoint it uses.

---

## Useful commands

```bash
npx expo start                     # dev server with QR code
npx expo start --tunnel            # if your phone can't reach LAN
npx expo prebuild                  # generate native ios/ + android/ folders (rarely needed with EAS)
npx expo install <pkg>             # adds a package at the version Expo SDK recommends
eas build --platform ios --profile preview  # internal test build
eas update --branch production --message "..."  # JS-only OTA update
eas whoami
```

## Troubleshooting

**"Permission denied" on photo upload** → Make sure the user accepted the
camera/library permission. Settings.app → FleetOps → Allow.

**Photos rejected by backend** → Check size; multer is configured for 40 MB
per file, 20 files per request. iPhone ProRAW can exceed 40 MB — the app
compresses via `expo-image-manipulator` before upload.

**Cannot log in** → Backend's `/login` is rate-limited at 10/5min/IP. Wait or
test from a different connection.

**Stuck at splash on first launch** → Probably backend unreachable.
`adb logcat` (Android) or Xcode console (iOS) shows the fetch errors.
