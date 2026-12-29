import '@/global.css';
import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold } from '@expo-google-fonts/inter';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';

import { ToastProvider } from '@/components/toast-provider';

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

  if (!loaded) {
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
