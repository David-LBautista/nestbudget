import { Stack, router, useFocusEffect } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import * as Clipboard from 'expo-clipboard';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BottomNavigation } from '@/components/bottom-navigation';
import { ToastHost, useToast } from '@/components/toast-provider';
import { Avatar } from '@/components/ui/avatar';
import { SettingsGroup, SettingsRow } from '@/components/settings-row';
import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { formatCurrency, friendlyError, getHouseholdContext } from '@/lib/household';
import { supabase } from '@/lib/supabase';

type Member = { household_id: string; user_id: string; display_name: string; color: string };
type Budget = { id: string; name: string; color: string; archived: boolean; is_savings: boolean; goal_amount: number | null };
type Category = { id: string; budget_id: string; name: string; is_recurring: boolean };

const personColors = ['#2563EB', '#DB2777', '#0D9488', '#7C3AED'];
const budgetColors = ['#EA580C', '#0D9488', '#7C3AED', '#2563EB', '#DB2777', '#16A34A'];

export default function SettingsScreen() {
  const insets = useSafeAreaInsets();
  const { showToast } = useToast();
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
  const [savingGoal, setSavingGoal] = useState(false);
  const [copied, setCopied] = useState(false);
  const [openBudgetId, setOpenBudgetId] = useState<string | null>(null);
  const [budgetNameDrafts, setBudgetNameDrafts] = useState<Record<string, string>>({});
  const [budgetColorDrafts, setBudgetColorDrafts] = useState<Record<string, string>>({});
  const [categoryNameDrafts, setCategoryNameDrafts] = useState<Record<string, string>>({});
  const [categoryRecurringDrafts, setCategoryRecurringDrafts] = useState<Record<string, boolean>>({});
  const [confirmDeleteBudgetId, setConfirmDeleteBudgetId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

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
          supabase.from('budget_categories').select('id, budget_id, name, is_recurring').eq('household_id', context.householdId).order('sort_order'),
          supabase.from('households').select('invite_code').eq('id', context.householdId).maybeSingle(),
        ]);
        const failure = [membersResult, budgetsResult, categoriesResult, householdResult].find((result) => result.error);
        if (failure?.error) throw failure.error;
        if (!active) return;
        setMembers(membersResult.data ?? []);
        setCurrentUserId(context.userId);
        setBudgets(budgetsResult.data ?? []);
        setCategories(categoriesResult.data ?? []);
        setBudgetNameDrafts(Object.fromEntries((budgetsResult.data ?? []).map((budget) => [budget.id, budget.name])));
        setBudgetColorDrafts(Object.fromEntries((budgetsResult.data ?? []).map((budget) => [budget.id, budget.color])));
        setCategoryNameDrafts(Object.fromEntries((categoriesResult.data ?? []).map((category) => [category.id, category.name])));
        setCategoryRecurringDrafts(Object.fromEntries((categoriesResult.data ?? []).map((category) => [category.id, category.is_recurring])));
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
    const { data, error: updateError } = await supabase.from('household_members').update(patch)
      .eq('household_id', currentMember.household_id).eq('user_id', currentMember.user_id).select('user_id').maybeSingle();
    if (updateError) { const message = friendlyError(updateError); setError(message); showToast(message, 'error'); return; }
    if (!data) { const message = 'No se pudo guardar el perfil. Revisa que sigas dentro del hogar.'; setError(message); showToast(message, 'error'); return; }
    setMembers((items) => items.map((member) => member.user_id === currentMember.user_id ? { ...member, ...patch } : member));
    showToast('Perfil actualizado');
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
    if (!savingsBudget || savingGoal) return false;
    const normalizedAmount = value.replace(/[$,\s]/g, '').replace(',', '.');
    if (!normalizedAmount) { const message = 'Ingresa el monto de la meta.'; setError(message); showToast(message, 'error'); return false; }
    const amount = Number(normalizedAmount);
    if (!Number.isFinite(amount) || amount < 0) { const message = 'La meta debe ser un monto de cero o mayor.'; setError(message); showToast(message, 'error'); return false; }
    setSavingGoal(true);
    setError('');
    try {
      const { data, error: updateError } = await supabase.from('budgets').update({ goal_amount: amount })
        .eq('id', savingsBudget.id).eq('household_id', householdId).select('id, goal_amount').maybeSingle();
      if (updateError) { const message = friendlyError(updateError); setError(message); showToast(message, 'error'); return false; }
      if (!data) { const message = 'No se guardó la meta. Revisa que sigas dentro del hogar.'; setError(message); showToast(message, 'error'); return false; }
      const savedAmount = Number(data.goal_amount ?? amount);
      setBudgets((items) => items.map((budget) => budget.id === savingsBudget.id ? { ...budget, goal_amount: savedAmount } : budget));
      setGoalDraft(String(savedAmount));
      showToast('Meta del fondo guardada');
      return true;
    } catch (saveError) {
      const message = friendlyError(saveError); setError(message); showToast(message, 'error');
      return false;
    } finally {
      setSavingGoal(false);
    }
  }

  async function copyInviteCode() {
    if (!inviteCode) return;
    try {
      await Clipboard.setStringAsync(inviteCode);
      setCopied(true);
      showToast('Código de invitación copiado');
      setTimeout(() => setCopied(false), 1800);
    } catch (copyError) { const message = friendlyError(copyError); setError(message); showToast(message, 'error'); }
  }

  async function addBudget() {
    const { data, error: insertError } = await supabase.from('budgets')
      .insert({ household_id: householdId, name: 'Nuevo rubro', color: '#EA580C', sort_order: budgets.length + 1 })
      .select('id, name, color, archived, is_savings, goal_amount').single();
    if (insertError) { const message = friendlyError(insertError); setError(message); showToast(message, 'error'); return; }
    const addedBudget: Budget = { ...data, archived: data.archived ?? false, is_savings: data.is_savings ?? false };
    setBudgets((items) => [...items, addedBudget]);
    setBudgetNameDrafts((items) => ({ ...items, [addedBudget.id]: addedBudget.name }));
    setBudgetColorDrafts((items) => ({ ...items, [addedBudget.id]: addedBudget.color }));
    setOpenBudgetId(addedBudget.id);
    showToast('Rubro agregado');
  }

  async function updateBudget(budget: Budget, patch: Partial<Pick<Budget, 'name' | 'color' | 'archived'>>) {
    setError('');
    const { data, error: updateError } = await supabase.from('budgets').update(patch)
      .eq('id', budget.id).eq('household_id', householdId).select('id').maybeSingle();
    if (updateError) { const message = friendlyError(updateError); setError(message); showToast(message, 'error'); return false; }
    if (!data) { const message = 'No se pudo guardar el rubro. Revisa que sigas dentro del hogar.'; setError(message); showToast(message, 'error'); return false; }
    setBudgets((items) => items.map((item) => item.id === budget.id ? { ...item, ...patch } : item));
    showToast(patch.archived === true ? 'Rubro archivado' : patch.archived === false ? 'Rubro restaurado' : 'Rubro guardado');
    return true;
  }

  async function saveBudgetChanges(budget: Budget) {
    const name = (budgetNameDrafts[budget.id] ?? budget.name).trim();
    const color = budgetColorDrafts[budget.id] ?? budget.color;
    if (!name) { const message = 'Escribe un nombre para el rubro.'; setError(message); showToast(message, 'error'); return; }
    if (name === budget.name && color === budget.color) return;
    await updateBudget(budget, { name, color });
  }

  async function addCategory(budget: Budget) {
    const { data, error: insertError } = await supabase.from('budget_categories').insert({
      household_id: householdId,
      budget_id: budget.id,
      name: 'Nuevo concepto',
      sort_order: categories.filter((category) => category.budget_id === budget.id).length + 1,
    }).select('id, budget_id, name, is_recurring').single();
    if (insertError) { const message = friendlyError(insertError); setError(message); showToast(message, 'error'); return; }
    setCategories((items) => [...items, data]);
    setCategoryNameDrafts((items) => ({ ...items, [data.id]: data.name }));
    setCategoryRecurringDrafts((items) => ({ ...items, [data.id]: data.is_recurring }));
    setOpenBudgetId(budget.id);
    setConfirmDeleteId(null);
    showToast('Concepto agregado');
  }

  async function updateCategory(category: Category, patch: Partial<Pick<Category, 'name' | 'is_recurring'>>) {
    setError('');
    const { data, error: updateError } = await supabase.from('budget_categories').update(patch)
      .eq('id', category.id).eq('household_id', householdId).select('id').maybeSingle();
    if (updateError) { const message = friendlyError(updateError); setError(message); showToast(message, 'error'); return false; }
    if (!data) { const message = 'No se pudo guardar el concepto. Revisa que sigas dentro del hogar.'; setError(message); showToast(message, 'error'); return false; }
    setCategories((items) => items.map((item) => item.id === category.id ? { ...item, ...patch } : item));
    showToast('Concepto guardado');
    return true;
  }

  async function saveCategoryChanges(category: Category) {
    const name = (categoryNameDrafts[category.id] ?? category.name).trim();
    const is_recurring = categoryRecurringDrafts[category.id] ?? category.is_recurring;
    if (!name) { const message = 'Escribe un nombre para el concepto.'; setError(message); showToast(message, 'error'); return; }
    if (name === category.name && is_recurring === category.is_recurring) return;
    await updateCategory(category, { name, is_recurring });
  }

  async function deleteCategory(category: Category) {
    const { data, error: deleteError } = await supabase.from('budget_categories').delete()
      .eq('id', category.id).eq('household_id', householdId).select('id').maybeSingle();
    if (deleteError) { const message = friendlyError(deleteError); setError(message); showToast(message, 'error'); return; }
    if (!data) { const message = 'No se pudo eliminar el concepto. Revisa que sigas dentro del hogar.'; setError(message); showToast(message, 'error'); return; }
    setCategories((items) => items.filter((item) => item.id !== category.id));
    setCategoryNameDrafts((items) => { const next = { ...items }; delete next[category.id]; return next; });
    setCategoryRecurringDrafts((items) => { const next = { ...items }; delete next[category.id]; return next; });
    setConfirmDeleteId(null);
    showToast('Concepto eliminado');
  }

  async function deleteBudget(budget: Budget) {
    const { data, error: deleteError } = await supabase.from('budgets').delete()
      .eq('id', budget.id).eq('household_id', householdId).select('id').maybeSingle();
    if (deleteError) { const message = friendlyError(deleteError); setError(message); showToast(message, 'error'); return; }
    if (!data) { const message = 'No se pudo eliminar el rubro. Revisa que sigas dentro del hogar.'; setError(message); showToast(message, 'error'); return; }
    setBudgets((items) => items.filter((item) => item.id !== budget.id));
    setCategories((items) => items.filter((item) => item.budget_id !== budget.id));
    setBudgetNameDrafts((items) => { const next = { ...items }; delete next[budget.id]; return next; });
    setBudgetColorDrafts((items) => { const next = { ...items }; delete next[budget.id]; return next; });
    const removedCategoryIds = categories.filter((item) => item.budget_id === budget.id).map((item) => item.id);
    setCategoryNameDrafts((items) => { const next = { ...items }; removedCategoryIds.forEach((id) => delete next[id]); return next; });
    setCategoryRecurringDrafts((items) => { const next = { ...items }; removedCategoryIds.forEach((id) => delete next[id]); return next; });
    setConfirmDeleteBudgetId(null);
    setOpenBudgetId(null);
    showToast('Rubro y conceptos eliminados');
  }

  async function signOut() {
    const { error: signOutError } = await supabase.auth.signOut();
    if (signOutError) { const message = friendlyError(signOutError); setError(message); showToast(message, 'error'); return; }
    showToast('Sesión cerrada');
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

  async function submitGoal() {
    const saved = await saveGoal(goalDraft);
    if (saved) setEditor(null);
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
                const budgetCategories = categories.filter((category) => category.budget_id === budget.id);
                const expanded = openBudgetId === budget.id;
                return <View key={budget.id}>
                  <SettingsRow
                    label={budget.name}
                    dotColor={budget.color}
                    value={`${budgetCategories.length} ${budgetCategories.length === 1 ? 'concepto' : 'conceptos'}`}
                    onPress={() => { setOpenBudgetId(expanded ? null : budget.id); setConfirmDeleteBudgetId(null); setConfirmDeleteId(null); }}
                    expanded={expanded}
                  />
                  {expanded && <View className="gap-3 border-b border-app-divider pb-4">
                    <View className="gap-2 pt-1">
                      <AppText className="text-xs font-medium text-app-muted">Nombre del rubro</AppText>
                      <TextInput accessibilityLabel="Nombre del rubro" value={budgetNameDrafts[budget.id] ?? budget.name} onChangeText={(value) => setBudgetNameDrafts((items) => ({ ...items, [budget.id]: value }))} returnKeyType="done" className="rounded-xl border border-app-divider bg-white px-3 py-2.5 text-sm font-medium text-app-ink" />
                    </View>
                    <View className="gap-2">
                      <AppText className="text-xs font-medium text-app-muted">Color</AppText>
                      <View className="flex-row flex-wrap gap-3">{budgetColors.map((color) => <Pressable key={color} accessibilityRole="radio" accessibilityState={{ selected: (budgetColorDrafts[budget.id] ?? budget.color).toUpperCase() === color }} accessibilityLabel={`Color ${color}`} onPress={() => setBudgetColorDrafts((items) => ({ ...items, [budget.id]: color }))} className={`h-8 w-8 rounded-full ${(budgetColorDrafts[budget.id] ?? budget.color).toUpperCase() === color ? 'border-[3px] border-app-ink' : ''}`} style={{ backgroundColor: color }} />)}</View>
                    </View>
                    {((budgetNameDrafts[budget.id] ?? budget.name).trim() !== budget.name || (budgetColorDrafts[budget.id] ?? budget.color) !== budget.color) && (
                      <View className="flex-row justify-end">
                        <Pressable onPress={() => void saveBudgetChanges(budget)} className="rounded-lg border border-app-divider bg-app-background px-4 py-2 active:opacity-60">
                          <AppText className="text-xs font-semibold text-app-ink">Guardar cambios</AppText>
                        </Pressable>
                      </View>
                    )}
                    <AppText className="pt-1 text-xs font-semibold uppercase tracking-wide text-app-muted">Conceptos</AppText>
                    {budgetCategories.map((category) => <View key={category.id} className="gap-2 border-b border-app-divider py-3">
                      <View className="flex-row items-center gap-2">
                        <TextInput accessibilityLabel={`Nombre del concepto: ${category.name}`} value={categoryNameDrafts[category.id] ?? category.name} onChangeText={(value) => setCategoryNameDrafts((items) => ({ ...items, [category.id]: value }))} returnKeyType="done" className="min-w-0 flex-1 rounded-xl border border-app-divider bg-white px-3 py-2.5 text-sm font-medium text-app-ink" />
                        <Pressable accessibilityRole="button" accessibilityLabel={`Eliminar ${category.name}`} onPress={() => { setConfirmDeleteId(category.id); setConfirmDeleteBudgetId(null); }} className="h-10 w-10 items-center justify-center rounded-full active:bg-app-divider">
                          <SymbolView name={{ ios: 'trash', android: 'delete_outline', web: 'delete_outline' }} size={18} tintColor="#b91c1c" />
                        </Pressable>
                      </View>
                      <Pressable onPress={() => setCategoryRecurringDrafts((items) => ({ ...items, [category.id]: !(items[category.id] ?? category.is_recurring) }))} accessibilityRole="switch" accessibilityState={{ checked: categoryRecurringDrafts[category.id] ?? category.is_recurring }} className="min-h-9 flex-row items-center justify-between rounded-lg px-1 active:opacity-70">
                        <AppText className="text-xs font-medium text-app-muted">Repetir cada mes</AppText>
                        <View className={`h-5 w-9 justify-center rounded-full px-0.5 ${(categoryRecurringDrafts[category.id] ?? category.is_recurring) ? 'bg-summary-background' : 'bg-app-divider'}`}><View className={`h-4 w-4 rounded-full bg-white ${(categoryRecurringDrafts[category.id] ?? category.is_recurring) ? 'self-end' : 'self-start'}`} /></View>
                      </Pressable>
                      {((categoryNameDrafts[category.id] ?? category.name).trim() !== category.name || (categoryRecurringDrafts[category.id] ?? category.is_recurring) !== category.is_recurring) && (
                        <View className="flex-row justify-end">
                          <Pressable onPress={() => void saveCategoryChanges(category)} className="rounded-lg border border-app-divider bg-app-background px-4 py-2 active:opacity-60">
                            <AppText className="text-xs font-semibold text-app-ink">Guardar cambios</AppText>
                          </Pressable>
                        </View>
                      )}
                      {confirmDeleteId === category.id && <View className="gap-2 rounded-xl bg-app-background p-3">
                        <AppText className="text-sm font-semibold text-app-ink">¿Eliminar “{category.name}”?</AppText>
                        <AppText className="text-xs leading-5 text-app-muted">Se quitará de los planes mensuales. Los gastos anteriores conservarán su historial.</AppText>
                        <View className="flex-row justify-end gap-2">
                          <Pressable onPress={() => setConfirmDeleteId(null)} className="rounded-lg px-3 py-2"><AppText className="text-sm font-semibold text-app-muted">Cancelar</AppText></Pressable>
                          <Pressable onPress={() => void deleteCategory(category)} className="rounded-lg bg-status-over px-3 py-2"><AppText className="text-sm font-semibold text-white">Eliminar</AppText></Pressable>
                        </View>
                      </View>}
                    </View>)}
                    <SettingsRow label="Agregar concepto" value="+" onPress={() => void addCategory(budget)} last />
                    {confirmDeleteId === null && (confirmDeleteBudgetId === budget.id ? <View className="gap-2 rounded-xl bg-app-background p-3">
                      <AppText className="text-sm font-semibold text-app-ink">¿Eliminar “{budget.name}”?</AppText>
                      <AppText className="text-xs leading-5 text-app-muted">Se borrarán este rubro, sus conceptos, planes mensuales y gastos asociados. Esta acción no se puede deshacer.</AppText>
                      <View className="flex-row justify-end gap-2">
                        <Pressable onPress={() => setConfirmDeleteBudgetId(null)} className="rounded-lg px-3 py-2"><AppText className="text-sm font-semibold text-app-muted">Cancelar</AppText></Pressable>
                        <Pressable onPress={() => void deleteBudget(budget)} className="rounded-lg bg-status-over px-3 py-2"><AppText className="text-sm font-semibold text-white">Eliminar definitivamente</AppText></Pressable>
                      </View>
                    </View> : <Pressable onPress={() => { setConfirmDeleteBudgetId(budget.id); setConfirmDeleteId(null); }} className="self-start rounded-lg px-1 py-1"><AppText className="text-xs font-semibold text-status-over">Eliminar rubro</AppText></Pressable>)}
                  </View>}
                </View>;
              })}
              <SettingsRow label="Agregar rubro" value="+" onPress={() => void addBudget()} last />
            </SettingsGroup>

            {budgets.some((budget) => budget.archived) && <SettingsGroup title="Rubros archivados">
              {budgets.filter((budget) => budget.archived).map((budget, index, archived) => {
                const expanded = openBudgetId === budget.id;
                const count = categories.filter((category) => category.budget_id === budget.id).length;
                return <View key={budget.id}>
                  <SettingsRow label={budget.name} dotColor={budget.color} value={`${count} ${count === 1 ? 'concepto' : 'conceptos'}`} tag="Archivado" onPress={() => { setOpenBudgetId(expanded ? null : budget.id); setConfirmDeleteBudgetId(null); setConfirmDeleteId(null); }} expanded={expanded} last={index === archived.length - 1 && !expanded} />
                  {expanded && <View className="gap-3 border-b border-app-divider pb-4">
                    <AppText className="pt-2 text-sm text-app-muted">Este rubro ya no aparece en los planes nuevos.</AppText>
                    {confirmDeleteBudgetId === budget.id ? <View className="gap-2 rounded-xl bg-app-background p-3">
                      <AppText className="text-sm font-semibold text-app-ink">¿Eliminar “{budget.name}”?</AppText>
                      <AppText className="text-xs leading-5 text-app-muted">Se borrarán este rubro, sus conceptos, planes mensuales y gastos asociados. Esta acción no se puede deshacer.</AppText>
                      <View className="flex-row justify-end gap-2">
                        <Pressable onPress={() => setConfirmDeleteBudgetId(null)} className="rounded-lg px-3 py-2"><AppText className="text-sm font-semibold text-app-muted">Cancelar</AppText></Pressable>
                        <Pressable onPress={() => void deleteBudget(budget)} className="rounded-lg bg-status-over px-3 py-2"><AppText className="text-sm font-semibold text-white">Eliminar definitivamente</AppText></Pressable>
                      </View>
                    </View> : <Pressable onPress={() => setConfirmDeleteBudgetId(budget.id)} className="self-start rounded-xl px-1 py-2"><AppText className="text-xs font-semibold text-status-over">Eliminar rubro</AppText></Pressable>}
                  </View>}
                </View>;
              })}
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
              <TextInput accessibilityLabel="Meta del fondo de ahorro" value={goalDraft} onChangeText={setGoalDraft} onSubmitEditing={() => void submitGoal()} keyboardType="decimal-pad" returnKeyType="done" className="rounded-xl border border-app-divider bg-white px-4 py-3 text-xl font-semibold text-app-ink" />
              <AppText className="text-xs text-app-muted">Guarda el monto para actualizar la meta del fondo.</AppText>
            </View>}
            {error ? <AppText accessibilityRole="alert" className="text-sm text-status-over">{error}</AppText> : null}
            {editor === 'goal' ? <Pressable disabled={savingGoal} onPress={() => void submitGoal()} className="items-center rounded-xl bg-summary-background py-3 disabled:opacity-50"><AppText className="text-sm font-semibold text-white">{savingGoal ? 'Guardando…' : 'Guardar meta'}</AppText></Pressable> : <Pressable onPress={() => setEditor(null)} className="items-center rounded-xl bg-summary-background py-3"><AppText className="text-sm font-semibold text-white">Listo</AppText></Pressable>}
          </Pressable>
          <ToastHost />
        </Pressable>
      </Modal>
    </>
  );
}
