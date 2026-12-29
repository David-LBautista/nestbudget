import { Pressable, View } from 'react-native';
import { SymbolView } from 'expo-symbols';

import { AppText } from '@/components/ui/app-text';

export type StartMonthStep = {
  label: string;
  done: boolean;
  cta: string;
  onPress: () => void;
};

type StartMonthCardProps = {
  monthName: string;
  steps: StartMonthStep[];
};

export function StartMonthCard({ monthName, steps }: StartMonthCardProps) {
  const doneCount = steps.filter((step) => step.done).length;
  const currentIndex = steps.findIndex((step) => !step.done);
  const currentStep = steps[currentIndex];

  return (
    <View className="gap-3 rounded-3xl bg-summary-background p-5">
      <View className="flex-row items-center justify-between">
        <AppText className="text-xl font-bold text-white">Arranca {monthName}</AppText>
        <AppText className="text-sm font-medium text-summary-muted">{doneCount} de {steps.length}</AppText>
      </View>

      <View className="h-2 overflow-hidden rounded-full bg-[#3f3f46]">
        <View className="h-full rounded-full bg-white" style={{ width: `${steps.length ? doneCount / steps.length * 100 : 0}%` }} />
      </View>

      <View className="gap-0.5">
        {steps.map((step, index) => {
          const active = index === currentIndex;
          return (
            <Pressable
              key={step.label}
              accessibilityRole="button"
              accessibilityState={{ disabled: !active, checked: step.done }}
              disabled={!active}
              onPress={step.onPress}
              className="min-h-11 flex-row items-center gap-3 rounded-xl"
            >
              <View className={`h-[26px] w-[26px] items-center justify-center rounded-full border ${step.done ? 'border-[#4ade80] bg-[#4ade80]' : active ? 'border-white bg-white' : 'border-[#52525b]'}`}>
                {step.done
                  ? <SymbolView name={{ ios: 'checkmark', android: 'check', web: 'check' }} size={15} tintColor="#18181b" />
                  : <AppText className={`text-xs font-bold ${active ? 'text-app-ink' : 'text-[#a1a1aa]'}`}>{index + 1}</AppText>}
              </View>
              <AppText className={`min-w-0 flex-1 text-sm ${active ? 'font-semibold text-white' : step.done ? 'text-summary-muted' : 'text-[#71717a]'}`}>
                {step.label}
              </AppText>
              {active && <SymbolView name={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }} size={18} tintColor="#ffffff" />}
            </Pressable>
          );
        })}
      </View>

      {currentStep && (
        <Pressable onPress={currentStep.onPress} className="mt-1 h-[50px] items-center justify-center rounded-2xl bg-white">
          <AppText className="text-base font-semibold text-app-ink">{currentStep.cta}</AppText>
        </Pressable>
      )}
    </View>
  );
}
