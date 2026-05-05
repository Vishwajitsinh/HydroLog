---
name: eas-build-and-submit
description: Ships an Expo/React Native app to the App Store and Google Play using EAS — eas.json profiles for development/preview/production, EAS Build for cloud builds (iOS .ipa and Android .aab without needing a Mac), EAS Submit to upload to App Store Connect and Play Console, and EAS Update for OTA bug fixes that skip App Store review. Use whenever the user is building, submitting, or shipping a mobile app, mentions EAS, TestFlight, App Store Connect, Google Play Console, ipa/aab files, OTA updates, or is on Days 9–15 of the HydroLog launch sprint. Trigger on phrases like "ship the app", "submit to the app store", "TestFlight", "build for android", "push a hotfix without waiting for review".
---

# eas-build-and-submit

This skill handles the "go from working code to the App Store" jump. Three tools, one mental model:

1. **EAS Build** — turns your JS/TS source into a signed `.ipa` or `.aab` in the cloud
2. **EAS Submit** — uploads that build to App Store Connect or Google Play Console
3. **EAS Update** — pushes JS-only changes to already-installed apps without a new build

You can do all three with `eas-cli` from any laptop — no Mac required for Android, and a free Apple Developer cert is enough for iOS distribution from a Windows or Linux machine.

## When this skill kicks in

- "build the app for testing"
- "submit to TestFlight"
- "ship to the App Store"
- "I need to push a fix without waiting for review"
- "set up eas.json"
- "the build is failing"

## Prerequisites checklist

Before you even open `eas-cli`:

- [ ] Apple Developer account ($99/yr) — required for iOS submission
- [ ] Google Play Developer account ($25 one-time) — required for Android
- [ ] An Expo account (free) — sign up at expo.dev
- [ ] App icons in `assets/icon.png` (1024×1024) and `assets/adaptive-icon.png`
- [ ] Splash screen at `assets/splash.png`
- [ ] A bundle ID reserved in Apple (e.g., `com.yourname.hydrolog`)
- [ ] A package name reserved in Play (same as bundle ID is conventional)

## Step-by-step

### 1. Install the CLI and log in

```bash
npm install -g eas-cli
eas login
```

`eas login` opens a browser for the Expo account auth.

### 2. Configure the project

From your project root:

```bash
eas build:configure
```

This adds an `eas.json` and updates `app.json` with `extra.eas.projectId`. Don't edit `projectId` by hand — it's how EAS knows which project this is.

### 3. The three build profiles

`eas.json` has three profiles by default. Tune them for HydroLog:

```json
{
  "cli": {
    "version": ">= 5.0.0"
  },
  "build": {
    "development": {
      "developmentClient": true,
      "distribution": "internal",
      "channel": "development",
      "ios": {
        "simulator": true
      }
    },
    "preview": {
      "distribution": "internal",
      "channel": "preview",
      "ios": {
        "resourceClass": "m-medium"
      },
      "android": {
        "buildType": "apk"
      }
    },
    "production": {
      "channel": "production",
      "autoIncrement": true,
      "ios": {
        "resourceClass": "m-medium"
      },
      "android": {
        "buildType": "app-bundle"
      }
    }
  },
  "submit": {
    "production": {
      "ios": {
        "appleId": "you@example.com",
        "ascAppId": "1234567890",
        "appleTeamId": "ABCD123456"
      },
      "android": {
        "serviceAccountKeyPath": "./play-service-account.json",
        "track": "internal"
      }
    }
  }
}
```

Why three profiles:

- **`development`** — has the dev menu, hot reload, and is what you run during day-to-day coding (replaces Expo Go for projects with custom native modules)
- **`preview`** — installable on real devices for beta testing without the dev menu (TestFlight on iOS, an `.apk` you sideload on Android)
- **`production`** — the build you actually submit to the stores

### 4. First build — development client

You'll need a development build to run RevenueCat, Sentry, etc. (anything with native modules).

```bash
eas build --profile development --platform ios
eas build --profile development --platform android
```

The build runs in EAS's cloud (free tier: limited builds/month, then queue). 15–25 minutes per platform. When done, the CLI shows a URL or QR code to install on your device.

For iOS Simulator: pass `--simulator` and you get an unsigned build that runs in the simulator without a paid Apple account.

After installing, run `npx expo start --dev-client` and the dev build connects to your Metro bundler.

### 5. TestFlight beta

When you're ready for beta testers (Day 7–8 of HydroLog):

```bash
eas build --profile preview --platform ios
eas submit --profile production --platform ios --latest
```

The submit step uploads to App Store Connect. Wait ~10 minutes for processing, then in ASC → TestFlight you can add internal testers (up to 100, no review needed) or external testers (up to 10,000, requires Beta App Review — usually 24 hours).

