import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState, Image, Pressable, View } from 'react-native';
import * as LocalAuthentication from 'expo-local-authentication';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import { AppText } from '@/components/ui/app-text';

const LOCK_AFTER_MS = 60_000;
let skipNextLock = false;

export function setSkipNextLock(value: boolean) {
  skipNextLock = value;
}

export function BiometricGate({ children }: { children: ReactNode }) {
  const [locked, setLocked] = useState(() => !skipNextLock);
  const busy = useRef(false);
  const leftAt = useRef<number | null>(null);
  const boltScale = useSharedValue(1);
  const overlayOpacity = useSharedValue(1);

  const boltStyle = useAnimatedStyle(() => ({
    transform: [{ scale: boltScale.get() }],
  }));
  const overlayStyle = useAnimatedStyle(() => ({
    opacity: overlayOpacity.get(),
  }));

  const unlockSuccess = useCallback(() => {
    boltScale.set(withTiming(8, { duration: 420 }));
    overlayOpacity.set(withDelay(260, withTiming(0, { duration: 220 })));
    setTimeout(() => setLocked(false), 500);
  }, [boltScale, overlayOpacity]);

  const unlock = useCallback(async () => {
    if (busy.current) return;

    busy.current = true;
    try {
      const level = await LocalAuthentication.getEnrolledLevelAsync();
      if (level === LocalAuthentication.SecurityLevel.NONE) {
        setLocked(false);
        return;
      }

      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Desbloquea tu presupuesto',
        cancelLabel: 'Cancelar',
      });
      if (result.success) unlockSuccess();
      else setLocked(true);
    } catch {
      setLocked(true);
    } finally {
      busy.current = false;
    }
  }, [unlockSuccess]);

  useEffect(() => {
    const shouldSkip = skipNextLock;
    skipNextLock = false;
    if (shouldSkip) return;

    const timer = setTimeout(() => {
      void unlock();
    }, 0);
    return () => clearTimeout(timer);
  }, [unlock]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background' || state === 'inactive') {
        leftAt.current = Date.now();
        return;
      }

      if (state === 'active' && leftAt.current !== null) {
        const awayFor = Date.now() - leftAt.current;
        leftAt.current = null;
        if (awayFor >= LOCK_AFTER_MS) {
          boltScale.set(1);
          overlayOpacity.set(1);
          setLocked(true);
          void unlock();
        }
      }
    });

    return () => subscription.remove();
  }, [boltScale, overlayOpacity, unlock]);

  return (
    <View className="flex-1">
      {children}
      {locked && (
        <Animated.View accessibilityViewIsModal style={[overlayStyle]} className="absolute inset-0 items-center justify-center bg-black px-6">
          <Animated.View style={boltStyle}>
            <Image source={require('@/public/1.png')} resizeMode="contain" style={{ width: 260, height: 260 }} />
          </Animated.View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Entrar con huella"
            className="absolute bottom-16 rounded-xl bg-white px-6 py-3.5"
            onPress={() => void unlock()}
          >
            <AppText className="text-sm font-semibold text-black">Entrar con huella</AppText>
          </Pressable>
        </Animated.View>
      )}
    </View>
  );
}
