import { View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { IconButton } from '@/components/ui/icon-button';
import { getMonthLabel, shiftMonth } from '@/lib/month';

type MonthSelectorProps = {
  month: string;
  onMonthChange: (month: string) => void;
  onBack?: () => void;
};

export function MonthSelector({ month, onMonthChange, onBack }: MonthSelectorProps) {
  return (
    <View className="flex-row items-center gap-1.5">
      {onBack && <IconButton label="Volver" symbol={{ ios: 'arrow.left', android: 'arrow_back', web: 'arrow_back' }} onPress={onBack} className="h-8 w-8 items-center justify-center rounded-full active:bg-app-divider" />}
      <View className="h-11 min-w-0 flex-1 flex-row items-center rounded-full bg-app-surface px-1">
        <IconButton
          label="Mes anterior"
          symbol={{ ios: 'chevron.left', android: 'chevron_left', web: 'chevron_left' }}
          onPress={() => onMonthChange(shiftMonth(month, -1))}
        />
        <AppText className="min-w-0 flex-1 text-center text-base font-semibold text-app-ink" numberOfLines={1}>{getMonthLabel(month)}</AppText>
        <IconButton
          label="Mes siguiente"
          symbol={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }}
          onPress={() => onMonthChange(shiftMonth(month, 1))}
        />
      </View>
    </View>
  );
}
