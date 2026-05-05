---
name: mobile-aso
description: App Store Optimization for iOS App Store and Google Play — picks high-traffic keywords, writes a converting app name + subtitle + description, plans the screenshot stack with the right hooks, scripts the App Preview video, times the in-app review prompt for max 5-stars, and sets up the listing fields both stores require. Use whenever the user is preparing a store listing, mentions ASO, screenshots, keywords, "rank in the app store", review prompts, App Store Connect listing, or is on Days 9–11 of the HydroLog launch sprint. Trigger on phrases like "write the app store description", "what should I call the app", "screenshot strategy", "get more downloads", or "show up when people search water tracker".
---

# mobile-aso

ASO is the single highest-leverage activity for a consumer mobile app. The HydroLog plan calls out that ASO compounds — more downloads → more reviews → higher ranking → more downloads — and it's free. This skill captures the playbook for getting the listing right on day one.

A great listing does three things: **gets seen** (keywords + name), **gets clicked** (icon + first screenshot), and **gets installed** (subtitle + screenshots 2–5 + reviews). Most indie apps optimize one of these and miss the other two.

## When this skill kicks in

- "write the App Store description"
- "what should the screenshots show"
- "pick keywords for HydroLog"
- "the listing isn't ranking"
- "when should I prompt for a review"
- "what's the difference between iOS keywords and Android keywords"

## The three discoverability layers

### Layer 1 — Indexed fields (what stores search against)

iOS searches against:
- **App Name** (30 chars) — heaviest weight
- **Subtitle** (30 chars) — second-heaviest
- **Keywords field** (100 chars, comma-separated, NOT visible to users)
- **In-app text** (light weight)

Android searches against:
- **App Name** (30 chars)
- **Short Description** (80 chars)
- **Long Description** (4000 chars) — Google reads this for keywords
- (no separate keywords field)

This means your strategy diverges between stores. iOS rewards keyword-stuffing the *invisible* keywords field; Android rewards keyword-stuffing the *visible* description.

### Layer 2 — Conversion (does someone tap "Get")

