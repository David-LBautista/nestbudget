import type { ReactNode } from 'react';
import { View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { ProgressBar } from '@/components/ui/progress-bar';

type BudgetCardProps = {
  name: string;
  icon: ReactNode;
  iconClassName: string;
  barClassName: string;
  leftLabel: string;
  amount: string;
  status: string;
  statusClassName: string;
  progress: number;
};

export function BudgetCard({
  name,
  icon,
  iconClassName,
  barClassName,
  leftLabel,
  amount,
  status,
  statusClassName,
  progress,
}: BudgetCardProps) {
  return (
    <Card className="gap-3 rounded-3xl bg-app-surface p-3.5">
      <View className="flex-row items-center gap-3">
        <View className={`h-10 w-10 items-center justify-center rounded-2xl ${iconClassName}`}>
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
      <ProgressBar value={progress} colorClassName={barClassName} />
    </Card>
  );
}
