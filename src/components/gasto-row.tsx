import type { ReactNode } from 'react';
import { View } from 'react-native';
import Swipeable from 'react-native-gesture-handler/ReanimatedSwipeable';
import Animated, { FadeInDown, FadeOut, LinearTransition } from 'react-native-reanimated';

import { AppText } from '@/components/ui/app-text';

type GastoRowProps = {
  index: number;
  onDelete: () => void;
  children: ReactNode;
};

export function GastoRow({ index, onDelete, children }: GastoRowProps) {
  return (
    <Animated.View
      entering={FadeInDown.delay(Math.min(index, 8) * 55).springify()}
      exiting={FadeOut.duration(180)}
      layout={LinearTransition}
    >
      <Swipeable
        friction={1.5}
        rightThreshold={80}
        renderRightActions={() => (
          <View className="w-28 items-center justify-center rounded-r-3xl bg-status-over">
            <AppText className="text-sm font-semibold text-white">Eliminar</AppText>
          </View>
        )}
        onSwipeableOpen={(direction) => {
          if (direction === 'right') onDelete();
        }}
      >
        {children}
      </Swipeable>
    </Animated.View>
  );
}
