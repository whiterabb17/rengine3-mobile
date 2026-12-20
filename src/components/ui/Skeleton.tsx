import { useEffect, useRef } from 'react';
import { Animated, type DimensionValue, type ViewStyle } from 'react-native';
import { useColors } from '@/theme/ThemeProvider';
import { radius } from '@/theme/tokens';

interface Props {
  height?: number;
  width?: DimensionValue;
  style?: ViewStyle;
}

export function Skeleton({ height = 16, width = '100%', style }: Props) {
  const c = useColors();
  const opacity = useRef(new Animated.Value(0.5)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0.5, duration: 700, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [opacity]);
  return (
    <Animated.View
      style={[{ height, width, borderRadius: radius.md, backgroundColor: c.muted, opacity }, style]}
    />
  );
}

export function SkeletonList({ rows = 6, height = 64 }: { rows?: number; height?: number }) {
  return (
    <>
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} height={height} style={{ marginBottom: 8 }} />
      ))}
    </>
  );
}
