import { View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { IconButton } from '@/components/ui/icon-button';
import { getMonthLabel, shiftMonth } from '@/lib/month';

type MonthSelectorProps = {
  month: string;
  onMonthChange: (month: string) => void;
  onBack?: () => void;
};

function monthChipLabel(month: string, today: Date) {
  const [year, monthNumber] = month.split('-').map(Number);
  const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const selectedStart = new Date(year, monthNumber - 1, 1);
  const daysUntilStart = Math.round((selectedStart.getTime() - todayStart.getTime()) / 86_400_000);
  if (daysUntilStart > 0) return `Empieza en ${daysUntilStart} días`;
  if (daysUntilStart < 0) return null;
  const daysLeft = new Date(year, monthNumber, 0).getDate() - today.getDate();
  return daysLeft === 0 ? 'Último día' : `Faltan ${daysLeft} días`;
}

export function MonthSelector({ month, onMonthChange, onBack }: MonthSelectorProps) {
  const chipLabel = monthChipLabel(month, new Date());

  return (
    <View className="flex-row items-center gap-2">
      {onBack && <IconButton label="Volver" symbol={{ ios: 'arrow.left', android: 'arrow_back', web: 'arrow_back' }} onPress={onBack} />}
      <View className="h-11 min-w-0 flex-1 flex-row items-center rounded-full bg-app-surface px-1">
        <IconButton
          label="Mes anterior"
          symbol={{ ios: 'chevron.left', android: 'chevron_left', web: 'chevron_left' }}
          onPress={() => onMonthChange(shiftMonth(month, -1))}
        />
        <AppText className="min-w-0 flex-1 text-center text-base font-semibold text-app-ink">{getMonthLabel(month)}</AppText>
        <IconButton
          label="Mes siguiente"
          symbol={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }}
          onPress={() => onMonthChange(shiftMonth(month, 1))}
        />
      </View>
      {chipLabel && (
        <View className="h-8 flex-row items-center gap-1.5 rounded-full bg-app-surface px-3">
          <View className="h-2 w-2 rounded-full bg-status-good-bar" />
          <AppText className="text-xs font-medium text-app-ink">{chipLabel}</AppText>
        </View>
      )}
    </View>
  );
}
