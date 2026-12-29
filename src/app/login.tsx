import { Stack, router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import { SymbolView } from 'expo-symbols';

import { useToast } from '@/components/toast-provider';
import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { friendlyError } from '@/lib/household';
import { supabase } from '@/lib/supabase';

export default function LoginScreen() {
  const { showToast } = useToast();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function submit() {
    if (busy) return;
    if (!email.trim() || password.length < 6) { const message = 'Escribe un correo y una contraseña de al menos 6 caracteres.'; setError(message); showToast(message, 'error'); return; }
    setBusy(true); setError(''); setNotice('');
    try {
      const result = mode === 'login'
        ? await supabase.auth.signInWithPassword({ email: email.trim(), password })
        : await supabase.auth.signUp({ email: email.trim(), password });
      if (result.error) throw result.error;
      if (mode === 'signup' && !result.data.session) {
        const message = 'Revisa tu correo para confirmar la cuenta. Después vuelve para iniciar sesión.';
        setNotice(message); showToast(message, 'info'); return;
      }
      const { data: member, error: memberError } = await supabase
        .from('household_members')
        .select('household_id')
        .eq('user_id', result.data.user?.id ?? '')
        .limit(1)
        .maybeSingle();
      if (memberError) throw memberError;
      showToast(mode === 'login' ? 'Sesión iniciada' : 'Cuenta creada');
      router.replace(member ? '/' : '/welcome');
    } catch (submitError) {
      const message = friendlyError(submitError); setError(message); showToast(message, 'error');
    } finally { setBusy(false); }
  }

  return <><Stack.Screen options={{ title: '', headerShown: false }} /><View className="flex-1 bg-app-background"><ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', paddingHorizontal: 24, paddingVertical: 32 }} keyboardShouldPersistTaps="handled"><View className="gap-3"><View className="h-12 w-12 items-center justify-center rounded-2xl bg-summary-background"><SymbolView name={{ ios: 'house.fill', android: 'home', web: 'home' }} size={24} tintColor="#ffffff" /></View><AppText className="text-2xl font-bold text-app-ink">Presupuesto familiar</AppText><AppText className="text-sm text-app-muted">{mode === 'login' ? 'Inicia sesión para ver el mes' : 'Crea tu cuenta para empezar'}</AppText>
    <Card className="mt-3 gap-4 rounded-3xl bg-app-surface p-4"><View className="gap-2"><AppText className="text-xs font-medium text-app-ink">Correo</AppText><TextInput accessibilityLabel="Correo" autoCapitalize="none" autoComplete="email" className="rounded-xl border border-app-divider bg-white px-4 py-3.5 text-sm text-app-ink" keyboardType="email-address" onChangeText={setEmail} placeholder="tu@correo.com" value={email} /></View><View className="gap-2"><AppText className="text-xs font-medium text-app-ink">Contraseña</AppText><View className="flex-row items-center rounded-xl border border-app-divider bg-white"><TextInput accessibilityLabel="Contraseña" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} className="min-w-0 flex-1 px-4 py-3.5 text-sm text-app-ink" onChangeText={setPassword} onSubmitEditing={() => void submit()} returnKeyType="go" secureTextEntry={!showPassword} value={password} /><Pressable onPress={() => setShowPassword((value) => !value)} className="px-4 py-3"><AppText className="text-xs font-semibold text-app-ink">{showPassword ? 'Ocultar' : 'Mostrar'}</AppText></Pressable></View></View>
    {error ? <AppText accessibilityRole="alert" className="text-xs text-status-over">{error}</AppText> : null}{notice ? <AppText className="text-xs text-status-good">{notice}</AppText> : null}
    <Pressable accessibilityRole="button" disabled={busy} onPress={() => void submit()} className="items-center rounded-xl bg-summary-background px-4 py-3.5 disabled:opacity-60"><AppText className="text-sm font-semibold text-white">{busy ? 'Un momento…' : mode === 'login' ? 'Entrar' : 'Crear cuenta'}</AppText></Pressable>
    <Pressable onPress={() => { setMode((current) => current === 'login' ? 'signup' : 'login'); setError(''); setNotice(''); }} className="items-center py-1"><AppText className="text-xs text-app-muted">{mode === 'login' ? '¿No tienes cuenta? Crear una' : 'Ya tienes cuenta? Iniciar sesión'}</AppText></Pressable></Card>
    {mode === 'login' && <AppText className="mt-2 text-center text-xs leading-5 text-app-muted">¿Olvidaste tu contraseña? Pídele a David que te la restablezca.</AppText>}
  </View></ScrollView></View></>;
}
