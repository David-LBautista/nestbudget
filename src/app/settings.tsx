import { Stack, router, useFocusEffect } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BottomNavigation } from '@/components/bottom-navigation';
import { Avatar } from '@/components/ui/avatar';
import { SettingsGroup, SettingsRow } from '@/components/settings-row';
import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { formatCurrency, friendlyError, getHouseholdContext } from '@/lib/household';
import { supabase } from '@/lib/supabase';

type Member = { household_id: string; user_id: string; display_name: string; color: string };
type Budget = { id: string; name: string; color: string; archived: boolean; is_savings: boolean; goal_amount: number | null };
type Category = { id: string; budget_id: string; is_recurring: boolean };

const personColors = ['#2563EB', '#DB2777', '#0D9488', '#7C3AED'];

export default function SettingsScreen() {
  const insets = useSafeAreaInsets();
  const [members, setMembers] = useState<Member[]>([]);
  const [currentUserId, setCurrentUserId] = useState('');
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [householdId, setHouseholdId] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [state, setState] = useState<'loading' | 'empty' | 'ready' | 'error'>('loading');
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  const [editor, setEditor] = useState<'profile' | 'goal' | null>(null);
  const [profileName, setProfileName] = useState('');
  const [goalDraft, setGoalDraft] = useState('');
  const [copied, setCopied] = useState(false);

  useFocusEffect(useCallback(() => {
    let active = true;
    if (reload > 0) setError('');
    async function load() {
      setState('loading');
      try {
        const context = await getHouseholdContext();
        if (!context) { if (active) setState('empty'); return; }
        const [membersResult, budgetsResult, categoriesResult, householdResult] = await Promise.all([
          supabase.from('household_members').select('household_id, user_id, display_name, color').eq('household_id', context.householdId),
          supabase.from('budgets').select('id, name, color, archived, is_savings, goal_amount').eq('household_id', context.householdId).order('sort_order'),
          supabase.from('budget_categories').select('id, budget_id, is_recurring').eq('household_id', context.householdId).order('sort_order'),
          supabase.from('households').select('invite_code').eq('id', context.householdId).maybeSingle(),
        ]);
        const failure = [membersResult, budgetsResult, categoriesResult, householdResult].find((result) => result.error);
        if (failure?.error) throw failure.error;
        if (!active) return;
        setMembers(membersResult.data ?? []);
        setCurrentUserId(context.userId);
        setBudgets(budgetsResult.data ?? []);
        setCategories(categoriesResult.data ?? []);
        setHouseholdId(context.householdId);
        setInviteCode(householdResult.data?.invite_code ?? '');
        setState('ready');
      } catch (loadError) {
        if (active) { setError(friendlyError(loadError)); setState('error'); }
      }
    }
    void load();
    return () => { active = false; };
  }, [reload]));

  const currentMember = members.find((member) => member.user_id === currentUserId);
  const savingsBudget = budgets.find((budget) => budget.is_savings);

  async function updateMember(patch: Partial<Pick<Member, 'display_name' | 'color'>>) {
    if (!currentMember) return;
    const { error: updateError } = await supabase.from('household_members').update(patch)
      .eq('household_id', currentMember.household_id).eq('user_id', currentMember.user_id);
    if (updateError) { setError(friendlyError(updateError)); return; }
    setMembers((items) => items.map((member) => member.user_id === currentMember.user_id ? { ...member, ...patch } : member));
  }

  async function saveProfileName(value: string) {
    const name = value.trim();
    if (!currentMember) return;
    if (!name) { setProfileName(currentMember.display_name); return; }
    if (name === currentMember.display_name) return;
    setError('');
    setProfileName(name);
    await updateMember({ display_name: name });
  }

  async function saveGoal(value: string) {
    if (!savingsBudget) return;
    const amount = Number(value.replace(/[$,\s]/g, '').replace(',', '.'));
    if (!Number.isFinite(amount) || amount < 0) { setError('La meta debe ser un monto de cero o mayor.'); return; }
    const { error: updateError } = await supabase.from('budgets').update({ goal_amount: amount })
      .eq('id', savingsBudget.id).eq('household_id', householdId);
    if (updateError) { setError(friendlyError(updateError)); return; }
    setBudgets((items) => items.map((budget) => budget.id === savingsBudget.id ? { ...budget, goal_amount: amount } : budget));
    setGoalDraft(String(amount));
  }

  async function copyInviteCode() {
    if (!inviteCode) return;
    try {
      await Clipboard.setStringAsync(inviteCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch (copyError) { setError(friendlyError(copyError)); }
  }

  async function addBudget() {
    const { data, error: insertError } = await supabase.from('budgets')
      .insert({ household_id: householdId, name: 'Nuevo rubro', color: '#EA580C', sort_order: budgets.length + 1 })
      .select('id').single();
    if (insertError) { setError(friendlyError(insertError)); return; }
    router.push(`/settings/budget/${data.id}` as never);
  }

  async function signOut() {
    const { error: signOutError } = await supabase.auth.signOut();
    if (signOutError) { setError(friendlyError(signOutError)); return; }
    router.replace('/login');
  }

  function openProfile() {
    setProfileName(currentMember?.display_name ?? '');
    setError('');
    setEditor('profile');
  }

  function openGoal() {
    setGoalDraft(String(savingsBudget?.goal_amount ?? 0));
    setError('');
    setEditor('goal');
  }

  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <View className="flex-1 bg-app-background">
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 18, paddingHorizontal: 18, paddingTop: insets.top + 16, paddingBottom: 24 }}>
          <AppText className="text-2xl font-bold text-app-ink">Ajustes</AppText>

          {state === 'loading' && <Card className="items-center gap-3 rounded-3xl bg-app-surface p-8"><ActivityIndicator color="#18181b" /><AppText className="text-sm text-app-muted">Cargando ajustes…</AppText></Card>}
          {state === 'empty' && <Card className="gap-3 rounded-3xl bg-app-surface p-4"><AppText className="font-semibold text-app-ink">Inicia sesión para configurar tu hogar</AppText><Pressable onPress={() => router.push('/login')} className="self-start rounded-xl bg-summary-background px-4 py-3"><AppText className="font-semibold text-white">Iniciar sesión</AppText></Pressable></Card>}
          {state === 'error' && <Card className="gap-3 rounded-3xl bg-app-surface p-4"><AppText className="text-sm text-status-over">{error}</AppText><Pressable onPress={() => setReload((value) => value + 1)}><AppText className="font-semibold text-app-ink">Reintentar</AppText></Pressable></Card>}

          {state === 'ready' && <>
            {currentMember && <SettingsGroup title="Tu perfil">
              <Pressable onPress={openProfile} accessibilityRole="button" className="min-h-[60px] flex-row items-center gap-3 border-b border-app-divider active:opacity-60">
                <Avatar initials={currentMember.display_name.slice(0, 1).toUpperCase()} label={currentMember.display_name} colorClassName="bg-app-muted" color={currentMember.color} />
                <AppText className="min-w-0 flex-1 text-[15px] font-medium text-app-ink" numberOfLines={1}>{currentMember.display_name}</AppText>
                <AppText className="text-sm text-app-muted">Tu color</AppText>
                <View className="h-3 w-3 rounded-full" style={{ backgroundColor: currentMember.color }} />
                <AppText className="text-lg text-app-muted">›</AppText>
              </Pressable>
            </SettingsGroup>}

            <SettingsGroup title="Hogar">
              <View className="min-h-[52px] flex-row items-center gap-2.5 border-b border-app-divider">
                <AppText className="min-w-0 flex-1 text-[15px] font-medium text-app-ink">Código de invitación</AppText>
                <AppText className="text-sm font-semibold tracking-widest text-app-muted">{inviteCode}</AppText>
                <Pressable onPress={() => void copyInviteCode()} className="rounded-full bg-app-background px-3 py-2 active:opacity-60">
                  <AppText className="text-xs font-semibold text-app-ink">{copied ? 'Copiado' : 'Copiar'}</AppText>
                </Pressable>
              </View>
              {savingsBudget && <SettingsRow label="Meta del fondo de ahorro" value={formatCurrency(savingsBudget.goal_amount ?? 0)} onPress={openGoal} last />}
            </SettingsGroup>

            <SettingsGroup title="Rubros">
              {budgets.filter((budget) => !budget.archived).map((budget) => {
                const categoryCount = categories.filter((category) => category.budget_id === budget.id).length;
                return <SettingsRow key={budget.id} label={budget.name} dotColor={budget.color} value={`${categoryCount} ${categoryCount === 1 ? 'concepto' : 'conceptos'}`} onPress={() => router.push(`/settings/budget/${budget.id}` as never)} />;
              })}
              <SettingsRow label="Agregar rubro" value="+" onPress={() => void addBudget()} last />
            </SettingsGroup>

            {budgets.some((budget) => budget.archived) && <SettingsGroup title="Rubros archivados">
              {budgets.filter((budget) => budget.archived).map((budget, index, archived) => <SettingsRow key={budget.id} label={budget.name} dotColor={budget.color} tag="Archivado" onPress={() => router.push(`/settings/budget/${budget.id}` as never)} last={index === archived.length - 1} />)}
            </SettingsGroup>}

            {error ? <AppText accessibilityRole="alert" className="text-sm text-status-over">{error}</AppText> : null}
            <Pressable onPress={() => void signOut()} className="items-center rounded-2xl bg-app-surface px-4 py-4 active:opacity-60"><AppText className="text-sm font-semibold text-status-over">Cerrar sesión</AppText></Pressable>
          </>}
        </ScrollView>
        <BottomNavigation />
      </View>

      <Modal transparent visible={editor !== null} animationType="slide" onRequestClose={() => setEditor(null)}>
        <Pressable onPress={() => setEditor(null)} className="flex-1 justify-end bg-black/40">
          <Pressable onPress={(event) => event.stopPropagation()} className="gap-4 rounded-t-[28px] bg-app-surface px-5 pb-8 pt-5">
            <View className="self-center h-1 w-10 rounded-full bg-app-divider" />
            <View className="flex-row items-center justify-between">
              <AppText className="text-lg font-bold text-app-ink">{editor === 'profile' ? 'Tu perfil' : 'Meta del fondo de ahorro'}</AppText>
              <Pressable accessibilityLabel="Cerrar" onPress={() => setEditor(null)} className="h-9 w-9 items-center justify-center rounded-full bg-app-background"><AppText className="text-lg text-app-ink">×</AppText></Pressable>
            </View>
            {editor === 'profile' ? <>
              <View className="gap-2">
                <AppText className="text-xs font-medium text-app-muted">Nombre</AppText>
                <TextInput accessibilityLabel="Tu nombre" value={profileName} onChangeText={setProfileName} onEndEditing={(event) => void saveProfileName(event.nativeEvent.text)} returnKeyType="done" className="rounded-xl border border-app-divider bg-white px-4 py-3 text-base text-app-ink" />
              </View>
              <View className="gap-2">
                <AppText className="text-xs font-medium text-app-muted">Tu color</AppText>
                <View className="flex-row gap-3">{personColors.map((color) => <Pressable key={color} accessibilityRole="radio" accessibilityState={{ selected: currentMember?.color.toUpperCase() === color }} accessibilityLabel={`Color ${color}`} onPress={() => void updateMember({ color })} className={`h-9 w-9 rounded-full ${currentMember?.color.toUpperCase() === color ? 'border-[3px] border-app-ink' : ''}`} style={{ backgroundColor: color }} />)}</View>
              </View>
            </> : <View className="gap-2">
              <AppText className="text-xs font-medium text-app-muted">Meta</AppText>
              <TextInput accessibilityLabel="Meta del fondo de ahorro" value={goalDraft} onChangeText={setGoalDraft} onEndEditing={(event) => void saveGoal(event.nativeEvent.text)} keyboardType="decimal-pad" returnKeyType="done" className="rounded-xl border border-app-divider bg-white px-4 py-3 text-xl font-semibold text-app-ink" />
              <AppText className="text-xs text-app-muted">Se guarda al terminar de editar.</AppText>
            </View>}
            {error ? <AppText accessibilityRole="alert" className="text-sm text-status-over">{error}</AppText> : null}
            <Pressable onPress={() => setEditor(null)} className="items-center rounded-xl bg-summary-background py-3"><AppText className="text-sm font-semibold text-white">Listo</AppText></Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}
