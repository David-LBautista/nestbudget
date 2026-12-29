import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SettingsGroup, SettingsRow } from '@/components/settings-row';
import { AppText } from '@/components/ui/app-text';
import { IconButton } from '@/components/ui/icon-button';
import { Card } from '@/components/ui/card';
import { friendlyError, getHouseholdContext } from '@/lib/household';
import { supabase } from '@/lib/supabase';

type Budget = { id: string; household_id: string; name: string; color: string; archived: boolean; is_savings: boolean };
type Category = { id: string; budget_id: string; name: string; is_recurring: boolean };

const budgetColors = ['#EA580C', '#0D9488', '#7C3AED', '#2563EB', '#DB2777', '#16A34A'];

export default function BudgetSettingsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const [budget, setBudget] = useState<Budget | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [householdId, setHouseholdId] = useState('');
  const [nameDraft, setNameDraft] = useState('');
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  const [confirmArchive, setConfirmArchive] = useState(false);

  useFocusEffect(useCallback(() => {
    let active = true;
    if (reload > 0) setError('');
    async function load() {
      setState('loading');
      try {
        const context = await getHouseholdContext();
        if (!context) throw new Error('Inicia sesión para editar este rubro.');
        const [budgetResult, categoriesResult] = await Promise.all([
          supabase.from('budgets').select('id, household_id, name, color, archived, is_savings').eq('id', id).eq('household_id', context.householdId).maybeSingle(),
          supabase.from('budget_categories').select('id, budget_id, name, is_recurring').eq('budget_id', id).eq('household_id', context.householdId).order('sort_order'),
        ]);
        if (budgetResult.error) throw budgetResult.error;
        if (categoriesResult.error) throw categoriesResult.error;
        if (!budgetResult.data) throw new Error('No encontramos este rubro.');
        if (!active) return;
        setBudget(budgetResult.data);
        setNameDraft(budgetResult.data.name);
        setCategories(categoriesResult.data ?? []);
        setHouseholdId(context.householdId);
        setState('ready');
      } catch (loadError) {
        if (active) { setError(friendlyError(loadError)); setState('error'); }
      }
    }
    void load();
    return () => { active = false; };
  }, [id, reload]));

  async function updateBudget(patch: Partial<Pick<Budget, 'name' | 'color' | 'archived'>>) {
    if (!budget) return false;
    setError('');
    setError('');
    const { data, error: updateError } = await supabase.from('budgets').update(patch)
      .eq('id', budget.id).eq('household_id', householdId).select('id').maybeSingle();
    if (updateError) { setError(friendlyError(updateError)); return false; }
    if (!data) { setError('No se pudo guardar el rubro. Revisa que sigas dentro del hogar.'); return false; }
    setBudget({ ...budget, ...patch });
    return true;
  }

  async function saveName(value: string) {
    const name = value.trim();
    if (!budget) return;
    if (!name) { setNameDraft(budget.name); return; }
    if (name === budget.name) return;
    setNameDraft(name);
    await updateBudget({ name });
  }

  async function addCategory() {
    if (!budget) return;
    const { data, error: insertError } = await supabase.from('budget_categories').insert({
      household_id: householdId,
      budget_id: budget.id,
      name: 'Nuevo concepto',
      sort_order: categories.length + 1,
    }).select('id').single();
    if (insertError) { setError(friendlyError(insertError)); return; }
    router.push(`/settings/category/${data.id}` as never);
  }

  async function toggleArchived() {
    if (!budget) return;
    const saved = await updateBudget({ archived: !budget.archived });
    if (!saved) return;
    setConfirmArchive(false);
    if (!budget.archived) router.back();
  }

  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <View className="flex-1 bg-app-background">
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 18, paddingHorizontal: 18, paddingTop: insets.top + 10, paddingBottom: 32 }}>
          <View className="flex-row items-center gap-1">
            <IconButton label="Volver a Ajustes" symbol={{ ios: 'chevron.left', android: 'arrow_back', web: 'arrow_back' }} onPress={() => router.back()} />
            <AppText className="min-w-0 flex-1 text-xl font-bold text-app-ink" numberOfLines={1}>{budget?.name ?? 'Rubro'}</AppText>
          </View>

          {state === 'loading' && <Card className="items-center gap-3 rounded-3xl bg-app-surface p-8"><ActivityIndicator color="#18181b" /><AppText className="text-sm text-app-muted">Cargando rubro…</AppText></Card>}
          {state === 'error' && <Card className="gap-3 rounded-3xl bg-app-surface p-4"><AppText className="text-sm text-status-over">{error}</AppText><Pressable onPress={() => setReload((value) => value + 1)}><AppText className="font-semibold text-app-ink">Reintentar</AppText></Pressable></Card>}

          {state === 'ready' && budget && <>
            <SettingsGroup title="Rubro">
              <View className="gap-2 border-b border-app-divider py-3">
                <AppText className="text-xs font-medium text-app-muted">Nombre</AppText>
                <TextInput accessibilityLabel="Nombre del rubro" value={nameDraft} onChangeText={setNameDraft} onEndEditing={(event) => void saveName(event.nativeEvent.text)} returnKeyType="done" className="rounded-xl border border-app-divider bg-white px-3 py-2.5 text-sm font-medium text-app-ink" />
              </View>
              <View className="gap-2 py-3">
                <AppText className="text-xs font-medium text-app-muted">Color</AppText>
                <View className="flex-row flex-wrap gap-3">{budgetColors.map((color) => <Pressable key={color} accessibilityRole="radio" accessibilityState={{ selected: budget.color.toUpperCase() === color }} accessibilityLabel={`Color ${color}`} onPress={() => void updateBudget({ color })} className={`h-9 w-9 rounded-full ${budget.color.toUpperCase() === color ? 'border-[3px] border-app-ink' : ''}`} style={{ backgroundColor: color }} />)}</View>
              </View>
            </SettingsGroup>

            <SettingsGroup title="Conceptos">
              {categories.map((category) => <SettingsRow key={category.id} label={category.name} tag={category.is_recurring ? undefined : 'Una vez'} onPress={() => router.push(`/settings/category/${category.id}` as never)} />)}
              <SettingsRow label="Agregar concepto" value="+" onPress={() => void addCategory()} last />
            </SettingsGroup>

            {error ? <AppText accessibilityRole="alert" className="text-sm text-status-over">{error}</AppText> : null}
            {confirmArchive ? <View className="gap-3 rounded-2xl bg-app-surface p-4">
              <AppText className="text-sm text-app-ink">¿{budget.archived ? 'Restaurar' : 'Archivar'} “{budget.name}”?</AppText>
              <View className="flex-row justify-end gap-3">
                <Pressable onPress={() => setConfirmArchive(false)} className="rounded-xl px-4 py-2.5"><AppText className="text-sm font-semibold text-app-muted">Cancelar</AppText></Pressable>
                <Pressable onPress={() => void toggleArchived()} className="rounded-xl bg-status-over px-4 py-2.5"><AppText className="text-sm font-semibold text-white">{budget.archived ? 'Restaurar' : 'Archivar'}</AppText></Pressable>
              </View>
            </View> : <Pressable onPress={() => budget.archived ? void toggleArchived() : setConfirmArchive(true)} className="items-center rounded-2xl bg-app-surface px-4 py-4 active:opacity-60"><AppText className={`text-sm font-semibold ${budget.archived ? 'text-app-ink' : 'text-status-over'}`}>{budget.archived ? 'Restaurar rubro' : 'Archivar rubro'}</AppText></Pressable>}
          </>}
        </ScrollView>
      </View>
    </>
  );
}
