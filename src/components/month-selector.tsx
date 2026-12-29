import { View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { IconButton } from '@/components/ui/icon-button';
import { getMonthLabel, shiftMonth } from '@/lib/month';

type MonthSelectorProps = {
  month: string;
  onMonthChange: (month: string) => void;
};

export function MonthSelector({ month, onMonthChange }: MonthSelectorProps) {
  return (
    <View className="mt-2 flex-row items-center gap-1">
      <IconButton
        label="Mes anterior"
        symbol={{ ios: 'chevron.left', android: 'chevron_left', web: 'chevron_left' }}
        onPress={() => onMonthChange(shiftMonth(month, -1))}
      />
      <AppText className="min-w-40 text-center text-xl font-bold text-app-ink">
        {getMonthLabel(month)}
      </AppText>
      <IconButton
        label="Mes siguiente"
        symbol={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }}
        onPress={() => onMonthChange(shiftMonth(month, 1))}
      />
    </View>
  );
}
