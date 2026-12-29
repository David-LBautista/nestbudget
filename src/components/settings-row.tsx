import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { SymbolView } from 'expo-symbols';

import { AppText } from '@/components/ui/app-text';

type SettingsRowProps = {
  label: string;
  value?: string;
  dotColor?: string;
  tag?: string;
  right?: ReactNode;
  onPress?: () => void;
  last?: boolean;
  expanded?: boolean;
  showChevron?: boolean;
};

export function SettingsRow({ label, value, dotColor, tag, right, onPress, last, expanded, showChevron }: SettingsRowProps) {
  const showArrow = showChevron ?? Boolean(onPress);
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      className={`min-h-[52px] flex-row items-center gap-2.5 ${last ? '' : 'border-b border-app-divider'} active:opacity-60`}
    >
      {dotColor && <View className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: dotColor }} />}
      <AppText className="min-w-0 flex-1 text-[15px] font-medium text-app-ink" numberOfLines={1}>{label}</AppText>
      {tag && <View className="rounded-full bg-app-background px-2 py-1"><AppText className="text-xs font-medium text-app-muted">{tag}</AppText></View>}
      {value && <AppText className="text-sm text-app-muted">{value}</AppText>}
      {right}
      {showArrow && <SymbolView name={{ ios: expanded ? 'chevron.down' : 'chevron.right', android: expanded ? 'expand_more' : 'chevron_right', web: expanded ? 'expand_more' : 'chevron_right' }} size={18} tintColor="#a1a1aa" />}
    </Pressable>
  );
}

export function SettingsGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View className="gap-2">
      <AppText className="ml-1 text-xs font-semibold uppercase tracking-wide text-app-muted">{title}</AppText>
      <View className="rounded-[18px] bg-app-surface px-4">{children}</View>
    </View>
  );
}
