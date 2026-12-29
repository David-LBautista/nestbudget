import { Link, router, Stack, useLocalSearchParams } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';

import { MonthSelector } from '@/components/month-selector';
import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { ProgressBar } from '@/components/ui/progress-bar';
import { friendlyError, formatCurrency, getHouseholdContext, monthRange } from '@/lib/household';
import { currentMonthKey } from '@/lib/month';
import { supabase } from '@/lib/supabase';

type Category = { id: string; name: string; planned_amount: number | string; sort_order: number };
type Expense = { id: string; amount: number | string; description: string | null; spent_on: string; category_id: string | null; user_id: string; member?: { display_name: string; color: string } | null };
type Budget = { id: string; name: string; color: string; is_savings: boolean; goal_amount: number | null };

export default function DepartmentDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [month, setMonth] = useState(currentMonthKey());
  const [state, setState] = useState<{ status: 'loading' } | { status: 'empty' } | { status: 'error'; message: string } | { status: 'ready'; budget: Budget; categories: Category[]; expenses: Expense[] }>({ status: 'loading' });
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let active = true;
    async function load() {
      setState({ status: 'loading' });
      try {
        const context = await getHouseholdContext();
        if (!context) { if (active) setState({ status: 'empty' }); return; }
        const { error: ensureError } = await supabase.rpc('ensure_month_plan', { p_household: context.householdId, p_month: month });
        if (ensureError) throw ensureError;
        const { start, end } = monthRange(month);
        const [budgetResult, categoriesResult, expensesResult, membersResult] = await Promise.all([
          supabase.from('budgets').select('id, name, color, is_savings, goal_amount').eq('id', id).maybeSingle(),
          supabase.from('budget_categories').select('id, name, planned_amount, sort_order').eq('budget_id', id).order('sort_order'),
          supabase.from('expenses').select('id, amount, description, spent_on, category_id, user_id').eq('budget_id', id).gte('spent_on', start).lte('spent_on', end).order('spent_on', { ascending: false }),
          supabase.from('household_members').select('user_id, display_name, color').eq('household_id', context.householdId),
        ]);
        const plansResult = await supabase.from('monthly_plans').select('category_id, planned_amount').eq('household_id', context.householdId).eq('month', month);
        const failure = [budgetResult, categoriesResult, expensesResult, membersResult, plansResult].find((result) => result.error);
        if (failure?.error) throw failure.error;
        if (!budgetResult.data) { if (active) setState({ status: 'empty' }); return; }
        const memberMap = new Map((membersResult.data ?? []).map((member) => [member.user_id, member]));
        const expenses = (expensesResult.data ?? []).map((expense) => ({ ...expense, member: memberMap.get(expense.user_id) ?? null }));
        const plans = new Map((plansResult.data ?? []).map((plan) => [plan.category_id, Number(plan.planned_amount)]));
        const categories = (categoriesResult.data ?? []).map((category) => ({ ...category, planned_amount: plans.get(category.id) ?? category.planned_amount }));
        if (active) setState({ status: 'ready', budget: budgetResult.data, categories, expenses });
      } catch (error) { if (active) setState({ status: 'error', message: friendlyError(error) }); }
    }
    void load();
    return () => { active = false; };
  }, [id, month, reload]);

  const budget = state.status === 'ready' ? state.budget : null;
  const categories = state.status === 'ready' ? state.categories : [];
  const expenses = state.status === 'ready' ? state.expenses : [];
  const totals = new Map<string, number>();
  expenses.forEach((expense) => { if (expense.category_id) totals.set(expense.category_id, (totals.get(expense.category_id) ?? 0) + Number(expense.amount)); });
  const totalSpent = expenses.reduce((sum, expense) => sum + Number(expense.amount), 0);
  const totalPlanned = categories.reduce((sum, category) => sum + Number(category.planned_amount), 0);
  const colors = budget?.name === 'Casa La Perla' ? { strong: budget.color, soft: '#ffedd5' } : budget?.name === 'Yo en Veracruz' ? { strong: budget.color, soft: '#ccfbf1' } : { strong: budget?.color ?? '#7c3aed', soft: '#ede9fe' };

  return <>
    <Stack.Screen options={{ headerShown: false }} />
    <View className="flex-1 bg-app-background">
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ gap: 16, paddingHorizontal: 18, paddingBottom: 30, paddingTop: 8 }}>
        <MonthSelector month={month} onMonthChange={setMonth} onBack={() => router.canGoBack() ? router.back() : router.replace('/')} />
        {state.status === 'loading' && <Card className="items-center gap-3 rounded-3xl bg-app-surface p-8"><ActivityIndicator color="#18181b" /><AppText className="text-sm text-app-muted">Cargando rubro…</AppText></Card>}
        {state.status === 'empty' && <Card className="rounded-3xl bg-app-surface p-4"><AppText className="text-app-muted">No encontramos este rubro en tu hogar.</AppText></Card>}
        {state.status === 'error' && <Card className="gap-3 rounded-3xl bg-app-surface p-4"><AppText className="font-semibold text-app-ink">No pudimos cargar este rubro</AppText><AppText className="text-sm text-app-muted">{state.message}</AppText><Pressable onPress={() => setReload((value) => value + 1)} className="self-start rounded-xl bg-summary-background px-4 py-2.5"><AppText className="text-sm font-semibold text-white">Reintentar</AppText></Pressable></Card>}
        {state.status === 'ready' && <>
          <Card className="gap-4 rounded-3xl bg-app-surface p-4">
            <View className="flex-row items-start justify-between"><View><AppText className="text-xs text-app-muted">Restan</AppText><AppText className="text-3xl font-bold text-app-ink">{formatCurrency(totalPlanned - totalSpent)}</AppText></View><View className="items-end"><AppText className="text-xs text-app-muted">{formatCurrency(totalSpent)} de</AppText><AppText className="text-sm font-semibold text-app-ink">{formatCurrency(totalPlanned)}</AppText></View></View>
            <View className="h-2 overflow-hidden rounded-full bg-app-background"><View className="h-full rounded-full" style={{ width: `${Math.min(100, totalPlanned ? totalSpent / totalPlanned * 100 : 0)}%`, backgroundColor: colors.strong }} /></View>
            <AppText className="text-sm font-semibold text-app-ink">Conceptos planeados por mes</AppText>
            {categories.map((category) => {
              const spent = totals.get(category.id) ?? 0;
              const planned = Number(category.planned_amount);
              const percent = planned ? spent / planned * 100 : 0;
              const over = percent > 100;
              const near = percent >= 80 && !over;
              return <View key={category.id} className="gap-1.5"><View className="flex-row justify-between gap-3"><AppText className="flex-1 text-sm text-app-ink">{category.name}</AppText><AppText className="text-xs font-semibold text-app-ink">{formatCurrency(spent)} <AppText className="font-normal text-app-muted">/ {formatCurrency(planned)}</AppText></AppText></View><ProgressBar value={percent} colorClassName={over ? 'bg-status-over-bar' : near ? 'bg-status-near-bar' : 'bg-status-good-bar'} />{over && <AppText className="text-xs text-status-over">Se pasaron por {formatCurrency(spent - planned)}</AppText>}</View>;
            })}
            {categories.length === 0 && <AppText className="text-sm text-app-muted">Todavía no hay conceptos en este rubro.</AppText>}
            {categories.length > 4 && <Link href={{ pathname: '/plan', params: { month } }} asChild><Pressable className="items-center border-t border-app-divider pt-3"><AppText className="text-sm font-medium text-app-muted">Editar el plan completo</AppText></Pressable></Link>}
          </Card>
          <View className="flex-row items-center justify-between"><AppText className="text-base font-bold text-app-ink">Últimos gastos</AppText><Link href={{ pathname: '/expenses/new', params: { budgetId: id } }} asChild><Pressable className="flex-row items-center gap-1"><SymbolView name={{ ios: 'plus', android: 'add', web: 'add' }} size={16} tintColor={colors.strong} /><AppText className="text-sm font-semibold" style={{ color: colors.strong }}>Agregar</AppText></Pressable></Link></View>
          <Card className="gap-3 rounded-3xl bg-app-surface p-3">{expenses.slice(0, 8).map((expense) => <View key={expense.id} className="flex-row items-center gap-3"><View className="h-9 w-9 items-center justify-center rounded-full" style={{ backgroundColor: expense.member?.color ?? colors.soft }}><AppText className="text-xs font-bold text-white">{expense.member?.display_name.slice(0, 1) ?? '•'}</AppText></View><View className="min-w-0 flex-1"><AppText className="text-sm font-medium text-app-ink">{expense.description || 'Gasto'}</AppText><AppText className="text-xs text-app-muted">{categories.find((category) => category.id === expense.category_id)?.name ?? 'Sin concepto'} · {expense.spent_on}</AppText></View><AppText className="text-sm font-semibold text-app-ink">{formatCurrency(expense.amount)}</AppText></View>)}{expenses.length === 0 && <AppText className="text-sm text-app-muted">Todavía no hay gastos este mes.</AppText>}</Card>
        </>}
      </ScrollView>
    </View>
  </>;
}
