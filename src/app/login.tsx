import { Stack, router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, Switch, TextInput, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useToast } from '@/components/toast-provider';
import { setSkipNextLock } from '@/components/biometric-gate';
import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { friendlyError } from '@/lib/household';
import { setRememberMe, supabase } from '@/lib/supabase';

const REMEMBERED_EMAIL_KEY = 'remembered_email';

export default function LoginScreen() {
  const insets = useSafeAreaInsets();
  const { showToast } = useToast();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [rememberMe, setRemember] = useState(true);

  useEffect(() => {
    void AsyncStorage.getItem(REMEMBERED_EMAIL_KEY).then((savedEmail) => {
      if (savedEmail) setEmail(savedEmail);
    });
  }, []);

  async function submit() {
    if (busy) return;
    if (!email.trim() || password.length < 6) { const message = 'Escribe un correo y una contraseña de al menos 6 caracteres.'; setError(message); showToast(message, 'error'); return; }
    setBusy(true); setError('');
    try {
      setRememberMe(rememberMe);
      setSkipNextLock(true);
      const result = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (result.error) {
        setSkipNextLock(false);
        throw result.error;
      }
      if (rememberMe) await AsyncStorage.setItem(REMEMBERED_EMAIL_KEY, email.trim());
      else await AsyncStorage.removeItem(REMEMBERED_EMAIL_KEY);
      const { data: member, error: memberError } = await supabase
        .from('household_members')
        .select('household_id')
        .eq('user_id', result.data.user?.id ?? '')
        .limit(1)
        .maybeSingle();
      if (memberError) throw memberError;
      showToast('Sesión iniciada');
      router.replace(member ? '/' : '/welcome');
    } catch (submitError) {
      const message = friendlyError(submitError); setError(message); showToast(message, 'error');
    } finally { setBusy(false); }
  }

  return <><Stack.Screen options={{ title: '', headerShown: false }} /><View className="flex-1 bg-app-background"><ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', paddingHorizontal: 24, paddingTop: Math.max(insets.top, 16) + 32, paddingBottom: Math.max(insets.bottom, 32) }} keyboardShouldPersistTaps="handled"><View className="gap-3"><View className="items-center"><Image accessibilityLabel="Rayo de Payday" source={require('@/public/logi_icon.png')} contentFit="contain" style={{ width: 112, height: 112, marginBottom: -8 }} /><AppText className="text-[8px] font-bold tracking-[4px] text-app-ink" style={{ fontFamily: 'Montserrat_700Bold', marginTop: -8 }}>MONEY IN SYNC</AppText><AppText className="text-4xl font-bold tracking-tight text-app-ink" style={{ fontFamily: 'Montserrat_700Bold', marginTop: -4 }}>PAYDAY</AppText></View>
    <Card className="mt-3 gap-4 rounded-3xl bg-app-surface p-4"><View className="gap-2"><AppText className="text-xs font-medium text-app-ink">Correo</AppText><TextInput accessibilityLabel="Correo" autoCapitalize="none" autoComplete="email" className="rounded-xl border border-app-divider bg-white px-4 py-3.5 text-sm text-app-ink" keyboardType="email-address" onChangeText={setEmail} placeholder="tu@correo.com" value={email} /></View><View className="gap-2"><AppText className="text-xs font-medium text-app-ink">Contraseña</AppText><View className="flex-row items-center rounded-xl border border-app-divider bg-white"><TextInput accessibilityLabel="Contraseña" autoComplete="current-password" className="min-w-0 flex-1 px-4 py-3.5 text-sm text-app-ink" onChangeText={setPassword} onSubmitEditing={() => void submit()} returnKeyType="go" secureTextEntry={!showPassword} value={password} /><Pressable onPress={() => setShowPassword((value) => !value)} className="px-4 py-3"><AppText className="text-xs font-semibold text-app-ink">{showPassword ? 'Ocultar' : 'Mostrar'}</AppText></Pressable></View></View>
    <View className="flex-row items-center gap-3"><Switch
      accessibilityLabel="Recuérdame"
      onValueChange={setRemember}
      trackColor={{ false: '#d4d4d8', true: '#93c5fd' }}
      value={rememberMe}
    /><Pressable accessibilityRole="button" onPress={() => setRemember((current) => !current)}><AppText className="text-sm text-app-ink">Recuérdame</AppText></Pressable></View>
    {error ? <AppText accessibilityRole="alert" className="text-xs text-status-over">{error}</AppText> : null}
    <Pressable accessibilityRole="button" disabled={busy} onPress={() => void submit()} className="items-center rounded-xl bg-summary-background px-4 py-3.5 disabled:opacity-60"><AppText className="text-sm font-semibold text-white">{busy ? 'Un momento…' : 'Entrar'}</AppText></Pressable>
    </Card>
  </View></ScrollView></View></>;
}
