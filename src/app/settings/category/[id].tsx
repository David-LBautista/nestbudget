import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { friendlyError, getHouseholdContext } from '@/lib/household';
import { supabase } from '@/lib/supabase';

type Category = { id: string; household_id: string; budget_id: string; name: string; is_recurring: boolean };

export default function CategorySettingsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const [category, setCategory] = useState<Category | null>(null);
  const [budgetName, setBudgetName] = useState('');
  const [nameDraft, setNameDraft] = useState('');
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      setState('loading');
      try {
        const context = await getHouseholdContext();
        if (!context) throw new Error('Inicia sesión para editar este concepto.');
        const { data: categoryData, error: categoryError } = await supabase.from('budget_categories')
          .select('id, household_id, budget_id, name, is_recurring').eq('id', id).eq('household_id', context.householdId).maybeSingle();
        if (categoryError) throw categoryError;
        if (!categoryData) throw new Error('No encontramos este concepto.');
        const { data: budgetData, error: budgetError } = await supabase.from('budgets').select('name')
          .eq('id', categoryData.budget_id).eq('household_id', context.householdId).maybeSingle();
        if (budgetError) throw budgetError;
        if (!active) return;
        setCategory(categoryData);
        setBudgetName(budgetData?.name ?? 'Rubro');
        setNameDraft(categoryData.name);
        setState('ready');
      } catch (loadError) {
        if (active) { setError(friendlyError(loadError)); setState('error'); }
      }
    }
    void load();
    return () => { active = false; };
  }, [id, reload]);

  async function saveName(value: string) {
    const name = value.trim();
    if (!category || !name || name === category.name) return;
    setError('');
    const { error: updateError } = await supabase.from('budget_categories').update({ name })
      .eq('id', category.id).eq('household_id', category.household_id);
    if (updateError) { setError(friendlyError(updateError)); return; }
    setCategory({ ...category, name });
    setNameDraft(name);
  }

  async function toggleRecurring() {
    if (!category) return;
    const isRecurring = !category.is_recurring;
    const { error: updateError } = await supabase.from('budget_categories').update({ is_recurring: isRecurring })
      .eq('id', category.id).eq('household_id', category.household_id);
    if (updateError) { setError(friendlyError(updateError)); return; }
    setCategory({ ...category, is_recurring: isRecurring });
  }

  async function deleteCategory() {
    if (!category) return;
    const { error: deleteError } = await supabase.from('budget_categories').delete()
      .eq('id', category.id).eq('household_id', category.household_id);
    if (deleteError) { setError(friendlyError(deleteError)); return; }
    router.back();
  }

  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <View className="flex-1 bg-app-surface">
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 16, paddingHorizontal: 22, paddingTop: insets.top + 18, paddingBottom: insets.bottom + 20 }}>
          <View className="self-center h-1 w-10 rounded-full bg-app-divider" />
          {state === 'loading' && <Card className="items-center gap-3 rounded-3xl bg-app-surface p-8"><ActivityIndicator color="#18181b" /><AppText className="text-sm text-app-muted">Cargando concepto…</AppText></Card>}
          {state === 'error' && <Card className="gap-3 rounded-3xl bg-app-surface p-4"><AppText className="text-sm text-status-over">{error}</AppText><Pressable onPress={() => setReload((value) => value + 1)}><AppText className="font-semibold text-app-ink">Reintentar</AppText></Pressable></Card>}
          {state === 'ready' && category && <>
            <View className="gap-0.5">
              <AppText className="text-xs text-app-muted">{budgetName}</AppText>
              <AppText className="text-xl font-bold text-app-ink">{category.name}</AppText>
            </View>

            <View className="gap-2">
              <AppText className="text-xs font-medium text-app-muted">Nombre</AppText>
              <TextInput accessibilityLabel="Nombre del concepto" value={nameDraft} onChangeText={setNameDraft} onEndEditing={(event) => void saveName(event.nativeEvent.text)} returnKeyType="done" className="rounded-xl border border-app-divider bg-white px-4 py-3 text-base font-semibold text-app-ink" />
            </View>

            <Pressable onPress={() => void toggleRecurring()} accessibilityRole="switch" accessibilityState={{ checked: category.is_recurring }} className="min-h-14 flex-row items-center justify-between rounded-2xl border border-app-divider bg-white px-4 py-3 active:opacity-70">
              <AppText className="text-sm font-medium text-app-ink">Se repite cada mes</AppText>
              <View className={`h-6 w-11 justify-center rounded-full px-0.5 ${category.is_recurring ? 'bg-summary-background' : 'bg-app-divider'}`}>
                <View className={`h-5 w-5 rounded-full bg-white ${category.is_recurring ? 'self-end' : 'self-start'}`} />
              </View>
            </Pressable>

            {error ? <AppText accessibilityRole="alert" className="text-sm text-status-over">{error}</AppText> : null}
            <View className="pt-2">
              {confirmDelete ? <View className="gap-3 rounded-2xl bg-app-background p-4">
                <AppText className="text-sm font-semibold text-app-ink">¿Eliminar “{category.name}”?</AppText>
                <AppText className="text-xs leading-5 text-app-muted">Se quitará de los planes mensuales. Los gastos anteriores conservarán su historial.</AppText>
                <View className="flex-row justify-end gap-2">
                  <Pressable onPress={() => setConfirmDelete(false)} className="rounded-xl px-4 py-2.5"><AppText className="text-sm font-semibold text-app-muted">Cancelar</AppText></Pressable>
                  <Pressable onPress={() => void deleteCategory()} className="rounded-xl bg-status-over px-4 py-2.5"><AppText className="text-sm font-semibold text-white">Eliminar</AppText></Pressable>
                </View>
              </View> : <Pressable onPress={() => setConfirmDelete(true)} className="items-center rounded-2xl border border-status-over/20 bg-white px-4 py-4 active:opacity-60"><AppText className="text-sm font-semibold text-status-over">Eliminar concepto</AppText></Pressable>}
            </View>
          </>}
        </ScrollView>
      </View>
    </>
  );
}
