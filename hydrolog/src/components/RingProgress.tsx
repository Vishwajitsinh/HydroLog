import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import Svg, {
  Circle,
  ClipPath,
  Defs,
  G,
  Path,
  Rect,
} from 'react-native-svg';
import { colors } from '../theme';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const AnimatedRect = Animated.createAnimatedComponent(Rect);

const R = 86;
const C = 2 * Math.PI * R;
const SIZE = 220;
const CX = SIZE / 2;
const CY = SIZE / 2;

interface Props {
  progress: number; // 0–1
  totalMl: number;
  goalMl: number;
}

export default function RingProgress({ progress, totalMl, goalMl }: Props) {
  const animProgress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.spring(animProgress, {
      toValue: progress,
      useNativeDriver: false,
      tension: 60,
      friction: 8,
    }).start();
  }, [progress]);

  const dashOffset = animProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [C, 0],
  });

  const dropletY = animProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [100, 0],
  });

  return (
    <View style={styles.container}>
      <Svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`}>
        {/* Background track */}
        <Circle
          cx={CX} cy={CY} r={R}
          fill="none"
          stroke="rgba(255,255,255,0.7)"
          strokeWidth={14}
        />
        {/* Progress arc */}
        <AnimatedCircle
          cx={CX} cy={CY} r={R}
          fill="none"
          stroke={colors.primary}
          strokeWidth={14}
          strokeLinecap="round"
          strokeDasharray={C}
          strokeDashoffset={dashOffset}
          rotation={-90}
          origin={`${CX}, ${CY}`}
        />

        {/* Droplet character */}
        <Defs>
          <ClipPath id="dropClip">
            <Path
              d={`M${CX} ${CY - 32}
                  C ${CX - 22} ${CY - 5} ${CX - 26} ${CY + 8} ${CX - 26} ${CY + 20}
                  a 26 26 0 0 0 52 0
                  C ${CX + 26} ${CY + 8} ${CX + 22} ${CY - 5} ${CX} ${CY - 32} Z`}
            />
          </ClipPath>
        </Defs>
        <G clipPath="url(#dropClip)">
          <Rect x={CX - 26} y={CY - 32} width={52} height={76} fill={colors.white} />
          <AnimatedRect
            x={CX - 26}
            y={dropletY}
            width={52}
            height={76}
            fill={colors.dropletFill}
          />
        </G>
        {/* Droplet outline */}
        <Path
          d={`M${CX} ${CY - 32}
              C ${CX - 22} ${CY - 5} ${CX - 26} ${CY + 8} ${CX - 26} ${CY + 20}
              a 26 26 0 0 0 52 0
              C ${CX + 26} ${CY + 8} ${CX + 22} ${CY - 5} ${CX} ${CY - 32} Z`}
          fill="none"
          stroke={colors.primary}
          strokeWidth={2.5}
        />
        {/* Eyes */}
        <Circle cx={CX - 8} cy={CY + 14} r={2.5} fill={colors.primaryDark} />
        <Circle cx={CX + 8} cy={CY + 14} r={2.5} fill={colors.primaryDark} />
        {/* Smile */}
        <Path
          d={`M${CX - 7} ${CY + 22} Q${CX} ${CY + 28} ${CX + 7} ${CY + 22}`}
          fill="none"
          stroke={colors.primaryDark}
          strokeWidth={2}
          strokeLinecap="round"
        />
      </Svg>

      <View style={styles.readout}>
        <Text style={styles.mlNum}>{totalMl}</Text>
        <Text style={styles.mlSub}>of {goalMl} ml · {Math.round(progress * 100)}%</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  readout: {
    alignItems: 'center',
    marginTop: 4,
  },
  mlNum: {
    fontSize: 28,
    fontWeight: '700',
    color: colors.primaryDark,
    letterSpacing: -0.5,
  },
  mlSub: {
    fontSize: 12,
    color: colors.primary,
    marginTop: 2,
  },
});
