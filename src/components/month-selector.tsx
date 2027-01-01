import { useState } from 'react';
import { Modal, Pressable, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { IconButton } from '@/components/ui/icon-button';
import { getMonthLabel, shiftMonth } from '@/lib/month';
import { formatCurrency } from '@/lib/household';

type MonthSelectorProps = {
  month: string;
  onMonthChange: (month: string) => void;
  onBack?: () => void;
  dailyBudget?: number;
};

export function MonthSelector({ month, onMonthChange, onBack, dailyBudget }: MonthSelectorProps) {
  const [infoOpen, setInfoOpen] = useState(false);
  const [year, monthNumber] = month.split('-').map(Number);
  const daysInMonth = new Date(year, monthNumber, 0).getDate();
  const now = new Date();
  const selectedDate = new Date(year, monthNumber - 1, 1);
  const sameMonth = now.getFullYear() === selectedDate.getFullYear() && now.getMonth() === selectedDate.getMonth();
  const daysLeft = sameMonth ? daysInMonth - now.getDate() : null;
  const monthStatus = daysLeft === 0
    ? 'Último día del mes'
    : daysLeft === null
      ? 'Selecciona el mes actual para ver los días restantes'
      : `Faltan ${daysLeft} días`;

  return (
    <>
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
        <Pressable accessibilityRole="button" accessibilityLabel="Información del mes" onPress={() => setInfoOpen(true)} className="h-9 w-9 items-center justify-center rounded-full bg-app-surface">
          <AppText className="text-sm font-bold text-app-muted">ⓘ</AppText>
        </Pressable>
      </View>
      <Modal transparent visible={infoOpen} animationType="fade" onRequestClose={() => setInfoOpen(false)}>
        <Pressable onPress={() => setInfoOpen(false)} className="flex-1 items-center justify-center bg-black/40 px-6">
          <Pressable onPress={(event) => event.stopPropagation()} className="w-full gap-3 rounded-3xl bg-app-surface p-5">
            <AppText className="text-lg font-bold text-app-ink">{getMonthLabel(month)}</AppText>
            <AppText className="text-sm text-app-muted">{daysInMonth} días en el mes.</AppText>
            <AppText className="text-sm text-app-muted">{monthStatus}</AppText>
            {dailyBudget !== undefined && daysLeft !== null && daysLeft > 0 && <AppText className="text-sm text-app-muted">Pueden gastar ~{formatCurrency(dailyBudget)} al día.</AppText>}
            <Pressable onPress={() => setInfoOpen(false)} className="mt-1 items-center rounded-xl bg-summary-background py-3"><AppText className="text-sm font-semibold text-white">Entendido</AppText></Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}
