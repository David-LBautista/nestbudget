import { Link, Stack } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { SymbolView } from 'expo-symbols';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BottomNavigation } from '@/components/bottom-navigation';
import { BudgetCard } from '@/components/budget-card';
import { IncomeCard } from '@/components/income-card';
import { MonthSelector } from '@/components/month-selector';
import { Avatar } from '@/components/ui/avatar';
import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { ProgressBar } from '@/components/ui/progress-bar';

export default function Index() {
  const insets = useSafeAreaInsets();
  const [selectedMonth, setSelectedMonth] = useState('2027-02-01');

  return (
    <>
      <Stack.Screen
        options={{
          title: 'Inicio del mes',
          headerShadowVisible: false,
          headerStyle: { backgroundColor: '#f4f3f5' },
          headerTitleStyle: { color: '#667085', fontSize: 14, fontWeight: '500' },
        }}
      />
      <View className="flex-1 bg-app-background">
        <ScrollView
          className="flex-1"
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={{ gap: 16, paddingHorizontal: 18, paddingBottom: 20 }}
        >
          <View className="flex-row items-center justify-between">
            <MonthSelector month={selectedMonth} onMonthChange={setSelectedMonth} />
            <View className="flex-row items-center pt-2">
              <Avatar
                initials="D"
                label="David"
                colorClassName="bg-member-david"
                className="z-10"
              />
              <Avatar
                initials="E"
                label="Esposa"
                colorClassName="bg-member-spouse"
                className="-ml-1"
              />
            </View>
          </View>

          <Card className="gap-3 rounded-[28px] bg-summary-background px-5 py-5">
            <AppText className="text-sm text-summary-muted">Les queda este mes</AppText>
            <AppText className="text-[38px] font-bold leading-[42px] tracking-tight text-white">
              $14,700
            </AppText>
            <AppText className="text-sm text-white">
              de $47,950 presupuestados · faltan 10 días
            </AppText>
            <ProgressBar
              value={69.3}
              colorClassName="bg-white"
              trackClassName="bg-white/20"
            />
            <View className="flex-row items-center justify-between pt-0.5">
              <AppText className="text-sm text-white">
                Gastado <AppText className="font-bold">$33,250</AppText>
              </AppText>
              <AppText className="text-sm text-white">
                Sin asignar <AppText className="font-bold">$1,050</AppText>
              </AppText>
            </View>
          </Card>

          <View className="flex-row gap-3">
            <IncomeCard owner="David" amount="$33,000" colorClassName="bg-member-david" />
            <IncomeCard owner="Esposa" amount="$16,000" colorClassName="bg-member-spouse" />
          </View>

          <View className="flex-row items-center justify-between pt-1">
            <AppText className="text-base font-bold text-app-ink">Departamentos</AppText>
            <Link href={{ pathname: '/plan', params: { month: selectedMonth } }} asChild>
              <Pressable accessibilityRole="button" className="rounded-full px-2 py-1">
                <AppText className="text-sm font-semibold text-member-david">Editar plan</AppText>
              </Pressable>
            </Link>
          </View>

          <View className="gap-2.5">
            <BudgetCard
              name="Casa La Perla"
              icon={<SymbolView name={{ ios: 'house', android: 'home', web: 'home' }} size={20} tintColor="#f05a13" />}
              iconClassName="bg-orange-100"
              barClassName="bg-budget-home"
              leftLabel="$21,400 de $33,000"
              amount="$11,600"
              status="restan"
              statusClassName="text-status-good"
              progress={64.8}
            />
            <BudgetCard
              name="Yo en Veracruz"
              icon={<SymbolView name={{ ios: 'briefcase', android: 'work', web: 'work' }} size={19} tintColor="#0e9b8e" />}
              iconClassName="bg-teal-100"
              barClassName="bg-budget-veracruz"
              leftLabel="$6,950 de $7,950"
              amount="$1,000"
              status="cerca del límite"
              statusClassName="text-status-warning"
              progress={87.4}
            />
            <BudgetCard
              name="Ahorro"
              icon={<SymbolView name={{ ios: 'dollarsign.circle', android: 'savings', web: 'savings' }} size={20} tintColor="#7a3cf0" />}
              iconClassName="bg-violet-100"
              barClassName="bg-budget-savings"
              leftLabel="Fondo: $28,000 de $90,000"
              amount="$7,000"
              status="apartado"
              statusClassName="text-status-good"
              progress={31.1}
            />
          </View>
        </ScrollView>

        <View
          style={{ bottom: insets.bottom + 76 }}
          className="absolute right-[18px] h-[60px] w-[60px] items-center justify-center rounded-[22px] bg-summary-background shadow-lg"
        >
          <SymbolView name={{ ios: 'plus', android: 'add', web: 'add' }} size={30} tintColor="#ffffff" />
        </View>
        <BottomNavigation />
      </View>
    </>
  );
}
