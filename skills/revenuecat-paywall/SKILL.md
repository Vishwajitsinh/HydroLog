---
name: revenuecat-paywall
description: Wires up RevenueCat for iOS + Android subscription monetization in a React Native/Expo app — products in App Store Connect and Play Console, the RN SDK, a paywall screen with monthly/annual/lifetime options, the entitlements check that gates premium features, restore purchases, and a 7-day free trial. Use whenever the user is implementing in-app purchases, mentions RevenueCat, paywall, subscription, IAP, App Store Connect products, free trial, or premium features in a mobile app — including HydroLog's $4.99/mo + $29.99/yr plans. Trigger even on phrases like "monetize", "make money from the app", or "let users upgrade".
---

# revenuecat-paywall

This skill captures everything needed to ship the HydroLog paywall: a one-screen upgrade flow, working IAP on both stores, a clean way to check whether the current user is premium, and a 7-day free trial that converts at the rate the plan targets (30–40%).

## When this skill kicks in

The user is on Day 4 of the build, or anytime monetization comes up:

- "set up the paywall"
- "let me charge for premium"
- "users can't see analytics unless they're paid"
- "restore purchases isn't working"
- "I need a 7-day free trial"

## Why RevenueCat

You *could* call StoreKit and Google Play Billing directly. People do, and they regret it. RevenueCat handles:

