import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { IconButton } from '@/components/ui/icon-button';
import { getMonthLabel, shiftMonth } from '@/lib/month';

type MonthSelectorProps = {
  month: string;
  onMonthChange: (month: string) => void;
  onBack?: () => void;
  remaining?: number;
};

type MonthInfo = {
  status: string;
  chipLabel: string;
  color: string;
  totalDays: number;
  daysLeft: number | null;
  monthName: string;
};

function getMonthInfo(month: string, today = new Date()): MonthInfo {
  const [year, monthNumber] = month.split('-').map(Number);
  const start = new Date(year, monthNumber - 1, 1);
  const end = new Date(year, monthNumber, 0);
  const totalDays = end.getDate();
  const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const monthName = new Intl.DateTimeFormat('es-MX', { month: 'long' }).format(start);

  if (todayStart < start) {
    const days = Math.round((start.getTime() - todayStart.getTime()) / 86_400_000);
    const status = days === 1 ? 'Empieza mañana' : `Empieza en ${days} días`;
    return { status, chipLabel: status, color: '#16A34A', totalDays, daysLeft: null, monthName };
  }

  if (todayStart > end) {
    return { status: 'Mes cerrado', chipLabel: 'Mes cerrado', color: '#71717A', totalDays, daysLeft: null, monthName };
  }

  const day = todayStart.getDate();
  const daysLeft = totalDays - day + 1;
  const daysAfterToday = totalDays - day;
  const status = `Día ${day} de ${totalDays} · faltan ${daysAfterToday} días`;
  return {
    status,
    chipLabel: `Día ${day} de ${totalDays}`,
    color: '#16A34A',
    totalDays,
    daysLeft,
    monthName,
  };
}

function formatSuggestedDailyAmount(amount: number) {
  return `$${Math.round(amount).toLocaleString('es-MX')}`;
}

export function MonthSelector({ month, onMonthChange, onBack, remaining }: MonthSelectorProps) {
  const [infoOpen, setInfoOpen] = useState(false);
  const label = getMonthLabel(month);
  const info = getMonthInfo(month);
  const suggestedPerDay = info.daysLeft && remaining !== undefined && remaining > 0
    ? remaining / info.daysLeft
    : null;

  return (
    <View className="gap-2">
      <View className="flex-row items-center gap-1.5">
        {onBack && <IconButton label="Volver" symbol={{ ios: 'arrow.left', android: 'arrow_back', web: 'arrow_back' }} onPress={onBack} className="h-8 w-8 items-center justify-center rounded-full active:bg-app-divider" />}
        <View className="h-11 min-w-0 flex-1 flex-row items-center rounded-full bg-app-surface px-1">
          <IconButton
            label="Mes anterior"
            symbol={{ ios: 'chevron.left', android: 'chevron_left', web: 'chevron_left' }}
            onPress={() => onMonthChange(shiftMonth(month, -1))}
          />
          <AppText className="min-w-0 flex-1 text-center text-sm font-semibold text-app-ink" numberOfLines={1}>{label}</AppText>
          <IconButton
            label="Mes siguiente"
            symbol={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }}
            onPress={() => onMonthChange(shiftMonth(month, 1))}
          />
        </View>
        <Pressable
          onPress={() => setInfoOpen((open) => !open)}
          accessibilityRole="button"
          accessibilityLabel={`${infoOpen ? 'Cerrar' : 'Abrir'} información del mes: ${info.chipLabel}`}
          accessibilityState={{ expanded: infoOpen }}
          className={`max-w-[144px] shrink flex-row items-center gap-1.5 rounded-full px-2.5 py-2 ${infoOpen ? 'bg-summary-background' : 'bg-app-surface'}`}
        >
          <View className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: info.color }} />
          <AppText className={`shrink text-[11px] font-medium ${infoOpen ? 'text-white' : 'text-app-ink'}`} numberOfLines={1}>{info.chipLabel}</AppText>
          <AppText className={`text-sm font-semibold ${infoOpen ? 'text-white' : 'text-app-muted'}`}>ⓘ</AppText>
        </Pressable>
      </View>

      {infoOpen && (
        <View className="gap-1 rounded-2xl bg-app-surface p-4">
          <AppText className="text-base font-bold text-app-ink">{label}</AppText>
          <AppText className="text-sm text-app-muted">Del 1 al {info.totalDays} de {info.monthName} · {info.totalDays} días</AppText>
          <View className="flex-row items-center gap-2">
            <View className="h-2 w-2 rounded-full" style={{ backgroundColor: info.color }} />
            <AppText className="text-sm text-app-muted">{info.status}</AppText>
          </View>
          {suggestedPerDay !== null && (
            <>
              <View className="my-2 h-px bg-app-divider" />
              <AppText className="text-sm text-app-muted">
                Pueden gastar <AppText className="font-bold text-app-ink">~{formatSuggestedDailyAmount(suggestedPerDay)} al día</AppText>
              </AppText>
            </>
          )}
        </View>
      )}
    </View>
  );
}
