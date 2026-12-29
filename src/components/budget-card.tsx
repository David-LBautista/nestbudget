import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { ProgressBar } from '@/components/ui/progress-bar';
import { Link } from 'expo-router';

type BudgetCardProps = {
  name: string;
  icon: ReactNode;
  iconClassName: string;
  iconBackgroundColor?: string;
  barClassName: string;
  barColor?: string;
  leftLabel: string;
  amount: string;
  status: string;
  statusClassName: string;
  progress: number;
  href?: string;
};

export function BudgetCard({
  name,
  icon,
  iconClassName,
  iconBackgroundColor,
  barClassName,
  barColor,
  leftLabel,
  amount,
  status,
  statusClassName,
  progress,
  href,
}: BudgetCardProps) {
  const content = (
    <Card className="gap-3 rounded-3xl bg-app-surface p-3.5">
      <View className="flex-row items-center gap-3">
        <View className={`h-10 w-10 items-center justify-center rounded-2xl ${iconClassName}`} style={iconBackgroundColor ? { backgroundColor: iconBackgroundColor } : undefined}>
          {icon}
        </View>
        <View className="min-w-0 flex-1">
          <AppText className="text-base font-semibold text-app-ink">{name}</AppText>
          <AppText className="mt-0.5 text-sm text-app-muted">{leftLabel}</AppText>
        </View>
        <View className="items-end">
          <AppText className="text-base font-bold tabular-nums text-app-ink">{amount}</AppText>
          <AppText className={`mt-0.5 text-xs ${statusClassName}`}>{status}</AppText>
        </View>
      </View>
      <ProgressBar value={progress} colorClassName={barClassName} color={barColor} />
    </Card>
  );

  return href ? (
    <Link href={href as never} asChild>
      <Pressable accessibilityRole="button">{content}</Pressable>
    </Link>
  ) : content;
}