- Receipt validation (Apple's API has bizarre edge cases)
- Subscription status across devices and platforms
- A unified "entitlement" abstraction so your code says `if (premium)` instead of "did they buy SKU `monthly_4_99` OR `annual_29_99` OR `lifetime_59_99`"
- Free trial logic, restore purchases, family sharing, promo codes
- A dashboard showing MRR, churn, conversion in one view
- Free up to $2.5K/mo tracked revenue, then 1%

For an indie app, this is a no-brainer.

## High-level shape

There are three planes you have to keep in sync:

1. **App Store Connect / Google Play Console** — where the actual products and prices live. The store charges the user.
2. **RevenueCat dashboard** — where you map those store products to "offerings" and "entitlements". The app talks to RC, RC talks to the stores.
3. **Your app code** — calls RC SDK, shows the paywall, checks the entitlement.

Get them in that order. Many failures come from skipping a step in plane 1 or 2 and trying to debug from the app.

## Step-by-step

### 1. Create the products in App Store Connect

In ASC → My Apps → HydroLog → Subscriptions:

- Create a Subscription Group called `Premium`
- Add three products inside it:
  - `hydrolog_monthly` — $4.99/mo
  - `hydrolog_annual` — $29.99/yr
  - (Optional) `hydrolog_lifetime` — non-consumable IAP, $59.99 one-time
- For each subscription, add a **7-day free trial** introductory offer
- Add localized display names and descriptions
- Set tax category to "Software" (not Health!)
- Submit for review along with the app — products in "Ready to Submit" status

**Critical:** Subscriptions must be in the same Subscription Group for users to upgrade/downgrade between them without re-purchasing.

### 2. Create the products in Google Play Console

Play → Monetize → Products → Subscriptions:

- Create `hydrolog_monthly` with a base plan (auto-renewing, monthly, $4.99)
- Add an offer: "free-trial-7d", 7 day free trial
- Repeat for `hydrolog_annual`
- For lifetime, use Products → In-app products

Activate each product. Inactive products don't show up.

### 3. Wire RevenueCat to the stores

In RevenueCat dashboard:

- Add iOS app — paste in the Bundle ID and the App-Specific Shared Secret from ASC
- Add Android app — paste in the Package Name and the Play Service Account JSON
- Create one **entitlement** called `premium`
- Create **products** in RC matching the store IDs (`hydrolog_monthly`, `hydrolog_annual`, `hydrolog_lifetime`)
- Attach all three products to the `premium` entitlement
- Create an **offering** called `default` with three packages (Monthly, Annual, Lifetime) pointing at those products

Now your app only ever asks RC for "the default offering" and "is `premium` active" — no SKU strings hardcoded.

### 4. Install the SDK

```bash
npx expo install react-native-purchases
```

If you're on Expo managed workflow, add the config plugin to `app.json`:

```json
{
  "expo": {
    "plugins": ["react-native-purchases"]
  }
}
```

You'll need a development build (not Expo Go) — RevenueCat requires native modules. `eas build --profile development` is the right call.

### 5. Initialize RC at app startup

`src/lib/revenueCat.ts`:

```typescript
import Purchases, { LOG_LEVEL } from 'react-native-purchases';
import { Platform } from 'react-native';

const APIKey = Platform.select({
  ios: process.env.EXPO_PUBLIC_RC_IOS_KEY!,
  android: process.env.EXPO_PUBLIC_RC_ANDROID_KEY!,
})!;

export async function initRevenueCat(userId?: string) {
  if (__DEV__) Purchases.setLogLevel(LOG_LEVEL.DEBUG);
  Purchases.configure({ apiKey: APIKey, appUserID: userId ?? null });
}

export async function isPremium(): Promise<boolean> {
  const info = await Purchases.getCustomerInfo();
  return info.entitlements.active['premium'] !== undefined;
}
```

Call `initRevenueCat(supabaseUser.id)` once after login. Passing the Supabase user ID as `appUserID` ties RC's identity to yours, so subscriptions follow the user across devices.

### 6. The paywall screen

The HydroLog plan calls for monthly first/annual highlighted (because "$2.50/month" framing converts way better than $29.99/yr). Here's the structure:

```typescript
import { useEffect, useState } from 'react';
import { View, Text, Pressable, Alert } from 'react-native';
import Purchases, { PurchasesOffering, PurchasesPackage } from 'react-native-purchases';

export default function PaywallScreen() {
  const [offering, setOffering] = useState<PurchasesOffering | null>(null);
  const [purchasing, setPurchasing] = useState(false);

  useEffect(() => {
    Purchases.getOfferings().then((o) => setOffering(o.current));
  }, []);

  if (!offering) return <Text>Loading…</Text>;

  const handlePurchase = async (pkg: PurchasesPackage) => {
    setPurchasing(true);
    try {
      const { customerInfo } = await Purchases.purchasePackage(pkg);
      if (customerInfo.entitlements.active['premium']) {
        // success — pop the modal, refresh UI
      }
    } catch (e: any) {
      if (!e.userCancelled) Alert.alert('Purchase failed', e.message);
    } finally {
      setPurchasing(false);
    }
  };

  const handleRestore = async () => {
    const info = await Purchases.restorePurchases();
    if (info.entitlements.active['premium']) {
      // restored
    } else {
      Alert.alert('Nothing to restore', 'No active subscriptions found.');
    }
  };

  return (
    <View>
      {/* Show annual first — most popular badge — then monthly, then lifetime */}
      {offering.annual && (
        <PackageButton
          pkg={offering.annual}
          highlight
          subtitle="Best value — only $2.50/month"
          onPress={handlePurchase}
        />
      )}
      {offering.monthly && (
        <PackageButton pkg={offering.monthly} onPress={handlePurchase} />
      )}
      {offering.lifetime && (
        <PackageButton pkg={offering.lifetime} onPress={handlePurchase} />
      )}
      <Pressable onPress={handleRestore}>
        <Text>Restore purchases</Text>
      </Pressable>
    </View>
  );
}
```

**Required by Apple:** A "Restore Purchases" button must be reachable from the paywall AND from Settings. Without it, App Review will reject.

**Free trial UX:** When a package has an introductory offer, RC's `package.product.introPrice` is non-null. Show "7 days free, then $4.99/mo" as the button label. Users who've already used the trial won't see it — RC handles that automatically.

### 7. Gating premium features

Wrap any premium-only screen with an entitlement check. A custom hook keeps it clean:

```typescript
import { useEffect, useState } from 'react';
import Purchases from 'react-native-purchases';

export function usePremium() {
  const [premium, setPremium] = useState<boolean | null>(null);

  useEffect(() => {
    const update = async () => {
      const info = await Purchases.getCustomerInfo();
      setPremium(info.entitlements.active['premium'] !== undefined);
    };
    update();
    const sub = Purchases.addCustomerInfoUpdateListener((info) => {
      setPremium(info.entitlements.active['premium'] !== undefined);
    });
    return () => { /* RN doesn't currently expose remove — leak is fine */ };
  }, []);

  return premium;
}
```

In components: `const premium = usePremium(); if (!premium) router.push('/modal/paywall');`

### 8. Cancellation flow (retention!)

The plan calls for an in-app "pause instead of cancel" prompt that recovers ~30% of cancellations. RC doesn't expose pause directly — instead, intercept the cancel button and link the user to manage subscriptions:

```typescript
import { Linking, Platform } from 'react-native';

const openManageSubscriptions = () => {
  const url = Platform.select({
    ios: 'https://apps.apple.com/account/subscriptions',
    android: 'https://play.google.com/store/account/subscriptions',
  });
  Linking.openURL(url!);
};
```

Show your "Your streak will be lost" prompt before sending the user to the system page.

## Testing IAP

You **cannot test IAP in Expo Go**. You need:

- iOS: a development build via `eas build --profile development`, run on a real device or simulator, signed in to a Sandbox Tester account from ASC → Users and Access → Sandbox Testers
- Android: a development build, the app uploaded to the Internal Testing track in Play Console, signed in with a Google account that's on the testers list

Sandbox subscriptions renew on accelerated cycles (1 month becomes 5 minutes) so you can watch full subscription lifecycles in an afternoon.

## Common gotchas

**"Offerings is null"** — Either the products in ASC/Play aren't in the right state ("Ready to Submit" minimum on iOS), or you forgot to attach them to the offering in RC, or your bundle ID in RC doesn't match the app's. Double-check all three.

**Purchase succeeds but `premium` is false** — The product isn't attached to the entitlement in RC. Go to Products → click the product → check "Entitlements" includes `premium`.

**Apple rejects with "Guideline 2.1 — Performance"** — Your paywall doesn't show prices, or doesn't show "Privacy Policy" + "Terms of Service" links, or doesn't show "Restore Purchases". All three are required.

**Apple rejects with "Guideline 3.1.1 — In-App Purchase"** — You linked to a non-Apple payment URL somewhere ("subscribe on our website"). Even mentioning this in app text is forbidden in iOS. Strip it.

**Free trial doesn't appear** — On iOS, the user must be eligible (not having used a trial in this Subscription Group before). RC's `checkTrialOrIntroductoryPriceEligibility()` tells you.

## What "done" looks like

- A sandbox user can complete the purchase flow, see the paywall close, and have premium features unlock immediately
- Force-quit and reopen — they're still premium (entitlement persists)
- "Restore Purchases" works from a fresh install on the same Apple ID
- The RC dashboard shows the test subscription with the right product
