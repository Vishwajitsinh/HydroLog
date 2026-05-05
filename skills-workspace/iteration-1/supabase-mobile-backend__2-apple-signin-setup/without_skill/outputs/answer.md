# Adding Sign in with Apple to HydroLog (Expo + Supabase)

Apple's rule of thumb: if you offer any third-party login (Google, Facebook, etc.) on iOS, you **must** also offer Sign in with Apple. There's no way to argue past this in App Review — you just have to add it.

The good news: with Supabase + Expo there's a clean path. Three planes to set up: Apple Developer console, Supabase dashboard, and your RN code.

---

## Plane 1: Apple Developer Console

You need a paid Apple Developer account ($99/yr) for this. Sandbox accounts can't issue Sign in with Apple credentials.

### 1. Confirm your App ID has the capability

- Go to **Certificates, Identifiers & Profiles → Identifiers**
- Find your app's identifier (e.g., `com.yourname.hydrolog`)
- Click into it, scroll down, check **Sign In with Apple**
- Save. If it asked you to register a primary App ID, accept the default.

### 2. Create a Services ID (this is the OAuth client Supabase will talk to)

- In Identifiers, click the **+** button, choose **Services IDs**, Continue
- Description: `HydroLog Auth`
- Identifier: `com.yourname.hydrolog.auth` (must be different from your App ID — convention is to add `.auth`)
- Save

### 3. Configure the Services ID

- Click your new Services ID, check **Sign In with Apple**, click **Configure**
- Primary App ID: pick your HydroLog App ID
- **Domains and Subdomains**: `<YOUR-PROJECT-REF>.supabase.co`
- **Return URLs**: `https://<YOUR-PROJECT-REF>.supabase.co/auth/v1/callback`
  - Get the project ref from Supabase Dashboard → Project Settings → API → Project URL
- Save, then save again on the Services ID page

### 4. Create a Sign in with Apple Key

- Go to **Keys**, click **+**
- Name: `HydroLog Apple Sign In Key`
- Check **Sign In with Apple**, click **Configure**, pick the same Primary App ID
- Save, then **Continue → Register**
- **Download the .p8 file IMMEDIATELY**. Apple will not let you download it again.
- Note the **Key ID** (10-character string, top of page)
- Note your **Team ID** (top right corner of Apple Developer Account, 10-character string)

You should now have:
- Services ID (e.g., `com.yourname.hydrolog.auth`)
- Team ID (10 chars)
- Key ID (10 chars)
- The `.p8` private key file

---

## Plane 2: Supabase Dashboard

Now generate the client secret JWT and configure Supabase.

### 1. Generate the client secret

Apple wants a JWT signed with your `.p8` key, valid for up to 6 months. Easiest way:

```bash
npm install -g supabase-apple-client-secret-generator
# or use the script Supabase docs link to
```

Or use this one-liner with Node:

```javascript
// generate-secret.js
const jwt = require('jsonwebtoken');
const fs = require('fs');

const privateKey = fs.readFileSync('./AuthKey_XXXXXXXXXX.p8');
const teamId = 'YOURTEAMID';
const clientId = 'com.yourname.hydrolog.auth';   // your Services ID
const keyId = 'XXXXXXXXXX';

const token = jwt.sign({}, privateKey, {
  algorithm: 'ES256',
  expiresIn: '180d',
  audience: 'https://appleid.apple.com',
  issuer: teamId,
  subject: clientId,
  keyid: keyId,
});

console.log(token);
```

`npm i jsonwebtoken && node generate-secret.js` → copy the printed JWT.

**Calendar reminder:** This token expires in 180 days. Set a calendar reminder to regenerate before that. When it expires, Apple sign-in silently breaks.

### 2. Enable Apple in Supabase

- Supabase Dashboard → Authentication → Providers → Apple
- Toggle **Enable Sign in with Apple**
- **Client IDs**: paste your Services ID *and* your iOS Bundle ID separated by commas:
  - `com.yourname.hydrolog.auth, com.yourname.hydrolog`
  - Both are needed — the bundle ID is for native iOS auth, the Services ID is for the OAuth callback flow
- **Secret Key**: paste the JWT you generated
- Save

### 3. Note the callback URL Supabase shows

Should be `https://<your-project>.supabase.co/auth/v1/callback`. This must match what you put in the Services ID's Return URLs back in Apple Developer.

---

## Plane 3: The RN Code

For Expo, install the native Apple Authentication module — this gives you the proper iOS sheet (not a webview).

```bash
npx expo install expo-apple-authentication
```

In `app.json`, add the plugin and the iOS capability:

