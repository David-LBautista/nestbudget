import { View } from 'react-native';

import { AppText } from '@/components/ui/app-text';

type AvatarProps = {
  initials: string;
  label: string;
  colorClassName: string;
  color?: string;
  className?: string;
};

export function Avatar({ initials, label, colorClassName, color, className = '' }: AvatarProps) {
  return (
    <View
      accessibilityLabel={label}
      className={`h-9 w-9 items-center justify-center rounded-full ${colorClassName} ${className}`}
      style={color ? { backgroundColor: color } : undefined}
    >
      <AppText className="text-sm font-semibold text-white">{initials}</AppText>
    </View>
  );
}