For Android, `preview` builds an `.apk` you can email to testers, or push to Internal Testing in Play Console:

```bash
eas build --profile preview --platform android
# Send the .apk link to testers, or:
eas submit --profile production --platform android --track internal --latest
```

### 6. Production submission

```bash
eas build --profile production --platform all
eas submit --profile production --platform all --latest
```

`--platform all` builds both at once. Three things happen in App Store Connect after submit:

1. The build appears under "TestFlight" → "iOS Builds"
2. You select that build in your "1.0" version
3. Submit for App Store Review (24–72 hours typically)

For Play, the build goes to whatever track you specified (`internal`, `production`, etc.). To promote internal → production, you do that in Play Console manually.

### 7. App Store Connect — required forms

Before submission goes through, ASC will ask for:

- **App Privacy "Nutrition Label"** — declare what data you collect. For HydroLog: Name (linked), Usage Data (not linked, for analytics), Crash Data (not linked). No health data unless you integrate HealthKit.
- **Encryption export compliance** — the app uses HTTPS, so "Yes, but exempt" with the standard self-classification report
- **Age rating** — answer the questionnaire. Water tracking is 4+
- **App description, keywords, screenshots** — see the `mobile-aso` skill for the strategy

Apple rejection rate is high for first submissions. Common reasons in HydroLog's domain:

- No "Restore Purchases" button on the paywall (Guideline 3.1.1)
- Privacy Policy URL doesn't load or is missing
- "Sign in with Apple" not offered alongside Google sign-in
- Screenshots don't match the app

### 8. EAS Update — push fixes without review

This is the killer feature for an indie app. After launch, when someone reports a bug:

```bash
eas update --branch production --message "Fix crash on weight input"
```

Users get the JS update on their next app launch — no App Store review delay. Free up to 1,000 monthly active users.

You **can** push:
- JS/TS code changes
- Asset (image, JSON) changes
- Config changes that don't touch native code

You **cannot** push:
- New native modules (added a library that touches native code → need a new build)
- Changes to `app.json` permissions, splash, icon
- SDK upgrades

Always commit before running `eas update` — the update is tied to the runtime version of the build it ships to.

### 9. Versioning and rollouts

`autoIncrement: true` in production means EAS bumps the iOS `buildNumber` and Android `versionCode` for every build. The user-facing version (`version`) you bump manually in `app.json` for releases.

For staged rollouts on Android: in Play Console after submit, set the rollout percentage (10% → 50% → 100%) over a few days. Catches release bugs before everyone gets them.

iOS doesn't have built-in staged rollouts for new versions — you can use phased release in ASC, which automatically rolls 1% → 100% over 7 days.

## Common gotchas

**"Apple Distribution Certificate not found"** — On first iOS build, EAS will offer to create the cert for you. Say yes. EAS then manages signing assets.

**"Provisioning profile doesn't include this device"** — For preview builds installed via QR code, the device's UDID needs to be in your Apple Developer account. EAS prompts for this.

**Build fails: "Cannot find module 'react-native-purchases'"** — You ran `eas build` but didn't commit your `package.json` lock file. EAS uses git state. Always commit before building.

**`eas update` doesn't reach my device** — The runtime version of the deployed build doesn't match the runtime version on the device. Check `app.json`'s `runtimeVersion` setting; the policy `appVersion` ties update compatibility to the user-facing version.

**Android build fails on `:app:bundleRelease`** — Usually a Gradle dependency conflict. Check the build log for the specific module. `npx expo doctor` finds many of these.

**App Review rejection: "We were unable to log in"** — You need a demo account in ASC's "Review Notes" so reviewers can test gated features. For HydroLog, give them a free account with `premium=true` already set in Supabase.

**The first iOS build takes 40+ minutes** — First-time provisioning + cert generation. Subsequent builds are 15–20.

## Workflow for a release

1. `git commit` everything
2. Bump `version` in `app.json` (e.g., `1.0.1`)
3. `eas build --profile production --platform all`
4. `eas submit --profile production --platform all --latest`
5. In ASC, attach the build to the version, fill release notes, submit for review
6. In Play Console, complete the release form, set rollout percentage, submit

For a hotfix:

1. `git commit` the fix
2. `eas update --branch production --message "..."`
3. Done. Users get it on their next app open.

## What "done" looks like

- `eas build --profile development` produces an `.ipa` and `.apk` you can install on real devices
- `eas submit` lands the build in TestFlight and Play Internal Testing
- `eas update` pushes a small change and the dev-client device reflects it on relaunch
- Version bumps and build numbers auto-increment without manual fiddling
