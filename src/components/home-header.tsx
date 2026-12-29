import { View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Avatar } from '@/components/ui/avatar';
import { IconButton } from '@/components/ui/icon-button';
import { getMonthLabel, shiftMonth } from '@/lib/month';

type HomeMember = { user_id: string; display_name: string; color: string };

type HomeHeaderProps = {
  name?: string;
  members: HomeMember[];
  month: string;
  onMonthChange: (month: string) => void;
};

function capitalize(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function greeting(date: Date) {
  if (date.getHours() < 12) return 'Buenos días';
  if (date.getHours() < 19) return 'Buenas tardes';
  return 'Buenas noches';
}

function daysLeftInCurrentMonth(month: string, today: Date) {
  const [year, monthNumber] = month.split('-').map(Number);
  if (year !== today.getFullYear() || monthNumber !== today.getMonth() + 1) return null;
  const lastDay = new Date(year, monthNumber, 0).getDate();
  return lastDay - today.getDate();
}

export function HomeHeader({ name, members, month, onMonthChange }: HomeHeaderProps) {
  const now = new Date();
  const dateLabel = capitalize(new Intl.DateTimeFormat('es-MX', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(now).replace(',', ''));
  const daysLeft = daysLeftInCurrentMonth(month, now);

  return (
    <View className="gap-4 pb-1">
      <View className="flex-row items-center justify-between">
        <View className="min-w-0 flex-1 pr-3">
          <AppText className="text-xl font-bold text-app-ink" numberOfLines={1}>
            {name ? `${greeting(now)}, ${name}` : 'Presupuesto familiar'}
          </AppText>
          <AppText className="mt-0.5 text-sm text-app-muted">{dateLabel}</AppText>
        </View>
        <View className="flex-row items-center">
          {members.slice(0, 2).map((member, index) => (
            <Avatar
              key={member.user_id}
              initials={member.display_name.slice(0, 1).toUpperCase()}
              label={member.display_name}
              colorClassName="bg-app-muted"
              color={member.color}
              className={index ? '-ml-2 border-2 border-app-background' : ''}
            />
          ))}
        </View>
      </View>

      <View className="flex-row items-center justify-between gap-2">
        <View className="h-11 flex-row items-center rounded-full bg-app-surface px-1">
          <IconButton
            label="Mes anterior"
            symbol={{ ios: 'chevron.left', android: 'chevron_left', web: 'chevron_left' }}
            onPress={() => onMonthChange(shiftMonth(month, -1))}
          />
          <AppText className="min-w-[118px] text-center text-base font-semibold text-app-ink">{getMonthLabel(month)}</AppText>
          <IconButton
            label="Mes siguiente"
            symbol={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }}
            onPress={() => onMonthChange(shiftMonth(month, 1))}
          />
        </View>
        {daysLeft !== null && (
          <View className="h-8 flex-row items-center gap-1.5 rounded-full bg-app-surface px-3">
            <View className="h-2 w-2 rounded-full bg-status-good-bar" />
            <AppText className="text-xs font-medium text-app-ink">
              {daysLeft === 0 ? 'Último día' : `Faltan ${daysLeft} días`}
            </AppText>
          </View>
        )}
      </View>
    </View>
  );
}
