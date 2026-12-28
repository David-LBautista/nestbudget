import { useState } from 'react';
import { View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { IconButton } from '@/components/ui/icon-button';

export function MonthSelector() {
  const [offset, setOffset] = useState(0);
  const date = new Date(2027, 1 + offset, 1);
  const monthLabel = new Intl.DateTimeFormat('es-MX', {
    month: 'long',
    year: 'numeric',
  }).format(date);

  return (
    <View className="mt-2 flex-row items-center gap-1">
      <IconButton
        label="Mes anterior"
        symbol={{ ios: 'chevron.left', android: 'chevron_left', web: 'chevron_left' }}
        onPress={() => setOffset((current) => current - 1)}
      />
      <AppText className="min-w-40 text-center text-xl font-bold text-app-ink">
        {monthLabel.charAt(0).toUpperCase() + monthLabel.slice(1)}
      </AppText>
      <IconButton
        label="Mes siguiente"
        symbol={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }}
        onPress={() => setOffset((current) => current + 1)}
      />
    </View>
  );
}
