import { Link, router, usePathname } from 'expo-router';
import { Pressable, View } from 'react-native';
import { SymbolView } from 'expo-symbols';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui/app-text';

const items = [
  {
    label: 'Inicio',
    symbol: { ios: 'house.fill', android: 'home', web: 'home' },
    href: '/',
  },
  {
    label: 'Gastos',
    symbol: { ios: 'list.bullet', android: 'receipt_long', web: 'receipt_long' },
    href: '/expenses',
  },
  {
    label: 'Ingresos',
    symbol: { ios: 'creditcard', android: 'payments', web: 'payments' },
    href: '/incomes',
  },
  {
    label: 'Ajustes',
    symbol: { ios: 'slider.horizontal.3', android: 'tune', web: 'tune' },
    href: '/settings',
  },
] as const;

export function BottomNavigation() {
  const pathname = usePathname();
  function renderItem(item: (typeof items)[number]) {
    const active = item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);
    return (
      <Link key={item.label} href={item.href as never} asChild>
        <Pressable accessibilityRole="tab" accessibilityState={{ selected: active }} className="h-14 flex-1 items-center justify-center gap-0.5">
          <SymbolView name={item.symbol} size={22} tintColor={active ? '#18181b' : '#52525b'} />
          <AppText className={`text-xs ${active ? 'font-semibold text-app-ink' : 'text-app-muted'}`}>
            {item.label}
          </AppText>
        </Pressable>
      </Link>
    );
  }

  return (
    <SafeAreaView edges={['bottom']} className="border-t border-app-divider bg-app-surface">
      <View className="flex-row px-2 pb-1 pt-2">
        {items.slice(0, 2).map(renderItem)}
        <Pressable accessibilityRole="button" accessibilityLabel="Registrar gasto" onPress={() => router.push('/expenses/new')} className="h-14 flex-1 items-center justify-center">
          <View className="h-[52px] w-[52px] items-center justify-center rounded-[18px] bg-summary-background shadow-lg">
            <SymbolView name={{ ios: 'plus', android: 'add', web: 'add' }} size={28} tintColor="#ffffff" />
          </View>
        </Pressable>
        {items.slice(2).map(renderItem)}
      </View>
    </SafeAreaView>
  );
}
