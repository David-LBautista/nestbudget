import '@/global.css';
import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold } from '@expo-google-fonts/inter';
import { useFonts } from 'expo-font';
import { router, Stack, useSegments } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { ToastProvider } from '@/components/toast-provider';
import { supabase } from '@/lib/supabase';

type AuthState = 'checking' | 'signed-in' | 'signed-out';

export default function RootLayout() {
  const [loaded] = useFonts([{
    fontFamily: 'Inter',
    fontDefinitions: [
      { path: Inter_400Regular, weight: 400 },
      { path: Inter_500Medium, weight: 500 },
      { path: Inter_600SemiBold, weight: 600 },
      { path: Inter_700Bold, weight: 700 },
    ],
  }]);
  const [authState, setAuthState] = useState<AuthState>('checking');
  const segments = useSegments();
  const isLoginRoute = segments[0] === 'login';

  useEffect(() => {
    let active = true;
    void supabase.auth.getSession().then(({ data, error }) => {
      if (active) setAuthState(error ? 'signed-out' : data.session ? 'signed-in' : 'signed-out');
    }).catch(() => {
      if (active) setAuthState('signed-out');
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setAuthState(session ? 'signed-in' : 'signed-out');
    });
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (authState === 'signed-out' && !isLoginRoute) router.replace('/login');
    if (authState === 'signed-in' && isLoginRoute) router.replace('/');
  }, [authState, isLoginRoute]);

  if (!loaded || authState === 'checking' || (authState === 'signed-out' && !isLoginRoute) || (authState === 'signed-in' && isLoginRoute)) {
    return (
      <View className="flex-1 items-center justify-center bg-app-background">
        <ActivityIndicator color="#18181b" />
      </View>
    );
  }

  return (
    <ToastProvider>
      <Stack
        screenOptions={{
          headerShadowVisible: false,
          headerStyle: { backgroundColor: '#f4f4f5' },
          headerTintColor: '#18181b',
          headerTitleStyle: { color: '#18181b', fontFamily: 'Inter', fontWeight: '600' },
          contentStyle: { backgroundColor: '#f4f4f5' },
        }}
      />
    </ToastProvider>
  );
}
