import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, TextInput, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { friendlyError, formatCurrency, getHouseholdContext, localDateKey } from '@/lib/household';
import { supabase } from '@/lib/supabase';

type Budget = { id: string; name: string; color: string; is_savings: boolean };
type Category = { id: string; budget_id: string; name: string };

export default function NewExpenseScreen() {
  const params = useLocalSearchParams<{ budgetId?: string | string[]; categoryId?: string | string[] }>();
  const routeBudgetId = typeof params.budgetId === 'string' ? params.budgetId : undefined;
  const routeCategoryId = typeof params.categoryId === 'string' ? params.categoryId : undefined;
  const [data, setData] = useState<{ householdId: string; budgets: Budget[]; categories: Category[] } | null>(null);
  const [budgetId, setBudgetId] = useState(routeBudgetId ?? '');
  const [categoryId, setCategoryId] = useState(routeCategoryId ?? '');
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const context = await getHouseholdContext();
        if (!context) throw new Error('Inicia sesión y configura tu hogar para registrar un gasto.');
        const [budgetsResult, categoriesResult] = await Promise.all([
          supabase.from('budgets').select('id, name, color, is_savings').eq('household_id', context.householdId).eq('archived', false).order('sort_order'),
          supabase.from('budget_categories').select('id, budget_id, name').eq('household_id', context.householdId).order('sort_order'),
        ]);
        if (budgetsResult.error) throw budgetsResult.error;
        if (categoriesResult.error) throw categoriesResult.error;
        if (active) {
          setData({ householdId: context.householdId, budgets: budgetsResult.data ?? [], categories: categoriesResult.data ?? [] });
          if (!routeBudgetId && budgetsResult.data?.[0]) setBudgetId(budgetsResult.data[0].id);
        }
      } catch (loadError) { if (active) setError(friendlyError(loadError)); }
      finally { if (active) setLoading(false); }
    }
    void load();
    return () => { active = false; };
  }, [routeBudgetId]);

  const availableCategories = data?.categories.filter((category) => category.budget_id === budgetId) ?? [];
  const amountFontSize = amount.length > 10 ? 26 : amount.length > 8 ? 32 : amount.length > 6 ? 40 : 48;

  async function saveExpense() {
    if (!data || saving) return;
    const cleanAmount = amount.trim().replace(',', '.');
    const numericAmount = Number(cleanAmount);
    if (!/^\d+(\.\d{1,2})?$/.test(cleanAmount) || numericAmount <= 0) { setError('Escribe un monto mayor a cero.'); return; }
    if (!budgetId) { setError('Selecciona un rubro.'); return; }
    setError('');
    setSaving(true);
    const { error: insertError } = await supabase.from('expenses').insert({
      household_id: data.householdId,
      budget_id: budgetId,
      category_id: categoryId || null,
      amount: numericAmount,
      description: description.trim() || null,
      spent_on: localDateKey(),
    });
    setSaving(false);
    if (insertError) { setError(friendlyError(insertError)); return; }
    router.back();
  }

  return <>
    <Stack.Screen options={{ title: 'Registrar gasto', presentation: 'modal' }} />
    <View className="flex-1 bg-app-background"><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 18, paddingHorizontal: 18, paddingTop: 16, paddingBottom: 30 }}>
      {loading ? <Card className="items-center gap-3 rounded-3xl bg-app-surface p-8"><ActivityIndicator color="#18181b" /><AppText className="text-sm text-app-muted">Cargando tus rubros…</AppText></Card> : <>
        <Card className="items-center gap-1 rounded-3xl bg-app-surface px-5 py-6"><AppText className="text-xs text-app-muted">Nuevo gasto</AppText><View className="w-full flex-row items-center justify-center"><AppText className="text-2xl font-semibold text-app-muted">$</AppText><TextInput accessibilityLabel="Monto del gasto" className="min-w-0 text-center font-bold text-app-ink" keyboardType="decimal-pad" maxLength={13} onChangeText={setAmount} placeholder="0" placeholderTextColor="#a1a1aa" style={{ width: '78%', fontSize: amountFontSize, flexShrink: 1 }} value={amount} /></View><AppText className="text-xs text-app-muted">{amount ? `Se registrarán ${formatCurrency(amount.replace(',', '.'))}` : 'Ingresa el monto'}</AppText></Card>
        <View className="gap-2"><AppText className="text-xs font-medium text-app-muted">Rubro</AppText><View className="flex-row flex-wrap gap-2">{data?.budgets.map((budget) => { const selected = budgetId === budget.id; return <Pressable key={budget.id} onPress={() => { setBudgetId(budget.id); setCategoryId(''); }} className={`flex-row items-center gap-1.5 rounded-full border px-3 py-2 ${selected ? 'bg-app-ink' : 'border-app-divider bg-app-surface'}`}><View className="h-2 w-2 rounded-full" style={{ backgroundColor: budget.color }} /><AppText className={`text-xs ${selected ? 'font-semibold text-white' : 'text-app-ink'}`}>{budget.name}</AppText></Pressable>; })}</View></View>
        <View className="gap-2"><AppText className="text-xs font-medium text-app-muted">Concepto</AppText><View className="flex-row flex-wrap gap-2">{availableCategories.map((category) => { const selected = category.id === categoryId; return <Pressable key={category.id} onPress={() => setCategoryId(selected ? '' : category.id)} className={`rounded-full px-3 py-2 ${selected ? 'bg-summary-background' : 'bg-app-surface'}`}><AppText className={`text-xs ${selected ? 'font-semibold text-white' : 'text-app-ink'}`}>{category.name}</AppText></Pressable>; })}{availableCategories.length === 0 && <AppText className="text-sm text-app-muted">Agrega conceptos desde Ajustes para clasificarlos aquí.</AppText>}</View></View>
        <View className="gap-2"><AppText className="text-xs font-medium text-app-muted">Descripción</AppText><TextInput accessibilityLabel="Descripción del gasto" className="rounded-2xl border border-app-divider bg-app-surface px-4 py-3.5 text-sm text-app-ink" onChangeText={setDescription} placeholder="Por ejemplo, compra en la tienda" placeholderTextColor="#a1a1aa" value={description} /></View>
        {error ? <AppText accessibilityRole="alert" className="text-sm text-status-over">{error}</AppText> : null}
        <Pressable accessibilityRole="button" disabled={saving || loading} onPress={() => void saveExpense()} className="items-center rounded-2xl bg-summary-background px-4 py-4 disabled:opacity-50"><AppText className="font-semibold text-white">{saving ? 'Guardando…' : 'Guardar gasto'}</AppText></Pressable>
      </>}
    </ScrollView></View>
  </>;
}
