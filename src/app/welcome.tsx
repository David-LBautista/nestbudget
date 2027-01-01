import { Stack, router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useToast } from '@/components/toast-provider';
import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { friendlyError } from '@/lib/household';
import { supabase } from '@/lib/supabase';

export default function WelcomeScreen() {
  const insets = useSafeAreaInsets();
  const { showToast } = useToast();
  const [mode, setMode] = useState<'create' | 'join'>('create');
  const [householdName, setHouseholdName] = useState('Nuestro hogar');
  const [displayName, setDisplayName] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [color, setColor] = useState('#2563EB');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit() {
    if (busy) return;
    if (!displayName.trim()) showToast('Escribe tu nombre para el hogar.', 'error');
    if (!displayName.trim()) { setError('Escribe el nombre que verán en el hogar.'); return; }
    setBusy(true); setError('');
    const result = mode === 'create'
      ? await supabase.rpc('create_household', { p_name: householdName.trim() || 'Nuestro hogar', p_display_name: displayName.trim(), p_color: color })
      : await supabase.rpc('join_household', { p_code: inviteCode.trim().toUpperCase(), p_display_name: displayName.trim(), p_color: color });
    if (result.error) { setBusy(false); const message = friendlyError(result.error); setError(message); showToast(message, 'error'); return; }
    if (mode === 'create') {
      const { error: goalError } = await supabase.from('budgets').update({ goal_amount: 90000 }).eq('household_id', result.data).eq('is_savings', true);
      if (goalError) { setBusy(false); const message = `El hogar se creó, pero no se pudo guardar la meta del fondo: ${goalError.message}`; setError(message); showToast(message, 'error'); return; }
    }
    setBusy(false);
    showToast(mode === 'create' ? 'Hogar creado' : 'Te uniste al hogar');
    router.replace('/');
  }

  return <><Stack.Screen options={{ title: 'Configurar hogar', headerBackVisible: false }} /><View className="flex-1 bg-app-background"><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', paddingHorizontal: 18, paddingTop: Math.max(insets.top, 16) + 24, paddingBottom: Math.max(insets.bottom, 24) }}><Card className="gap-4 rounded-3xl bg-app-surface p-5"><AppText className="text-xl font-bold text-app-ink">Tu presupuesto compartido</AppText><AppText className="text-sm leading-5 text-app-muted">Crea un hogar para empezar o únete al hogar que ya configuró tu pareja.</AppText><View className="flex-row rounded-2xl bg-app-background p-1"><Pressable onPress={() => { setMode('create'); setError(''); }} className={`flex-1 items-center rounded-xl py-2.5 ${mode === 'create' ? 'bg-app-surface' : ''}`}><AppText className={`text-sm ${mode === 'create' ? 'font-semibold text-app-ink' : 'text-app-muted'}`}>Crear hogar</AppText></Pressable><Pressable onPress={() => { setMode('join'); setError(''); }} className={`flex-1 items-center rounded-xl py-2.5 ${mode === 'join' ? 'bg-app-surface' : ''}`}><AppText className={`text-sm ${mode === 'join' ? 'font-semibold text-app-ink' : 'text-app-muted'}`}>Unirme</AppText></Pressable></View>{mode === 'create' ? <View className="gap-2"><AppText className="text-xs font-medium text-app-ink">Nombre del hogar</AppText><TextInput accessibilityLabel="Nombre del hogar" className="rounded-xl border border-app-divider px-4 py-3 text-sm text-app-ink" onChangeText={setHouseholdName} value={householdName} /></View> : <View className="gap-2"><AppText className="text-xs font-medium text-app-ink">Código de invitación</AppText><TextInput accessibilityLabel="Código de invitación" autoCapitalize="characters" className="rounded-xl border border-app-divider px-4 py-3 text-sm text-app-ink" onChangeText={setInviteCode} placeholder="ABC123" value={inviteCode} /></View>}<View className="gap-2"><AppText className="text-xs font-medium text-app-ink">Tu nombre</AppText><TextInput accessibilityLabel="Tu nombre" className="rounded-xl border border-app-divider px-4 py-3 text-sm text-app-ink" onChangeText={setDisplayName} placeholder="David" value={displayName} /></View><View className="flex-row gap-3"><Pressable accessibilityLabel="Azul" onPress={() => setColor('#2563EB')} className={`h-10 w-10 rounded-full bg-member-david ${color === '#2563EB' ? 'border-2 border-app-ink' : ''}`} /><Pressable accessibilityLabel="Rosa" onPress={() => setColor('#DB2777')} className={`h-10 w-10 rounded-full bg-member-spouse ${color === '#DB2777' ? 'border-2 border-app-ink' : ''}`} /></View>{error ? <AppText accessibilityRole="alert" className="text-sm text-status-over">{error}</AppText> : null}<Pressable disabled={busy} onPress={() => void submit()} className="items-center rounded-xl bg-summary-background px-4 py-3.5"><AppText className="text-sm font-semibold text-white">{busy ? 'Guardando…' : mode === 'create' ? 'Crear hogar' : 'Unirme al hogar'}</AppText></Pressable></Card></ScrollView></View></>;
}
