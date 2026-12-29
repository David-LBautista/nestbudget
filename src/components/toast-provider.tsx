import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui/app-text';

export type ToastKind = 'success' | 'error' | 'info';
type Toast = { message: string; kind: ToastKind };
type ToastContextValue = { showToast: (message: string, kind?: ToastKind) => void; toast: Toast | null };

const ToastContext = createContext<ToastContextValue | null>(null);

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) throw new Error('useToast debe usarse dentro de ToastProvider.');
  return context;
}

export function ToastHost() {
  const context = useContext(ToastContext);
  if (!context) throw new Error('ToastHost debe usarse dentro de ToastProvider.');
  const insets = useSafeAreaInsets();
  const { toast } = context;
  if (!toast) return null;

  const icon: SymbolViewProps['name'] = toast.kind === 'error'
    ? { ios: 'xmark.circle.fill', android: 'error', web: 'error' }
    : toast.kind === 'info'
      ? { ios: 'info.circle.fill', android: 'info', web: 'info' }
      : { ios: 'checkmark.circle.fill', android: 'check_circle', web: 'check_circle' };
  const iconColor = toast.kind === 'error' ? '#fca5a5' : toast.kind === 'info' ? '#93c5fd' : '#86efac';

  return (
    <View pointerEvents="none" accessibilityRole={toast.kind === 'error' ? 'alert' : 'text'} accessibilityLiveRegion={toast.kind === 'error' ? 'assertive' : 'polite'} style={{ top: insets.top + 8 }} className="absolute left-4 right-4 z-50 items-center">
      <View className="max-w-full flex-row items-center gap-2.5 rounded-2xl bg-summary-background px-4 py-3 shadow-lg">
        <SymbolView name={icon} size={19} tintColor={iconColor} />
        <AppText numberOfLines={3} className="shrink text-sm font-medium text-white">{toast.message}</AppText>
      </View>
    </View>
  );
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<Toast | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((message: string, kind: ToastKind = 'success') => {
    if (timer.current) clearTimeout(timer.current);
    setToast({ message, kind });
    timer.current = setTimeout(() => {
      setToast(null);
      timer.current = null;
    }, kind === 'error' ? 4200 : 2600);
  }, []);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  return (
    <ToastContext.Provider value={{ showToast, toast }}>
      <View className="flex-1">
        {children}
        <ToastHost />
      </View>
    </ToastContext.Provider>
  );
}
