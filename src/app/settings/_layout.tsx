import { Stack } from 'expo-router';

export default function SettingsLayout() {
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#f4f4f5' } }}>
      <Stack.Screen name="budget/[id]" />
      <Stack.Screen name="category/[id]" options={{ presentation: 'formSheet' }} />
    </Stack>
  );
}
