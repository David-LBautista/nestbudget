import DateTimePicker from '@react-native-community/datetimepicker';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useEffect, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View, type TextInputProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { useToast } from '@/components/toast-provider';
import { friendlyError, formatCurrency, getHouseholdContext, localDateKey, monthRange } from '@/lib/household';
import { normalizeMonthKey } from '@/lib/month';
import { supabase } from '@/lib/supabase';

type Budget = { id: string; name: string; color: string; is_savings: boolean };
type Category = { id: string; budget_id: string; name: string; planned_amount: number | string };
type Member = { display_name: string; color: string };
type Expense = { category_id: string | null; amount: number | string };
type ScreenData = { householdId: string; budgets: Budget[]; categories: Category[]; plannedAmounts: Record<string, number>; spentAmounts: Record<string, number>; member: Member | null };

const softColors: Record<string, string> = {
  '#EA580C': '#FFEDD5',
  '#0D9488': '#CCFBF1',
  '#7C3AED': '#EDE9FE',
  '#2563EB': '#DBEAFE',
  '#DB2777': '#FCE7F3',
};

function softColor(color: string) {
  return softColors[color.toUpperCase()] ?? '#F4F4F5';
}

function formatMoney(text: string) {
  const cleaned = text.replace(/[^0-9.]/g, '');
  const decimalWasEntered = cleaned.includes('.');
  const [rawInteger = '', ...rawDecimals] = cleaned.split('.');
  const integer = rawInteger || (decimalWasEntered ? '0' : '');
  const groupedInteger = integer.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const decimals = rawDecimals.join('').slice(0, 2);
  return decimalWasEntered ? `${groupedInteger}.${decimals}` : groupedInteger;
}

function fromIso(value: string) {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day, 12);
}

