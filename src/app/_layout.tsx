import '@/global.css';
import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold } from '@expo-google-fonts/inter';
import { Montserrat_700Bold } from '@expo-google-fonts/montserrat';
import { useFonts } from 'expo-font';
import { router, Stack, useSegments } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';

import { BiometricGate } from '@/components/biometric-gate';
import { MonthProvider } from '@/components/month-provider';
import { ToastProvider } from '@/components/toast-provider';
import { supabase } from '@/lib/supabase';

type AuthState = 'checking' | 'signed-in' | 'signed-out';

export default function RootLayout() {
  const [loaded] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    Montserrat_700Bold,
  });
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
    <KeyboardProvider>
      <GestureHandlerRootView style={{ flex: 1 }}>
        <KeyboardAvoidingView
          className="flex-1"
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          enabled
        >
        {authState === 'signed-in' ? (
          <BiometricGate>
            <MonthProvider>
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
            </MonthProvider>
          </BiometricGate>
        ) : (
          <MonthProvider>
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
          </MonthProvider>
        )}
        </KeyboardAvoidingView>
      </GestureHandlerRootView>
    </KeyboardProvider>
  );
}
