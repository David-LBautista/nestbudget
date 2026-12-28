import { View } from 'react-native';
import { SymbolView } from 'expo-symbols';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui/app-text';

const items = [
  {
    label: 'Inicio',
    symbol: { ios: 'house.fill', android: 'home', web: 'home' },
    active: true,
  },
  {
    label: 'Gastos',
    symbol: { ios: 'list.bullet', android: 'receipt_long', web: 'receipt_long' },
    active: false,
  },
  {
    label: 'Ingresos',
    symbol: { ios: 'creditcard', android: 'payments', web: 'payments' },
    active: false,
  },
  {
    label: 'Ajustes',
    symbol: { ios: 'slider.horizontal.3', android: 'tune', web: 'tune' },
    active: false,
  },
] as const;

export function BottomNavigation() {
  return (
    <SafeAreaView edges={['bottom']} className="border-t border-app-divider bg-app-surface">
      <View className="flex-row px-2 pb-1 pt-2">
        {items.map((item) => (
          <View key={item.label} className="h-14 flex-1 items-center justify-center gap-0.5">
            <SymbolView
              name={item.symbol}
              size={22}
              tintColor={item.active ? '#111318' : '#667085'}
            />
            <AppText
              className={`text-xs ${item.active ? 'font-semibold text-app-ink' : 'text-app-muted'}`}
            >
              {item.label}
            </AppText>
          </View>
        ))}
      </View>
    </SafeAreaView>
  );
}
