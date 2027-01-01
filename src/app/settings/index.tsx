import { Stack, router, useFocusEffect } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import * as Clipboard from 'expo-clipboard';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BottomNavigation } from '@/components/bottom-navigation';
import { BottomSheet } from '@/components/bottom-sheet';
import { ToastHost, useToast } from '@/components/toast-provider';
import { Avatar } from '@/components/ui/avatar';
import { SettingsGroup, SettingsRow } from '@/components/settings-row';
import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { formatCurrency, friendlyError, getHouseholdContext } from '@/lib/household';
import { supabase } from '@/lib/supabase';

type Member = { household_id: string; user_id: string; display_name: string; color: string; pay_day: number | null };
type Budget = { id: string; name: string; color: string; archived: boolean; is_savings: boolean; goal_amount: number | null };
type Category = { id: string; budget_id: string; name: string; is_recurring: boolean; period: 'monthly' | 'weekly'; due_day: number | null };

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
  const [categoryPeriodDrafts, setCategoryPeriodDrafts] = useState<Record<string, 'monthly' | 'weekly'>>({});
  const [categoryDueDayDrafts, setCategoryDueDayDrafts] = useState<Record<string, string>>({});
  const [memberPayDayDrafts, setMemberPayDayDrafts] = useState<Record<string, string>>({});
  const [confirmDeleteBudgetId, setConfirmDeleteBudgetId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [conceptEditorId, setConceptEditorId] = useState<string | null>(null);

  useFocusEffect(useCallback(() => {
    let active = true;
    if (reload > 0) setError('');
    async function load() {
      setState('loading');
      try {
        const context = await getHouseholdContext();
        if (!context) { if (active) setState('empty'); return; }
        const [membersResult, budgetsResult, categoriesResult, householdResult] = await Promise.all([
          supabase.from('household_members').select('household_id, user_id, display_name, color, pay_day').eq('household_id', context.householdId),
          supabase.from('budgets').select('id, name, color, archived, is_savings, goal_amount').eq('household_id', context.householdId).order('sort_order'),
          supabase.from('budget_categories').select('id, budget_id, name, is_recurring, period, due_day').eq('household_id', context.householdId).order('sort_order'),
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
        setCategoryPeriodDrafts(Object.fromEntries((categoriesResult.data ?? []).map((category) => [category.id, category.period ?? 'monthly'])));
        setCategoryDueDayDrafts(Object.fromEntries((categoriesResult.data ?? []).map((category) => [category.id, category.due_day == null ? '' : String(category.due_day)])));
        setMemberPayDayDrafts(Object.fromEntries((membersResult.data ?? []).map((member) => [member.user_id, member.pay_day == null ? '' : String(member.pay_day)])));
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

  async function updateMember(patch: Partial<Pick<Member, 'display_name' | 'color' | 'pay_day'>>) {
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
      period: 'monthly',
    }).select('id, budget_id, name, is_recurring, period, due_day').single();
    if (insertError) { const message = friendlyError(insertError); setError(message); showToast(message, 'error'); return; }
    setCategories((items) => [...items, data]);
    setCategoryNameDrafts((items) => ({ ...items, [data.id]: data.name }));
    setCategoryRecurringDrafts((items) => ({ ...items, [data.id]: data.is_recurring }));
    setCategoryPeriodDrafts((items) => ({ ...items, [data.id]: data.period ?? 'monthly' }));
    setCategoryDueDayDrafts((items) => ({ ...items, [data.id]: data.due_day == null ? '' : String(data.due_day) }));
    setOpenBudgetId(budget.id);
    setConfirmDeleteId(null);
    showToast('Concepto agregado');
  }

  async function updateCategory(category: Category, patch: Partial<Pick<Category, 'name' | 'is_recurring' | 'period' | 'due_day'>>) {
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
    const period = categoryPeriodDrafts[category.id] ?? category.period;
    const dueDayText = (categoryDueDayDrafts[category.id] ?? '').trim();
    const due_day = dueDayText === '' ? null : Number(dueDayText);
    if (due_day !== null && (!Number.isInteger(due_day) || due_day < 0 || due_day > 31)) {
      const message = 'El día de pago debe estar entre 0 y 31.'; setError(message); showToast(message, 'error'); return;
    }
    if (!name) { const message = 'Escribe un nombre para el concepto.'; setError(message); showToast(message, 'error'); return; }
    if (name === category.name && is_recurring === category.is_recurring && period === category.period && due_day === category.due_day) return;
    await updateCategory(category, { name, is_recurring, period, due_day });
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
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 18, paddingHorizontal: 18, paddingTop: Math.max(insets.top, 16) + 16, paddingBottom: Math.max(insets.bottom, 12) + 120 }}>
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
                    {budgetCategories.map((category) => {
                      const dueDay = categoryDueDayDrafts[category.id] ?? (category.due_day == null ? '' : String(category.due_day));
                      const dueLabel = dueDay === '' ? 'Sin fecha' : dueDay === '0' ? 'Fin de mes' : `Día ${dueDay}`;
                      const periodLabel = (categoryPeriodDrafts[category.id] ?? category.period) === 'weekly' ? 'Semanal' : 'Una vez';
                      return <Pressable key={category.id} onPress={() => setConceptEditorId(category.id)} className="flex-row items-center gap-3 border-b border-app-divider py-3 active:opacity-70">
                        <View className="min-w-0 flex-1"><AppText className="text-sm font-semibold text-app-ink">{category.name}</AppText><AppText className="mt-0.5 text-xs text-app-muted">{dueLabel} · {periodLabel}</AppText></View>
                        <SymbolView name={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }} size={16} tintColor="#71717a" />
                      </Pressable>;
                    })}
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

      <BottomSheet visible={editor !== null} onClose={() => setEditor(null)}>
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
              <View className="gap-2">
                <AppText className="text-xs font-medium text-app-muted">Día en que cobras</AppText>
                <TextInput
                  accessibilityLabel="Día en que cobras"
                  value={memberPayDayDrafts[currentUserId] ?? ''}
                  onChangeText={(value) => setMemberPayDayDrafts((items) => ({ ...items, [currentUserId]: value.replace(/\D/g, '').slice(0, 2) }))}
                  onEndEditing={async (event) => {
                    const value = event.nativeEvent.text.trim();
                    const pay_day = value === '' ? null : Number(value);
                    if (pay_day !== null && (!Number.isInteger(pay_day) || pay_day < 0 || pay_day > 31)) {
                      setMemberPayDayDrafts((items) => ({ ...items, [currentUserId]: currentMember?.pay_day == null ? '' : String(currentMember.pay_day) }));
                      showToast('Usa un día entre 0 y 31.', 'error');
                      return;
                    }
                    await updateMember({ pay_day });
                  }}
                  keyboardType="number-pad"
                  placeholder="Sin fecha"
                  returnKeyType="done"
                  className="rounded-xl border border-app-divider bg-white px-4 py-3 text-base text-app-ink"
                />
                <AppText className="text-xs text-app-muted">0 significa el último día del mes.</AppText>
              </View>
            </> : <View className="gap-2">
              <AppText className="text-xs font-medium text-app-muted">Meta</AppText>
              <TextInput accessibilityLabel="Meta del fondo de ahorro" value={goalDraft} onChangeText={setGoalDraft} onSubmitEditing={() => void submitGoal()} keyboardType="decimal-pad" returnKeyType="done" className="rounded-xl border border-app-divider bg-white px-4 py-3 text-xl font-semibold text-app-ink" />
              <AppText className="text-xs text-app-muted">Guarda el monto para actualizar la meta del fondo.</AppText>
            </View>}
            {error ? <AppText accessibilityRole="alert" className="text-sm text-status-over">{error}</AppText> : null}
            {editor === 'goal' ? <Pressable disabled={savingGoal} onPress={() => void submitGoal()} className="items-center rounded-xl bg-summary-background py-3 disabled:opacity-50"><AppText className="text-sm font-semibold text-white">{savingGoal ? 'Guardando…' : 'Guardar meta'}</AppText></Pressable> : <Pressable onPress={() => setEditor(null)} className="items-center rounded-xl bg-summary-background py-3"><AppText className="text-sm font-semibold text-white">Listo</AppText></Pressable>}
        <ToastHost />
      </BottomSheet>
      {(() => {
        const category = categories.find((item) => item.id === conceptEditorId);
        if (!category) return null;
        const selectedDueDay = categoryDueDayDrafts[category.id] ?? (category.due_day == null ? '' : String(category.due_day));
        const dueOptions = [
          { label: 'Sin fecha', value: '' },
          { label: 'Fin de mes', value: '0' },
          { label: '5', value: '5' },
          { label: '10', value: '10' },
          { label: '15', value: '15' },
          { label: '20', value: '20' },
        ];
        return (
          <BottomSheet visible onClose={() => setConceptEditorId(null)}>
                <View className="flex-row items-center justify-between"><AppText className="text-lg font-bold text-app-ink">Editar concepto</AppText><Pressable onPress={() => setConceptEditorId(null)} accessibilityLabel="Cerrar" className="h-9 w-9 items-center justify-center rounded-full bg-app-background"><AppText className="text-lg text-app-ink">×</AppText></Pressable></View>
                <View className="gap-2"><AppText className="text-xs font-medium text-app-muted">Nombre</AppText><TextInput accessibilityLabel="Nombre del concepto" value={categoryNameDrafts[category.id] ?? category.name} onChangeText={(value) => setCategoryNameDrafts((items) => ({ ...items, [category.id]: value }))} className="rounded-xl border border-app-divider bg-white px-3 py-3 text-sm font-medium text-app-ink" /></View>
                <View className="gap-2"><AppText className="text-xs font-medium text-app-muted">Día de pago</AppText><View className="flex-row flex-wrap gap-2">{dueOptions.map((option) => <Pressable key={option.label} onPress={() => setCategoryDueDayDrafts((items) => ({ ...items, [category.id]: option.value }))} className={`rounded-full px-3 py-2 ${selectedDueDay === option.value ? 'bg-summary-background' : 'bg-app-background'}`}><AppText className={`text-xs font-semibold ${selectedDueDay === option.value ? 'text-white' : 'text-app-muted'}`}>{option.label}</AppText></Pressable>)}</View></View>
                <View className="gap-2"><AppText className="text-xs font-medium text-app-muted">Periodicidad</AppText><View className="flex-row gap-2">{(['monthly', 'weekly'] as const).map((period) => <Pressable key={period} onPress={() => setCategoryPeriodDrafts((items) => ({ ...items, [category.id]: period }))} className={`flex-1 items-center rounded-xl py-3 ${(categoryPeriodDrafts[category.id] ?? category.period) === period ? 'bg-summary-background' : 'bg-app-background'}`}><AppText className={`text-xs font-semibold ${(categoryPeriodDrafts[category.id] ?? category.period) === period ? 'text-white' : 'text-app-muted'}`}>{period === 'weekly' ? 'Semanal' : 'Una vez'}</AppText></Pressable>)}</View></View>
                <Pressable onPress={() => setCategoryRecurringDrafts((items) => ({ ...items, [category.id]: !(items[category.id] ?? category.is_recurring) }))} accessibilityRole="switch" accessibilityState={{ checked: categoryRecurringDrafts[category.id] ?? category.is_recurring }} className="min-h-10 flex-row items-center justify-between rounded-xl bg-app-background px-3"><AppText className="text-sm font-medium text-app-ink">Se repite cada mes</AppText><View className={`h-5 w-9 justify-center rounded-full px-0.5 ${(categoryRecurringDrafts[category.id] ?? category.is_recurring) ? 'bg-summary-background' : 'bg-app-divider'}`}><View className={`h-4 w-4 rounded-full bg-white ${(categoryRecurringDrafts[category.id] ?? category.is_recurring) ? 'self-end' : 'self-start'}`} /></View></Pressable>
                <View className="flex-row gap-2"><Pressable onPress={() => { setConfirmDeleteId(category.id); setConceptEditorId(null); }} className="flex-1 items-center rounded-xl border border-status-over py-3"><AppText className="text-sm font-semibold text-status-over">Eliminar</AppText></Pressable><Pressable onPress={() => void saveCategoryChanges(category).then(() => setConceptEditorId(null))} className="flex-1 items-center rounded-xl bg-summary-background py-3"><AppText className="text-sm font-semibold text-white">Guardar</AppText></Pressable></View>
          </BottomSheet>
        );
      })()}
      {confirmDeleteId && (() => {
        const category = categories.find((item) => item.id === confirmDeleteId);
        if (!category) return null;
        return (
          <BottomSheet visible onClose={() => setConfirmDeleteId(null)}>
              <View className="gap-3">
                <AppText className="text-lg font-bold text-app-ink">¿Eliminar “{category.name}”?</AppText>
                <AppText className="text-sm leading-5 text-app-muted">Se quitará de los planes mensuales. Los gastos anteriores conservarán su historial.</AppText>
                <View className="flex-row justify-end gap-2"><Pressable onPress={() => setConfirmDeleteId(null)} className="rounded-xl px-4 py-3"><AppText className="text-sm font-semibold text-app-muted">Cancelar</AppText></Pressable><Pressable onPress={() => void deleteCategory(category)} className="rounded-xl bg-status-over px-4 py-3"><AppText className="text-sm font-semibold text-white">Eliminar</AppText></Pressable></View>
              </View>
          </BottomSheet>
        );
      })()}
    </>
  );
}