function toIso(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function offsetDate(value: string, offset: number) {
  const date = fromIso(value);
  date.setDate(date.getDate() + offset);
  return toIso(date);
}

function dateLabel(value: string) {
  const [year, month, day] = value.split('-').map(Number);
  return new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short' }).format(new Date(year, month - 1, day, 12));
}

export default function NewExpenseScreen() {
  const { showToast } = useToast();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ budgetId?: string | string[]; categoryId?: string | string[]; month?: string | string[] }>();
  const routeBudgetId = typeof params.budgetId === 'string' ? params.budgetId : undefined;
  const routeCategoryId = typeof params.categoryId === 'string' ? params.categoryId : undefined;
  const routeMonth = typeof params.month === 'string' ? normalizeMonthKey(params.month) : normalizeMonthKey(undefined);
  const [data, setData] = useState<ScreenData | null>(null);
  const [budgetId, setBudgetId] = useState(routeBudgetId ?? '');
  const [categoryId, setCategoryId] = useState(routeCategoryId ?? '');
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [spentOn, setSpentOn] = useState(() => {
    const today = localDateKey();
    const day = today.slice(-2);
    return `${routeMonth.slice(0, 7)}-${day}`;
  });
  const [showPicker, setShowPicker] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const context = await getHouseholdContext();
        if (!context) throw new Error('Inicia sesión y configura tu hogar para registrar un gasto.');
        const month = routeMonth;
        const { start, end } = monthRange(month);
        const { error: ensureError } = await supabase.rpc('ensure_month_plan', { p_household: context.householdId, p_month: month });
        if (ensureError) throw ensureError;
        const [budgetsResult, categoriesResult, plansResult, expensesResult, memberResult] = await Promise.all([
          supabase.from('budgets').select('id, name, color, is_savings').eq('household_id', context.householdId).eq('archived', false).order('sort_order'),
          supabase.from('budget_categories').select('id, budget_id, name, planned_amount').eq('household_id', context.householdId).order('sort_order'),
          supabase.from('monthly_plans').select('category_id, planned_amount').eq('household_id', context.householdId).eq('month', month),
          supabase.from('expenses').select('category_id, amount').eq('household_id', context.householdId).gte('spent_on', start).lte('spent_on', end),
          supabase.from('household_members').select('display_name, color').eq('household_id', context.householdId).eq('user_id', context.userId).maybeSingle(),
        ]);
        const failure = [budgetsResult, categoriesResult, plansResult, expensesResult, memberResult].find((result) => result.error);
        if (failure?.error) throw failure.error;
        const categories = categoriesResult.data ?? [];
        const plannedAmounts = Object.fromEntries(categories.map((category) => {
          const plan = plansResult.data?.find((row) => row.category_id === category.id);
          return [category.id, Number(plan?.planned_amount ?? category.planned_amount)];
        }));
        const spentAmounts: Record<string, number> = {};
        (expensesResult.data as Expense[] | null)?.forEach((expense) => {
          if (expense.category_id) spentAmounts[expense.category_id] = (spentAmounts[expense.category_id] ?? 0) + Number(expense.amount);
        });
        if (!active) return;
        setData({ householdId: context.householdId, budgets: budgetsResult.data ?? [], categories, plannedAmounts, spentAmounts, member: memberResult.data });
        if (routeCategoryId) {
          const routedCategory = categories.find((category) => category.id === routeCategoryId);
          if (routedCategory) setBudgetId(routedCategory.budget_id);
        } else if (!routeBudgetId && budgetsResult.data?.[0]) {
          setBudgetId(budgetsResult.data[0].id);
        }
      } catch (loadError) {
        if (active) setError(friendlyError(loadError));
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, [routeBudgetId, routeCategoryId, routeMonth]);

  const availableCategories = data?.categories.filter((category) => category.budget_id === budgetId) ?? [];
  const selectedCategory = availableCategories.find((category) => category.id === categoryId);
  const amountValue = Number(amount.replace(/,/g, '').trim()) || 0;
  const planned = selectedCategory ? data?.plannedAmounts[selectedCategory.id] ?? Number(selectedCategory.planned_amount) : 0;
  const spent = selectedCategory ? data?.spentAmounts[selectedCategory.id] ?? 0 : 0;
  const remainingAfterExpense = planned - spent - amountValue;
  const amountMessage = selectedCategory
    ? remainingAfterExpense < 0
      ? `Te pasarás por ${formatCurrency(Math.abs(remainingAfterExpense))} en ${selectedCategory.name}`
      : `Quedan ${formatCurrency(remainingAfterExpense)} en ${selectedCategory.name}`
    : 'Elige un concepto para ver cuánto queda.';
  const amountFontSize = amount.length > 10 ? 26 : amount.length > 8 ? 34 : amount.length > 6 ? 42 : 56;
  const amountInputWidth = amount.length ? Math.min(230, Math.max(40, amount.length * amountFontSize * 0.58 + 12)) : 40;
  const today = localDateKey();
  const yesterday = offsetDate(today, -1);
  const isToday = spentOn === today;
  const isYesterday = spentOn === yesterday;
  const webDateProps = { type: 'date' } as TextInputProps;
  const canSave = Boolean(data && budgetId && categoryId && amount && amountValue > 0 && !saving);

  async function saveExpense() {
    if (!data || saving) return;
    const cleanAmount = amount.replace(/,/g, '').trim();
    const numericAmount = Number(cleanAmount);
    if (!/^\d+(\.\d{0,2})?$/.test(cleanAmount) || numericAmount <= 0) { const message = 'Escribe un monto mayor a cero.'; setError(message); showToast(message, 'error'); return; }
    if (!budgetId) { const message = 'Selecciona un rubro.'; setError(message); showToast(message, 'error'); return; }
    if (!categoryId) { const message = 'Selecciona un concepto.'; setError(message); showToast(message, 'error'); return; }
    setError('');
    setSaving(true);
    try {
      const { error: insertError } = await supabase.from('expenses').insert({
        household_id: data.householdId,
        budget_id: budgetId,
        category_id: categoryId,
        amount: numericAmount,
        description: description.trim() || null,
        spent_on: spentOn,
      }).select('id').single();
      if (insertError) throw insertError;
      showToast('Gasto guardado');
    } catch (saveError) {
      const message = friendlyError(saveError); setError(message); showToast(message, 'error'); return;
    } finally {
      setSaving(false);
    }
    router.back();
  }

  return <>
    <Stack.Screen options={{ headerShown: false, presentation: 'modal' }} />
    <KeyboardAvoidingView className="flex-1 bg-app-background" behavior={Platform.OS === 'ios' ? 'padding' : Platform.OS === 'android' ? 'height' : undefined}>
      <View className="flex-1 bg-app-background">
        <ScrollView keyboardShouldPersistTaps="handled" contentInsetAdjustmentBehavior="never" contentContainerStyle={{ gap: 16, paddingHorizontal: 18, paddingTop: insets.top + 12, paddingBottom: 16 }}>
          <View className="flex-row items-center gap-3">
            <Pressable accessibilityLabel="Cerrar registro de gasto" onPress={() => router.back()} className="h-10 w-10 items-center justify-center rounded-full bg-app-surface">
              <SymbolView name={{ ios: 'xmark', android: 'close', web: 'close' }} size={18} tintColor="#18181b" />
            </Pressable>
            <AppText className="text-lg font-bold text-app-ink">Registrar gasto</AppText>
          </View>
          {data?.member && <View className="flex-row items-center gap-2">
            <View className="h-7 w-7 items-center justify-center rounded-full" style={{ backgroundColor: data.member.color }}><AppText className="text-xs font-semibold text-white">{data.member.display_name.slice(0, 1).toUpperCase()}</AppText></View>
            <AppText className="text-xs text-app-muted">Lo registra {data.member.display_name}</AppText>
          </View>}
          {loading ? <Card className="items-center gap-3 rounded-3xl bg-app-surface p-8"><ActivityIndicator color="#18181b" /><AppText className="text-sm text-app-muted">Cargando tus rubros…</AppText></Card> : <>
            <Card className="items-center gap-1 rounded-3xl bg-app-surface px-5 py-6">
              <View className="w-full flex-row items-center justify-center">
                <AppText className="font-bold" style={{ color: amount ? '#18181b' : '#a1a1aa', fontSize: amountFontSize * 0.78 }}>$</AppText>
                <TextInput
                  accessibilityLabel="Monto del gasto"
                  autoFocus
                  className="min-w-0 text-left font-bold text-app-ink"
                  keyboardType="decimal-pad"
                  maxLength={13}
                  onChangeText={(value) => { setAmount(formatMoney(value)); setError(''); }}
                  placeholder="0"
                  placeholderTextColor="#a1a1aa"
                  style={{ width: amountInputWidth, fontSize: amountFontSize, flexShrink: 1 }}
                  value={amount}
                />
              </View>
              <AppText className={`text-xs ${selectedCategory && remainingAfterExpense < 0 ? 'text-status-over' : 'text-app-muted'}`}>{amountMessage}</AppText>
            </Card>

            <View className="gap-2">
              <AppText className="text-xs font-medium text-app-muted">Rubro</AppText>
              <View className="flex-row flex-wrap gap-2">
                {data?.budgets.map((budget) => {
                  const selected = budgetId === budget.id;
                  const color = budget.color || '#52525b';
                  return <Pressable key={budget.id} onPress={() => { setBudgetId(budget.id); setCategoryId(''); }} className="flex-row items-center gap-1.5 rounded-full border px-3 py-2" style={{ backgroundColor: selected ? softColor(color) : '#ffffff', borderColor: selected ? color : '#e4e4e7' }}>
                    <View className="h-2 w-2 rounded-full" style={{ backgroundColor: color }} />
                    <AppText className={`text-xs ${selected ? 'font-semibold text-app-ink' : 'text-app-ink'}`}>{budget.name}</AppText>
                  </Pressable>;
                })}
              </View>
            </View>

            <View className="gap-2">
              <AppText className="text-xs font-medium text-app-muted">Concepto</AppText>
              <View className="flex-row flex-wrap gap-2">
                {availableCategories.map((category) => {
                  const selected = category.id === categoryId;
                  return <Pressable key={category.id} onPress={() => setCategoryId(selected ? '' : category.id)} className={`rounded-full px-3 py-2 ${selected ? 'bg-summary-background' : 'bg-app-surface'}`}><AppText className={`text-xs ${selected ? 'font-semibold text-white' : 'text-app-ink'}`}>{category.name}</AppText></Pressable>;
                })}
                {availableCategories.length === 0 && <AppText className="text-sm text-app-muted">Agrega conceptos desde Ajustes para clasificarlos aquí.</AppText>}
              </View>
            </View>

            <View className="gap-2">
              <AppText className="text-xs font-medium text-app-muted">Fecha</AppText>
              <View className="flex-row flex-wrap gap-2">
                <Pressable onPress={() => { setSpentOn(today); setShowPicker(false); }} className={`rounded-full px-3.5 py-2 ${isToday ? 'bg-summary-background' : 'bg-app-surface'}`}><AppText className={`text-xs font-medium ${isToday ? 'text-white' : 'text-app-ink'}`}>Hoy</AppText></Pressable>
                <Pressable onPress={() => { setSpentOn(yesterday); setShowPicker(false); }} className={`rounded-full px-3.5 py-2 ${isYesterday ? 'bg-summary-background' : 'bg-app-surface'}`}><AppText className={`text-xs font-medium ${isYesterday ? 'text-white' : 'text-app-ink'}`}>Ayer</AppText></Pressable>
                <Pressable onPress={() => setShowPicker((open) => !open)} className={`rounded-full px-3.5 py-2 ${!isToday && !isYesterday || showPicker ? 'bg-summary-background' : 'bg-app-surface'}`}><AppText className={`text-xs font-medium ${!isToday && !isYesterday || showPicker ? 'text-white' : 'text-app-ink'}`}>{!isToday && !isYesterday ? dateLabel(spentOn) : 'Otra…'}</AppText></Pressable>
              </View>
              {showPicker && Platform.OS === 'web' && <TextInput {...webDateProps} accessibilityLabel="Seleccionar fecha del gasto" className="rounded-xl border border-app-divider bg-app-surface px-3 py-2.5 text-sm text-app-ink" onChangeText={(value) => { if (value) setSpentOn(value); }} value={spentOn} />}
              {showPicker && Platform.OS !== 'web' && <DateTimePicker value={fromIso(spentOn)} mode="date" display={Platform.OS === 'ios' ? 'compact' : 'default'} onChange={(_, value) => { setShowPicker(false); if (value) setSpentOn(toIso(value)); }} />}
            </View>

            <View className="gap-2">
              <AppText className="text-xs font-medium text-app-muted">Descripción</AppText>
              <TextInput accessibilityLabel="Descripción del gasto" className="rounded-2xl border border-app-divider bg-app-surface px-4 py-3.5 text-sm text-app-ink" onChangeText={setDescription} placeholder="Por ejemplo, compra en la tienda" placeholderTextColor="#a1a1aa" value={description} />
            </View>
            {error ? <AppText accessibilityRole="alert" className="text-sm text-status-over">{error}</AppText> : null}
          </>}
        </ScrollView>
        {!loading && <View className="bg-app-background px-[18px] pt-2" style={{ paddingBottom: Math.max(insets.bottom, 12) }}>
          <Pressable accessibilityRole="button" accessibilityState={{ disabled: !canSave }} disabled={!canSave} onPress={() => void saveExpense()} className="items-center rounded-2xl bg-summary-background px-4 py-4 opacity-40 disabled:opacity-40" style={{ opacity: canSave ? 1 : 0.4 }}>
            <AppText className="font-semibold text-white">{saving ? 'Guardando…' : 'Guardar gasto'}</AppText>
          </Pressable>
        </View>}
      </View>
    </KeyboardAvoidingView>
  </>;
}