- **App icon** — your one shot at brand recognition
- **First screenshot** (or first 3 in iOS's "stack" view) — make-or-break
- **Subtitle / short description** — the elevator pitch under the name
- **Star rating** — under 4.5⭐ kills installs

### Layer 3 — Retention signal (rank reward)

Stores boost apps where users actually *stay* — not just install. Your Day 1 / Day 7 retention quietly affects ranking. The best ASO is good product.

## HydroLog's listing — filled in

This is the plan from the build doc, refined:

### App Name (30 chars)

```
HydroLog: Water Intake Tracker
```

(29 chars). The colon pattern lets you put both the brand AND the category keyword in. Apple's algorithm gives huge weight to the App Name.

### Subtitle (30 chars iOS) / Short Description (80 chars Android)

iOS:
```
Daily Hydration Goal & Reminder
```

Android (80 chars):
```
Track water intake with one tap. Smart reminders. Hit your daily goal.
```

### iOS Keywords field (100 chars, comma-separated)

```
hydration,water,reminder,drink,intake,daily,goal,health,fitness,wellness,ml,oz,habit
```

(95 chars). Rules:

- No spaces after commas (wastes characters)
- Singular forms — Apple matches plurals automatically
- No words already in App Name/Subtitle (they're already indexed)
- Don't put competitor names — Apple may reject

### Long Description (Android — 4000 chars)

Open with the value prop, then features, then social proof, then call to action. Use line breaks generously — most users skim. Repeat your two top keywords ("water tracker", "hydration app") 3–5 times naturally throughout.

```
Drink more water — without thinking about it.

HydroLog is the water tracker that finally fits into your day. One tap logs a glass. Smart reminders ping you exactly when you need them. A satisfying progress visual makes hitting your daily hydration goal genuinely fun.

WHY HYDROLOG
• One-tap logging — tap a glass icon, you're done
• Personalized goal — calculated from your weight (35ml/kg)
• Smart reminders — every 2 hours, only if you're behind
• Beautiful progress ring — see your % at a glance
• 7-day streak history — build the habit
• 100% free to start

PREMIUM (optional, $4.99/mo)
• Custom container sizes (180ml, 250ml, 500ml, custom)
• 30-day analytics with weekly + monthly charts
• Streak tracking with milestone rewards
• No ads, ever
• Priority support

WHO IT'S FOR
• Gym-goers who want to stay hydrated for workouts
• Remote workers who forget to drink while focused
• Anyone on a fitness or wellness journey
• People who've tried other water apps and found them ugly or bloated

DOWNLOAD HYDROLOG
Stay hydrated. Feel the difference.

---
HydroLog is not a medical device. Consult your doctor for personalized hydration advice.
```

### App icon

A bright blue water droplet on a soft gradient background. Single recognizable element — at thumbnail size in search results, complex icons disappear. Test it: scale your icon to 60×60 pixels. If you can't tell what it is, simplify.

### Screenshots — the order matters

The HydroLog plan nails the order. Each screenshot has one job:

| # | Job | Content | Caption (overlay) |
|---|-----|---------|-------------------|
| 1 | Hook | Progress ring at 84%, 1,290ml display, character mid-fill | "Hit your goal. Every day." |
| 2 | Emotion | 3D character fully filled with water, smile/glow effect | "Tracking made delightful." |
| 3 | Ease | Quick-log buttons (180/250/500ml) tap-state highlighted | "One tap. That's it." |
| 4 | Habit | 7-day streak history with 5/7 days hit | "Build the streak." |
| 5 | Trust | Notification preview "You're at 80% — tap to log" | "Smart reminders, never spam." |

Use **device frames** (iPhone 15 Pro mockups) — strips off the simulator chrome, looks polished. Tools: Screely, Mockuphone, or just Figma.

Localize for English at minimum. iOS shows different screenshots per locale — use this for A/B testing.

### App Preview Video (iOS)

15-30 seconds, no voiceover, captioned with text overlays. The HydroLog plan: tap glass → ring fills to 100% → character celebrates → confetti. That's the whole video. First 3 seconds matter most — auto-play in search results plays muted.

Record on a real device with QuickTime (iOS) or `adb` screen record (Android). Edit in iMovie or CapCut. Export at 1080×1920 (portrait) for iOS, 1080×1920 for Android feature graphic.

## When to prompt for a review

Don't prompt on first launch. Don't prompt during onboarding. Prompt at the **peak satisfaction moment**:

> The user has hit their water goal **3 days in a row**.

That's when they feel the app worked. Use the official `expo-store-review`:

```typescript
import * as StoreReview from 'expo-store-review';

async function maybePromptReview() {
  if (await StoreReview.hasAction()) {
    await StoreReview.requestReview();
  }
}
```

Apple limits this to 3 prompts per user per year. Use them on:
1. After 3 consecutive goal days (peak win)
2. After they've used the app for 2 weeks (committed user)
3. After completing a 30-day streak (super-fan)

iOS users who decline are *not* re-prompted by Apple's API. Don't try to bypass this.

## Localization (Phase 2 win)

Each localized listing is a separate "app" in the algorithm. Translating the listing into Spanish, Portuguese, German doubles or triples your search surface. Use deepl.com for the translation, then have a native speaker review it.

Localize **listing only** first (cheap). Localize the app UI later (more work).

## Common gotchas

**Keywords field is "rejected" on submission** — Apple sometimes flags trademarked terms (don't use "Apple", "Watch", competitor names) and unrelated category words. Read the rejection email; remove the offending word.

**Screenshots are "misleading"** — Don't show features that aren't in the app. Don't show non-localized text in a localized listing. Don't show fake star ratings.

**Description is "spammy"** — Repeating "water tracker" 30 times in one paragraph triggers Google. Aim for ~5 mentions across 4000 chars, naturally.

**Listing isn't ranking despite great metadata** — Stores need 100+ ratings minimum to start ranking competitively. Push for early reviews from your beta testers and waitlist on launch day.

**My friends see the old screenshots after I updated** — App Store cache. Takes 6–24 hours to propagate. Open in Safari Private Browsing to verify.

## Iterating after launch

Once you have data (PostHog, ASC analytics, Play Console):

- **Conversion rate < 25%?** Your icon or first screenshot needs work. A/B test with Apple's Product Page Optimization (up to 3 variants).
- **Impressions high but installs low?** Subtitle isn't compelling. Rewrite for a clearer benefit.
- **Installs high but Day-7 retention low?** Listing oversold the app. Manage expectations in screenshots.
- **Ranking dropped?** Algorithm cares about velocity. A few days of fewer downloads → falls in rank → fewer impressions → fewer downloads. Push a TikTok or update to break the cycle.

## What "done" looks like

- App Name + Subtitle filled in both stores, under char limits, with primary keywords
- iOS Keywords field at 95+/100 chars, no wasted commas/spaces
- Five screenshots, ordered Hook → Emotion → Ease → Habit → Trust, with device frames
- A 15-30s App Preview video uploaded
- Privacy Policy URL and Support URL configured (required for submission)
- Review prompt logic implemented with `expo-store-review`, fired at the right moment
