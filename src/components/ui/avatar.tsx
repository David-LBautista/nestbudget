import { View } from 'react-native';

import { AppText } from '@/components/ui/app-text';

type AvatarProps = {
  initials: string;
  label: string;
  colorClassName: string;
  className?: string;
};

export function Avatar({ initials, label, colorClassName, className = '' }: AvatarProps) {
  return (
    <View
      accessibilityLabel={label}
      className={`h-9 w-9 items-center justify-center rounded-full ${colorClassName} ${className}`}
    >
      <AppText className="text-sm font-semibold text-white">{initials}</AppText>
    </View>
  );
}
