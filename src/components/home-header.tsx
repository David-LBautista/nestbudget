import { View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Avatar } from '@/components/ui/avatar';
import { MonthSelector } from '@/components/month-selector';

type HomeMember = { user_id: string; display_name: string; color: string };

type HomeHeaderProps = {
  name?: string;
  members: HomeMember[];
  month: string;
  onMonthChange: (month: string) => void;
  dailyBudget?: number;
};

function capitalize(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function greeting(date: Date) {
  if (date.getHours() < 12) return 'Buenos días';
  if (date.getHours() < 19) return 'Buenas tardes';
  return 'Buenas noches';
}

export function HomeHeader({ name, members, month, onMonthChange, dailyBudget }: HomeHeaderProps) {
  const now = new Date();
  const dateLabel = capitalize(new Intl.DateTimeFormat('es-MX', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(now).replace(',', ''));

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

      <MonthSelector month={month} onMonthChange={onMonthChange} dailyBudget={dailyBudget} />
    </View>
  );
}
