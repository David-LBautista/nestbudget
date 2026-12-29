import { Stack, router } from 'expo-router';
import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, TextInput, View, type TextInputEndEditingEvent } from 'react-native';

import { BottomNavigation } from '@/components/bottom-navigation';
import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { friendlyError, getHouseholdContext } from '@/lib/household';
import { supabase } from '@/lib/supabase';

type Member = { household_id: string; user_id: string; display_name: string; color: string };
type Budget = { id: string; name: string; color: string; archived: boolean; is_savings: boolean; goal_amount: number | null };
type Category = { id: string; budget_id: string; household_id: string; name: string; planned_amount: number | string; is_recurring: boolean };
const personColors = ['#2563EB', '#DB2777'];
const departmentColors = ['#EA580C', '#0D9488', '#7C3AED'];
const inputText = (event: TextInputEndEditingEvent) => event.nativeEvent.text;

export default function SettingsScreen() {
  const [members, setMembers] = useState<Member[]>([]);
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [budgetNameDrafts, setBudgetNameDrafts] = useState<Record<string, string>>({});
  const [categories, setCategories] = useState<Category[]>([]);
  const [householdId, setHouseholdId] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [state, setState] = useState<'loading' | 'empty' | 'ready' | 'error'>('loading');
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  const [deleteCategoryId, setDeleteCategoryId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      setState('loading');
      try {
        const context = await getHouseholdContext();
        if (!context) { if (active) setState('empty'); return; }
        const [membersResult, budgetsResult, categoriesResult, householdResult] = await Promise.all([
          supabase.from('household_members').select('household_id, user_id, display_name, color').eq('household_id', context.householdId),
          supabase.from('budgets').select('id, name, color, archived, is_savings, goal_amount').eq('household_id', context.householdId).order('sort_order'),
          supabase.from('budget_categories').select('id, budget_id, household_id, name, planned_amount, is_recurring').eq('household_id', context.householdId).order('sort_order'),
          supabase.from('households').select('invite_code').eq('id', context.householdId).maybeSingle(),
        ]);
        const failure = [membersResult, budgetsResult, categoriesResult, householdResult].find((result) => result.error);
        if (failure?.error) throw failure.error;
        if (!active) return;
        setMembers(membersResult.data ?? []); setBudgets(budgetsResult.data ?? []); setBudgetNameDrafts(Object.fromEntries((budgetsResult.data ?? []).map((budget) => [budget.id, budget.name]))); setCategories(categoriesResult.data ?? []); setHouseholdId(context.householdId); setInviteCode(householdResult.data?.invite_code ?? ''); setState('ready');
      } catch (loadError) { if (active) { setError(friendlyError(loadError)); setState('error'); } }
    }
    void load();
    return () => { active = false; };
  }, [reload]);

  async function updateMember(member: Member, patch: Partial<Pick<Member, 'display_name' | 'color'>>) {
    const { error: updateError } = await supabase.from('household_members').update(patch).eq('household_id', member.household_id).eq('user_id', member.user_id);
    if (updateError) { setError(friendlyError(updateError)); return; }
    setReload((value) => value + 1);
  }

  async function updateBudget(budget: Budget, patch: Partial<Pick<Budget, 'name' | 'color' | 'archived' | 'goal_amount'>>) {
    const { data, error: updateError } = await supabase.from('budgets').update(patch).eq('id', budget.id).eq('household_id', householdId).select('id').maybeSingle();
    if (updateError) { setError(friendlyError(updateError)); return; }
    if (!data) { setError('Supabase no actualizó el rubro. Revisa que tu usuario siga dentro del hogar.'); return; }
    setReload((value) => value + 1);
  }

  async function saveBudgetName(budget: Budget) {
    const name = (budgetNameDrafts[budget.id] ?? budget.name).trim();
    if (!name) { setError('El rubro necesita un nombre.'); return; }
    if (name === budget.name) return;
    setError('');
    await updateBudget(budget, { name });
  }

  async function saveCategory(category: Category, name: string, amount?: string) {
    const patch: { name: string; planned_amount?: number } = { name: name.trim() };
    if (amount !== undefined) {
      const numericAmount = Number(amount.replace(',', '.'));
      if (!Number.isFinite(numericAmount) || numericAmount < 0) { setError('El monto base debe ser cero o mayor.'); return; }
      patch.planned_amount = numericAmount;
    }
    if (!patch.name) { setError('El concepto necesita un nombre.'); return; }
    const { error: updateError } = await supabase.from('budget_categories').update(patch).eq('id', category.id).eq('household_id', householdId);
    if (updateError) { setError(friendlyError(updateError)); return; }
    setReload((value) => value + 1);
  }

  async function deleteCategory(category: Category) {
    const { error: deleteError } = await supabase.from('budget_categories').delete().eq('id', category.id).eq('household_id', householdId);
    if (deleteError) { setError(friendlyError(deleteError)); return; }
    setDeleteCategoryId(null);
    setReload((value) => value + 1);
  }

  async function addBudget() {
    const { error: insertError } = await supabase.from('budgets').insert({ household_id: householdId, name: 'Nuevo rubro', color: '#0D9488', sort_order: budgets.length + 1 });
    if (insertError) { setError(friendlyError(insertError)); return; }
    setReload((value) => value + 1);
  }

  async function toggleCategoryRecurrence(category: Category) {
    const { error: updateError } = await supabase.from('budget_categories').update({ is_recurring: !category.is_recurring }).eq('id', category.id).eq('household_id', householdId);
    if (updateError) { setError(friendlyError(updateError)); return; }
    setReload((value) => value + 1);
  }

  async function addCategory(budget: Budget) {
    const { error: insertError } = await supabase.from('budget_categories').insert({ household_id: householdId, budget_id: budget.id, name: 'Nuevo concepto', planned_amount: 0, sort_order: categories.filter((category) => category.budget_id === budget.id).length + 1 });
    if (insertError) { setError(friendlyError(insertError)); return; }
    setReload((value) => value + 1);
  }

  async function signOut() { await supabase.auth.signOut(); router.replace('/login'); }

  return <><Stack.Screen options={{ title: 'Ajustes' }} /><View className="flex-1 bg-app-background"><ScrollView contentInsetAdjustmentBehavior="automatic" keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 14, paddingHorizontal: 18, paddingTop: 8, paddingBottom: 24 }}>
    <View className="h-[104px] w-full items-center justify-center overflow-hidden rounded-3xl bg-app-surface">
      <Image
        source={require('@/public/settings.svg')}
        contentFit="contain"
        accessibilityLabel="Ilustración de configuración"
        style={{ width: '76%', height: '88%' }}
      />
    </View>
    {state === 'loading' && <Card className="items-center gap-3 rounded-3xl bg-app-surface p-8"><ActivityIndicator color="#18181b" /><AppText className="text-sm text-app-muted">Cargando ajustes…</AppText></Card>}
    {state === 'empty' && <Card className="gap-3 rounded-3xl bg-app-surface p-4"><AppText className="font-semibold text-app-ink">Inicia sesión para configurar tu hogar</AppText><Pressable onPress={() => router.push('/login')} className="self-start rounded-xl bg-summary-background px-4 py-3"><AppText className="font-semibold text-white">Iniciar sesión</AppText></Pressable></Card>}
    {state === 'error' && <Card className="gap-3 rounded-3xl bg-app-surface p-4"><AppText className="text-sm text-status-over">{error}</AppText><Pressable onPress={() => setReload((value) => value + 1)}><AppText className="font-semibold text-app-ink">Reintentar</AppText></Pressable></Card>}
    {state === 'ready' && <>
      <Card className="gap-3 rounded-3xl bg-app-surface p-4"><AppText className="text-base font-bold text-app-ink">Personas</AppText>{members.map((member) => <View key={member.user_id} className="gap-2 border-t border-app-divider pt-3"><View className="flex-row items-center gap-3"><View className="h-9 w-9 items-center justify-center rounded-full" style={{ backgroundColor: member.color }}><AppText className="font-semibold text-white">{member.display_name.slice(0, 1)}</AppText></View><TextInput accessibilityLabel="Nombre de la persona" className="min-w-0 flex-1 rounded-xl bg-app-background px-3 py-2.5 text-sm text-app-ink" onEndEditing={(event) => { if (inputText(event) !== member.display_name) void updateMember(member, { display_name: inputText(event) }); }} defaultValue={member.display_name} /></View><View className="flex-row gap-3">{personColors.map((color) => <Pressable key={color} accessibilityLabel={`Color ${color}`} onPress={() => void updateMember(member, { color })} className={`h-8 w-8 rounded-full ${member.color.toUpperCase() === color ? 'border-2 border-app-ink' : ''}`} style={{ backgroundColor: color }} />)}</View></View>)}</Card>
      <Card className="gap-3 rounded-3xl bg-app-surface p-4"><View className="flex-row items-center justify-between"><AppText className="text-base font-bold text-app-ink">Rubros</AppText><Pressable onPress={() => void addBudget()}><AppText className="text-sm font-semibold text-app-muted">+ Agregar</AppText></Pressable></View>{budgets.map((budget) => <View key={budget.id} className="gap-2 border-t border-app-divider pt-3"><View className="flex-row items-center gap-2"><View className="h-3 w-3 rounded-full" style={{ backgroundColor: budget.color }} /><TextInput accessibilityLabel="Nombre del rubro" className="min-w-0 flex-1 rounded-xl bg-app-background px-3 py-2.5 text-sm font-semibold text-app-ink" onChangeText={(name) => setBudgetNameDrafts((current) => ({ ...current, [budget.id]: name }))} value={budgetNameDrafts[budget.id] ?? budget.name} /><Pressable disabled={(budgetNameDrafts[budget.id] ?? budget.name).trim() === budget.name} onPress={() => void saveBudgetName(budget)} className="rounded-xl bg-summary-background px-3 py-2 disabled:opacity-40"><AppText className="text-xs font-semibold text-white">Guardar</AppText></Pressable><Pressable onPress={() => void updateBudget(budget, { archived: !budget.archived })}><AppText className="text-xs text-app-muted">{budget.archived ? 'Restaurar' : 'Archivar'}</AppText></Pressable></View><View className="flex-row gap-3">{departmentColors.map((color) => <Pressable key={color} accessibilityLabel={`Color ${color}`} onPress={() => void updateBudget(budget, { color })} className={`h-8 w-8 rounded-full ${budget.color.toUpperCase() === color ? 'border-2 border-app-ink' : ''}`} style={{ backgroundColor: color }} />)}</View>{budget.is_savings && <View className="flex-row items-center gap-2"><AppText className="text-xs text-app-muted">Meta del fondo</AppText><TextInput accessibilityLabel="Meta del fondo" defaultValue={String(budget.goal_amount ?? 0)} keyboardType="decimal-pad" onEndEditing={(event) => { const amount = Number(inputText(event).replace(',', '.')); if (Number.isFinite(amount) && amount >= 0) void updateBudget(budget, { goal_amount: amount }); }} className="w-28 rounded-xl bg-app-background px-3 py-2 text-right text-sm text-app-ink" /></View>}
        {categories.filter((category) => category.budget_id === budget.id).map((category) => <View key={category.id} className="gap-2"><View className="flex-row gap-2"><TextInput accessibilityLabel="Nombre del concepto" className="min-w-0 flex-1 rounded-xl border border-app-divider bg-white px-3 py-2 text-sm text-app-ink" defaultValue={category.name} onEndEditing={(event) => { if (inputText(event) !== category.name) void saveCategory(category, inputText(event)); }} /><TextInput accessibilityLabel="Monto base del concepto" className="w-24 rounded-xl border border-app-divider bg-white px-3 py-2 text-right text-sm text-app-ink" defaultValue={String(category.planned_amount)} keyboardType="decimal-pad" onEndEditing={(event) => { if (Number(inputText(event).replace(',', '.')) !== Number(category.planned_amount)) void saveCategory(category, category.name, inputText(event)); }} /><Pressable onPress={() => deleteCategoryId === category.id ? void deleteCategory(category) : setDeleteCategoryId(category.id)} className="px-1 py-2"><AppText className="text-xs text-status-over">{deleteCategoryId === category.id ? 'Confirmar' : 'Eliminar'}</AppText></Pressable>{deleteCategoryId === category.id && <Pressable onPress={() => setDeleteCategoryId(null)}><AppText className="text-xs text-app-muted">Cancelar</AppText></Pressable>}</View><Pressable onPress={() => void toggleCategoryRecurrence(category)} className="self-start rounded-full bg-app-background px-2.5 py-1.5"><AppText className="text-xs text-app-muted">{category.is_recurring ? 'Se repite cada mes' : 'No se repite ? inicia en $0'}</AppText></Pressable></View>)}<Pressable onPress={() => void addCategory(budget)} className="self-start rounded-xl px-1 py-1"><AppText className="text-xs font-semibold text-app-muted">+ Agregar concepto</AppText></Pressable></View>)}</Card>
      <Card className="gap-2 rounded-3xl bg-app-surface p-4"><AppText className="text-base font-bold text-app-ink">Invitación</AppText><AppText className="text-sm text-app-muted">Comparte este código para que la otra persona se una al hogar.</AppText><View className="self-start rounded-xl bg-app-background px-4 py-3"><AppText className="text-lg font-bold tracking-widest text-app-ink">{inviteCode}</AppText></View></Card>
      {error ? <AppText accessibilityRole="alert" className="text-sm text-status-over">{error}</AppText> : null}
    </>}
    <Pressable onPress={() => void signOut()} className="items-center rounded-2xl border border-app-divider bg-app-surface px-4 py-4"><AppText className="text-sm font-semibold text-status-over">Cerrar sesión</AppText></Pressable>
  </ScrollView><BottomNavigation /></View></>;
}