```json
{
  "expo": {
    "ios": {
      "bundleIdentifier": "com.yourname.hydrolog",
      "usesAppleSignIn": true
    },
    "plugins": ["expo-apple-authentication"]
  }
}
```

`usesAppleSignIn: true` tells EAS Build to add the Sign in with Apple entitlement automatically. Without it, you'll get a runtime "not entitled" error.

### The sign-in button

Apple has strict rules about how this button looks. Use the official component — don't roll your own.

```typescript
// src/components/AppleSignInButton.tsx
import * as AppleAuthentication from 'expo-apple-authentication';
import { Platform } from 'react-native';
import { supabase } from '@/src/lib/supabase';

export function AppleSignInButton() {
  if (Platform.OS !== 'ios') return null;  // Apple sign-in is iOS-only via this SDK

  return (
    <AppleAuthentication.AppleAuthenticationButton
      buttonType={AppleAuthentication.AppleAuthenticationButtonType.SIGN_IN}
      buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
      cornerRadius={8}
      style={{ width: '100%', height: 48 }}
      onPress={async () => {
        try {
          const credential = await AppleAuthentication.signInAsync({
            requestedScopes: [
              AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
              AppleAuthentication.AppleAuthenticationScope.EMAIL,
            ],
          });

          if (!credential.identityToken) {
            throw new Error('No identity token returned from Apple');
          }

          // Hand off to Supabase
          const { data, error } = await supabase.auth.signInWithIdToken({
            provider: 'apple',
            token: credential.identityToken,
          });

          if (error) throw error;

          // data.user has the Supabase user — proceed with onboarding/home routing
          console.log('Signed in as', data.user?.email);
        } catch (e: any) {
          if (e.code === 'ERR_REQUEST_CANCELED') {
            // User dismissed the sheet — that's fine, just do nothing
            return;
          }
          console.error('Apple sign-in error', e);
        }
      }}
    />
  );
}
```

Drop it in your sign-in screen alongside your Google button:

```typescript
// app/(auth)/sign-in.tsx
import { View } from 'react-native';
import { AppleSignInButton } from '@/src/components/AppleSignInButton';
import { GoogleSignInButton } from '@/src/components/GoogleSignInButton';

export default function SignIn() {
  return (
    <View style={{ padding: 24, gap: 12 }}>
      <AppleSignInButton />
      <GoogleSignInButton />
    </View>
  );
}
```

### Important: name + email come **only the first time**

Apple's privacy model means the user's full name and email are returned only on the **first** sign-in for that Apple ID. On subsequent sign-ins, those fields are `null`. So you must save them on the first call:

```typescript
const credential = await AppleAuthentication.signInAsync({...});

// On first sign-in only, fullName + email are populated
if (credential.fullName?.givenName) {
  // Save to your profiles table immediately
  const fullName = `${credential.fullName.givenName} ${credential.fullName.familyName ?? ''}`.trim();
  // After supabase auth completes, update profile
  // (do this after the signInWithIdToken below succeeds, using the user.id from data.user)
}
```

After the Supabase auth response comes back, upsert the profile row:

```typescript
const { data: { user } } = await supabase.auth.getUser();
await supabase.from('profiles').upsert({
  id: user!.id,
  name: fullName ?? 'Friend',
  // ... rest of profile
}, { onConflict: 'id', ignoreDuplicates: true });  // ignoreDuplicates so re-sign-ins don't overwrite
```

---

## Testing

You **cannot** test in Expo Go — Apple Sign In requires the native entitlement. Build a development client:

```bash
eas build --profile development --platform ios
```

Install on a real device or iOS Simulator running iOS 16+. Sign in with a real Apple ID. The first time, iOS shows the full name/email picker; subsequent times, it just confirms.

---

## Common pitfalls

**`AuthApiError: invalid_client`** — Services ID mismatch between Apple Developer and Supabase, or the Return URL has a trailing slash in one place but not the other. They have to match byte-for-byte.

**`ERR_INVALID_OPERATION` on the device** — `usesAppleSignIn: true` missing from `app.json`, or you're on Expo Go. Rebuild with EAS.

**Sign-in succeeds but Supabase says no user** — Your bundle ID isn't in the **Client IDs** field of Supabase's Apple provider. Add it (comma-separated with the Services ID).

**Stops working after 6 months** — Your client secret JWT expired. Regenerate and paste the new one into Supabase.

**Apple rejects again, citing missing button** — The button must be **at least as prominent as Google** and on the same screen. Same size, no smaller font, no hidden behind a "more options" link.

---

## Submit it

Once it works locally:

1. `eas build --profile production --platform ios`
2. `eas submit --profile production --platform ios --latest`
3. In ASC review notes, mention: "Sign in with Apple enabled. Test with [a sandbox Apple ID]."

That should clear the rejection.
