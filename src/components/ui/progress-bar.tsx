import { View } from 'react-native';

type ProgressBarProps = {
  value: number;
  colorClassName: string;
  trackClassName?: string;
};

export function ProgressBar({
  value,
  colorClassName,
  trackClassName = 'bg-app-divider',
}: ProgressBarProps) {
  const boundedValue = Math.min(100, Math.max(0, value));

  return (
    <View
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: boundedValue }}
      className={`h-2 overflow-hidden rounded-full ${trackClassName}`}
    >
      <View
        className={`h-full rounded-full ${colorClassName}`}
        style={{ width: `${boundedValue}%` }}
      />
    </View>
  );
}
