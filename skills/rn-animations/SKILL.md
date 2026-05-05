---
name: rn-animations
description: Builds the delightful animations that make HydroLog "satisfying" — animated water-fill character with Lottie, circular progress ring with React Native Reanimated, button press micro-interactions with Reanimated shared values, goal-achieved confetti celebration, and haptic feedback. Use whenever the user wants animations in a React Native/Expo app, mentions Reanimated, Lottie, "delightful UI", "satisfying animation", "progress ring", "water fill", or "celebration". Trigger on phrases like "make this look better", "add some polish", "the UI feels flat", or anything about Day 7–8 polish work in the HydroLog plan.
---

# rn-animations

The HydroLog plan's "delightful, gamified 3D UI" is the differentiator from competitors. This skill captures the animations that matter: the progress ring filling smoothly to the user's percent, the water bottle/character visually filling, a celebration when the goal is hit, and small button presses that feel responsive.

We use **Reanimated 3** for everything except the character (which is a Lottie animation). Reanimated runs animations on the UI thread — they don't drop frames when JavaScript is busy.

## When this skill kicks in

- "make the progress ring animated"
- "the water fill should look like it's actually filling"
- "add a celebration when the user hits their goal"
- "the button doesn't feel responsive"
- "polish the home screen"

## Why Reanimated 3 + Lottie

**Reanimated 3** is the standard for any non-trivial animation in RN. Its `useSharedValue` lives on the UI thread, so animating opacity, transform, color, etc. happens at 60fps regardless of JS load. The new "shared value as state" model (RN 3.x) makes it almost as easy as state hooks.

**Lottie** is for *designed* animations — the water-filling character, confetti bursts, complex multi-element scenes. Designers export from After Effects to JSON. You play, pause, and seek. There are thousands of free Lottie files on lottiefiles.com that you can use directly or remix.

**Pick the right tool:**
- Numeric value animating (progress %, count, fill height) → Reanimated
- Multi-element designed scene (character bouncing, water sloshing) → Lottie
- Simple opacity/transform on press → Reanimated

## Step-by-step

### 1. Install

```bash
npx expo install react-native-reanimated lottie-react-native
npx expo install expo-haptics react-native-svg
```

In `babel.config.js`, add the Reanimated plugin (must be last):

```javascript
module.exports = function (api) {
  api.cache(true);
  return {
    presets: ['babel-preset-expo'],
    plugins: ['react-native-reanimated/plugin'],  // <-- last
  };
};
```

Restart the Metro bundler. Without this plugin, you'll get "Reanimated 2 failed to create a worklet" errors.

### 2. The circular progress ring

This is the centerpiece of the Home screen — a large ring that fills from 0% to 100% as the user logs water. We use `react-native-svg` for the circles and Reanimated for the fill.

`src/components/ProgressRing.tsx`:

```typescript
import { View, Text } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedProps,
  withSpring,
  withTiming,
  Easing,
} from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { useEffect } from 'react';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

type Props = {
  progress: number;  // 0..1
  size?: number;
  strokeWidth?: number;
  color?: string;
};

export function ProgressRing({ progress, size = 240, strokeWidth = 16, color = '#3B9EFF' }: Props) {
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  const animatedProgress = useSharedValue(0);

  useEffect(() => {
    animatedProgress.value = withTiming(progress, {
      duration: 800,
      easing: Easing.out(Easing.cubic),
    });
  }, [progress]);

  const animatedProps = useAnimatedProps(() => ({
    strokeDashoffset: circumference * (1 - animatedProgress.value),
  }));

  return (
    <View style={{ alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size}>
        {/* Track */}
        <Circle
          cx={size / 2} cy={size / 2} r={radius}
          stroke="#E5E7EB" strokeWidth={strokeWidth} fill="none"
        />
        {/* Progress — rotated so it starts at top */}
        <AnimatedCircle
          cx={size / 2} cy={size / 2} r={radius}
          stroke={color} strokeWidth={strokeWidth} fill="none"
          strokeDasharray={circumference}
          animatedProps={animatedProps}
          strokeLinecap="round"
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
    </View>
  );
}
```

Used in the Home tab:

```typescript
import { useGoalProgress, useTodayTotalMl } from '@/src/stores/hydrationStore';
const progress = useGoalProgress();
const totalMl = useTodayTotalMl();
// ...
<ProgressRing progress={progress} />
<Text style={{ position: 'absolute' }}>{Math.round(progress * 100)}%</Text>
<Text>{totalMl} / {goalMl} ml</Text>
```

The ring animates smoothly to the new value whenever `progress` changes, including on app launch (animates from 0 to current).

### 3. The water-fill character (Lottie)

Find a "water bottle filling" or "character drinking" animation on lottiefiles.com. Download the JSON. Drop it in `assets/lottie/water-character.json`.

