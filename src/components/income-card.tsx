import { View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';

type IncomeCardProps = {
  owner: string;
  amount: string;
  colorClassName: string;
  color?: string;
};

export function IncomeCard({ owner, amount, colorClassName, color }: IncomeCardProps) {
  return (
    <Card className="min-h-16 flex-1 justify-center rounded-3xl bg-app-surface px-4 py-3">
      <View className="flex-row items-center gap-2">
        <View className={`h-2.5 w-2.5 rounded-full ${colorClassName}`} style={color ? { backgroundColor: color } : undefined} />
        <AppText className="text-sm text-app-muted">Ingreso {owner}</AppText>
      </View>
      <AppText className="mt-1 text-lg font-bold leading-6 text-app-ink">{amount}</AppText>
    </Card>
  );
}
