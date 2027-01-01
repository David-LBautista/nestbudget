import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

type ProgressBarProps = {
  value: number;
  colorClassName: string;
  color?: string;
  trackClassName?: string;
};

export function ProgressBar({
  value,
  colorClassName,
  color,
  trackClassName = 'bg-app-background',
}: ProgressBarProps) {
  const boundedValue = Math.min(100, Math.max(0, value));
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.set(withTiming(boundedValue, { duration: 700 }));
  }, [boundedValue, progress]);

  const animatedStyle = useAnimatedStyle(() => ({
    width: `${progress.get()}%`,
  }));

  return (
    <View
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: boundedValue }}
      className={`h-2 overflow-hidden rounded-full ${trackClassName}`}
    >
      <Animated.View
        className={`h-full rounded-full ${colorClassName}`}
        style={[animatedStyle, color ? { backgroundColor: color } : undefined]}
      />
    </View>
  );
}