```typescript
import LottieView from 'lottie-react-native';
import { useEffect, useRef } from 'react';

export function WaterCharacter({ progress }: { progress: number }) {
  const ref = useRef<LottieView>(null);

  // Map 0..1 progress to 0..1 frame position
  useEffect(() => {
    ref.current?.play(0, Math.round(progress * 100));
  }, [progress]);

  return (
    <LottieView
      ref={ref}
      source={require('@/assets/lottie/water-character.json')}
      style={{ width: 200, height: 300 }}
      loop={false}
      autoPlay={false}
    />
  );
}
```

The trick: instead of `autoPlay`, we manually `play(startFrame, endFrame)` so the animation seeks to the user's current progress. As they log more, the character "fills" further.

If you can't find a Lottie that fits, hire a $30 designer on Fiverr to make one. Don't try to build complex character animations from scratch with Reanimated — it's a rathole.

### 4. The tappable glass button (one-tap log)

Pressing the glass icon should feel *good*. Three things make it feel good: a quick scale-down on press, haptic feedback, and visual feedback that the log was registered.

```typescript
import { Pressable } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  withSequence,
} from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export function GlassButton({ ml, onLog }: { ml: number; onLog: (ml: number) => void }) {
  const scale = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const handlePress = () => {
    scale.value = withSequence(
      withSpring(0.85, { damping: 10, stiffness: 400 }),
      withSpring(1, { damping: 8, stiffness: 200 })
    );
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    onLog(ml);
  };

  return (
    <AnimatedPressable style={[styles.glass, animatedStyle]} onPress={handlePress}>
      {/* glass icon SVG */}
    </AnimatedPressable>
  );
}
```

`withSequence` chains animations — squeeze, then bounce back. `Haptics.impactAsync` is a single-line API that works on both platforms.

### 5. Goal-achieved celebration

When the user crosses 100%, fire a confetti Lottie + haptic burst:

```typescript
import LottieView from 'lottie-react-native';
import * as Haptics from 'expo-haptics';
import { useEffect, useRef, useState } from 'react';

export function GoalCelebration({ goalMet }: { goalMet: boolean }) {
  const [showConfetti, setShowConfetti] = useState(false);
  const ref = useRef<LottieView>(null);
  const wasMet = useRef(goalMet);

  useEffect(() => {
    if (goalMet && !wasMet.current) {
      setShowConfetti(true);
      ref.current?.play();
      // Triple-buzz haptic
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setTimeout(() => setShowConfetti(false), 3000);
    }
    wasMet.current = goalMet;
  }, [goalMet]);

  if (!showConfetti) return null;

  return (
    <LottieView
      ref={ref}
      source={require('@/assets/lottie/confetti.json')}
      style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
      loop={false}
      autoPlay
      pointerEvents="none"
    />
  );
}
```

`pointerEvents="none"` so the confetti doesn't block taps underneath.

### 6. List item enter animation (history screen)

For the 7-day history bars, use `Layout` animations to fade-in when the screen mounts:

```typescript
import Animated, { FadeInDown } from 'react-native-reanimated';

{history.map((day, i) => (
  <Animated.View
    key={day.date}
    entering={FadeInDown.delay(i * 60).duration(400)}
  >
    <DayBar day={day} />
  </Animated.View>
))}
```

Staggered entry — 60ms between bars — looks like the page is being assembled, which feels deliberate.

## Performance rules of thumb

- Don't animate `width`/`height` if you can animate `transform: scale` instead — scale is GPU-accelerated, sizing is not
- Don't read shared values in render via `.value` — that re-renders every frame. Use `useAnimatedProps` or `useAnimatedStyle`
- Lottie files >1MB will hitch on first load. Keep them small or preload by mounting them off-screen during onboarding
- Avoid running an animation longer than 1.2 seconds — past that, users perceive lag, not delight

## Common gotchas

**"Reanimated 2 failed to create a worklet"** — Babel plugin missing or not last in the list. Restart Metro after fixing.

**Animation doesn't run on Web** — Reanimated 3 has limited web support. Wrap web-only paths or accept that animations are simpler in `expo-web`.

**`useAnimatedStyle` shows TypeScript errors** — Make sure you've imported `Animated` from `react-native-reanimated`, not `react-native`.

**Lottie animation is huge** — Strip unused frames in lottiefiles.com's editor before downloading. Or use `dotLottie` format which is gzipped.

**Haptics don't fire on iOS Simulator** — Expected. Test on a device.

## What "done" looks like

- Tapping the glass button squishes and bounces back smoothly
- The progress ring animates from current to new percent on every log (no jumps)
- The Lottie character visibly fills as the user logs
- Hitting the goal triggers confetti + a success haptic
- All animations stay smooth at 60fps even with JS doing other work
