import { Link, Stack, router, useFocusEffect } from 'expo-router';
import { Image } from 'expo-image';
import { SymbolView } from 'expo-symbols';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BottomNavigation } from '@/components/bottom-navigation';
import { BudgetCard } from '@/components/budget-card';
import { HomeHeader } from '@/components/home-header';
import { IncomeCard } from '@/components/income-card';
import { useMonth } from '@/components/month-provider';
import { useHousehold } from '@/hooks/use-household';
import { usePlanTotals } from '@/hooks/use-plan-totals';
import { StartMonthCard } from '@/components/start-month-card';
import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { ProgressBar } from '@/components/ui/progress-bar';
import { friendlyError, formatCurrency, getHouseholdContext, monthRange } from '@/lib/household';
import { getMonthLabel } from '@/lib/month';
import { supabase } from '@/lib/supabase';

type Member = { user_id: string; display_name: string; color: string };
type Budget = { id: string; name: string; color: string; icon: string | null; is_savings: boolean; sort_order: number; goal_amount: number | null };
type Category = { id: string; budget_id: string; name: string; planned_amount: number | string; sort_order: number };
type Expense = { budget_id: string; amount: number | string };
type Income = { user_id: string; amount: number | string };
type MonthSummary = { carryover: number | string; income: number | string; planned: number | string; spent: number | string; unassigned: number | string };
type DashboardData = { currentUserId: string; members: Member[]; budgets: Budget[]; categories: Category[]; plans: { category_id: string; planned_month: number | string }[]; expenses: Expense[]; savingsBalances: { budget_id: string; total: number | string }[]; incomes: Income[]; summary: MonthSummary | null };

const fallbackDepartmentColors: Record<string, { strong: string; soft: string; icon: string }> = {
  'Casa La Perla': { strong: '#ea580c', soft: '#ffedd5', icon: 'house.fill' },
  'Yo en Veracruz': { strong: '#0d9488', soft: '#ccfbf1', icon: 'briefcase.fill' },
  Ahorro: { strong: '#7c3aed', soft: '#ede9fe', icon: 'dollarsign.circle.fill' },
};

function departmentColor(name: string) {
  return fallbackDepartmentColors[name] ?? { strong: '#52525b', soft: '#f4f4f5', icon: 'square.grid.2x2.fill' };
}

function departmentSoftColor(color: string) {
  const palette: Record<string, string> = {
    '#EA580C': '#FFEDD5', '#0D9488': '#CCFBF1', '#7C3AED': '#EDE9FE',
    '#2563EB': '#DBEAFE', '#DB2777': '#FCE7F3',
  };
  return palette[color.toUpperCase()] ?? '#F4F4F5';
}

export default function Index() {
  const insets = useSafeAreaInsets();
  const { month, setMonth } = useMonth();
  const household = useHousehold();
  const planTotals = usePlanTotals(household.householdId, month);
  const [state, setState] = useState<{ status: 'loading' } | { status: 'no-household' } | { status: 'error'; message: string } | { status: 'ready'; data: DashboardData }>({ status: 'loading' });

  const load = useCallback(async () => {
    try {
      const context = await getHouseholdContext();
      if (!context) {
        const { data, error } = await supabase.auth.getSession();
        if (error) throw error;
        if (!data.session) { router.replace('/login'); return; }
        setState({ status: 'no-household' });
        return;
      }
      const { error: ensureError } = await supabase.rpc('ensure_month_plan', { p_household: context.householdId, p_month: month });
      if (ensureError) throw ensureError;
      const { start, end } = monthRange(month);
      const results = await Promise.all([
        supabase.from('household_members').select('user_id, display_name, color').eq('household_id', context.householdId),
        supabase.from('budgets').select('id, name, color, icon, is_savings, sort_order, goal_amount').eq('household_id', context.householdId).eq('archived', false).order('sort_order'),
        supabase.from('budget_categories').select('id, budget_id, name, planned_amount, sort_order').eq('household_id', context.householdId).order('sort_order'),
        supabase.from('monthly_plan_totals').select('category_id, planned_month').eq('household_id', context.householdId).eq('month', month),
        supabase.from('expenses').select('budget_id, amount').eq('household_id', context.householdId).gte('spent_on', start).lte('spent_on', end),
        supabase.from('monthly_incomes').select('user_id, amount').eq('household_id', context.householdId).eq('month', month),
        supabase.rpc('month_summary', { p_household: context.householdId, p_month: month }),
      ]);
      const failed = results.find((result) => result.error);
      if (failed?.error) throw failed.error;
      const savingsIds = (results[1].data ?? []).filter((budget) => budget.is_savings).map((budget) => budget.id);
      const savingsResult = savingsIds.length
        ? await supabase.from('monthly_spending').select('budget_id, total').eq('household_id', context.householdId).in('budget_id', savingsIds)
        : { data: [], error: null };
      if (savingsResult.error) throw savingsResult.error;
      setState({ status: 'ready', data: {
        currentUserId: context.userId, members: results[0].data ?? [], budgets: results[1].data ?? [], categories: results[2].data ?? [],
        plans: results[3].data ?? [], expenses: results[4].data ?? [], savingsBalances: savingsResult.data ?? [], incomes: results[5].data ?? [], summary: results[6].data?.[0] ?? null,
      } });
    } catch (error) {
      setState({ status: 'error', message: friendlyError(error) });
    }
  }, [month]);

  useFocusEffect(useCallback(() => {
    void load();
  }, [load]));

  const data = state.status === 'ready' ? state.data : null;
  const currentMemberName = data?.members.find((member) => member.user_id === data.currentUserId)?.display_name;
  const totalIncome = Number(data?.summary?.income ?? data?.incomes.reduce((sum, income) => sum + Number(income.amount), 0) ?? 0);
  const totalSpent = Number(data?.summary?.spent ?? data?.expenses.reduce((sum, expense) => sum + Number(expense.amount), 0) ?? 0);
  const planAmounts = new Map((data?.plans ?? []).map((plan) => [plan.category_id, Number(plan.planned_month)]));
  const sharedPlanAmounts = new Map(planTotals.items.map((plan) => [plan.category_id, Number(plan.planned_month)]));
  const activeBudgetIds = new Set(data?.budgets.map((budget) => budget.id) ?? []);
  const activeCategories = data?.categories.filter((category) => activeBudgetIds.has(category.budget_id)) ?? [];
  const categoryPlanTotal = activeCategories.reduce((sum, category) => sum + (sharedPlanAmounts.get(category.id) ?? planAmounts.get(category.id) ?? Number(category.planned_amount)), 0);
  const totalPlanned = categoryPlanTotal;
  const hasIncome = totalIncome > 0;
  const hasPlan = activeCategories.length > 0 && activeCategories.every((category) => (planAmounts.get(category.id) ?? Number(category.planned_amount)) > 0);
  const hasExpense = totalSpent > 0;
  const isSetup = !hasIncome || !hasPlan;
  const carryover = Number(data?.summary?.carryover ?? 0);
  const remaining = totalPlanned - totalSpent;
  const unassigned = Number(data?.summary?.unassigned ?? carryover + totalIncome - totalPlanned);
  const hasUnassignedGap = unassigned < 0;
  const budgetSpending = new Map<string, number>();
  data?.expenses.forEach((expense) => budgetSpending.set(expense.budget_id, (budgetSpending.get(expense.budget_id) ?? 0) + Number(expense.amount)));
  const savingsBalances = new Map<string, number>();
  data?.savingsBalances.forEach((row) => savingsBalances.set(row.budget_id, (savingsBalances.get(row.budget_id) ?? 0) + Number(row.total)));
  const incomesByUser = new Map<string, number>();
  data?.incomes.forEach((income) => incomesByUser.set(income.user_id, (incomesByUser.get(income.user_id) ?? 0) + Number(income.amount)));

  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <View className="flex-1 bg-app-background">
        <ScrollView className="flex-1" contentInsetAdjustmentBehavior="never" contentContainerStyle={{ gap: 16, paddingHorizontal: 18, paddingBottom: state.status === 'no-household' ? 24 : 120, paddingTop: state.status === 'no-household' ? Math.max(insets.top, 16) + 12 : Math.max(insets.top, 16) + 12, flexGrow: state.status === 'no-household' ? 1 : undefined, justifyContent: state.status === 'no-household' ? 'center' : undefined }}>
          {state.status !== 'no-household' && <HomeHeader
            name={currentMemberName}
            members={data?.members ?? []}
            month={month}
            onMonthChange={setMonth}
            dailyBudget={remaining > 0 ? remaining / Math.max(1, new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0).getDate() - new Date().getDate()) : 0}
          />}

          {state.status === 'loading' && <Card className="items-center gap-3 rounded-3xl bg-app-surface p-8"><ActivityIndicator color="#18181b" /><AppText className="text-sm text-app-muted">Cargando el resumen del mes…</AppText></Card>}
          {state.status === 'error' && <Card className="gap-3 rounded-3xl bg-app-surface p-4"><AppText className="font-semibold text-app-ink">No pudimos cargar el resumen</AppText><AppText className="text-sm text-app-muted">{state.message}</AppText><Pressable onPress={() => void load()} className="self-start rounded-xl bg-summary-background px-4 py-2.5"><AppText className="text-sm font-semibold text-white">Reintentar</AppText></Pressable></Card>}
          {state.status === 'no-household' && <Card className="items-center overflow-hidden rounded-[28px] bg-app-surface px-5 pb-6 pt-5">
            <Image
              source={require('@/public/home_settings.svg')}
              accessibilityLabel="Ilustración para configurar el hogar"
              contentFit="contain"
              style={{ width: '100%', height: 220 }}
            />
            <View className="w-full items-center gap-2 pt-2">
              <AppText className="text-center text-xl font-bold text-app-ink">Todo empieza en casa</AppText>
              <AppText className="max-w-[280px] text-center text-sm leading-5 text-app-muted">
                Crea un hogar compartido o únete con un código de invitación.
              </AppText>
            </View>
            <Pressable onPress={() => router.push('/welcome')} className="mt-5 w-full items-center rounded-2xl bg-summary-background px-5 py-3.5 active:opacity-80">
              <AppText className="text-sm font-semibold text-white">Continuar</AppText>
            </Pressable>
          </Card>}

          {state.status === 'ready' && <>
            {isSetup ? <StartMonthCard
              monthName={getMonthLabel(month).split(' de ')[0].toLowerCase()}
              steps={[
                { label: 'Registra los ingresos', done: hasIncome, cta: 'Registrar ingresos', onPress: () => router.push('/incomes') },
                { label: 'Asigna el plan a cada rubro', done: hasPlan, cta: 'Asignar plan', onPress: () => router.push({ pathname: '/plan', params: { month } }) },
                { label: 'Registra tu primer gasto', done: hasExpense, cta: 'Registrar gasto', onPress: () => router.push({ pathname: '/expenses/new', params: { month } }) },
              ]}
            /> : <Card className="gap-3 rounded-[28px] bg-summary-background px-5 py-5">
              <AppText className="text-sm text-summary-muted">Les queda este mes</AppText>
              <AppText className="text-[38px] font-bold leading-[42px] tracking-tight text-white">{formatCurrency(remaining)}</AppText>
              <AppText className="text-sm text-summary-muted">de {formatCurrency(totalPlanned)} presupuestados</AppText>
              {carryover > 0 && <AppText className="text-xs text-summary-muted">Saldo anterior {formatCurrency(carryover)}</AppText>}
              {hasUnassignedGap && <View className="rounded-xl bg-[#F59E0B]/20 px-3 py-2.5"><AppText className="text-xs font-medium text-amber-100">Faltan {formatCurrency(Math.abs(unassigned))} de ingresos para cubrir el plan del mes</AppText></View>}
              <ProgressBar value={totalPlanned ? totalSpent / totalPlanned * 100 : 0} colorClassName="bg-white" trackClassName="bg-[#3f3f46]" />
              <View className="flex-row items-center justify-between">
                <AppText className="text-sm text-summary-muted">Gastado <AppText className="font-semibold text-white">{formatCurrency(totalSpent)}</AppText></AppText>
                {unassigned >= 0 && <AppText className="text-sm text-summary-muted">Sin asignar <AppText className="font-semibold text-white">{formatCurrency(unassigned)}</AppText></AppText>}
              </View>
            </Card>}
            {!isSetup && <View className="flex-row gap-3">
              {(state.data.members.length ? state.data.members : [{ user_id: 'david', display_name: 'David', color: '#2563EB' }, { user_id: 'esposa', display_name: 'Esposa', color: '#DB2777' }]).map((member) => <IncomeCard key={member.user_id} owner={member.display_name} amount={formatCurrency(incomesByUser.get(member.user_id) ?? 0)} colorClassName="bg-app-muted" color={member.color} />)}
            </View>}
            <View className="flex-row items-center justify-between pt-1"><AppText className="text-base font-bold text-app-ink">Rubros</AppText><Link href={{ pathname: '/plan', params: { month } }} asChild><Pressable className="rounded-full px-2 py-1"><AppText className="text-sm font-semibold text-app-muted">Editar plan</AppText></Pressable></Link></View>
            {state.data.budgets.length === 0 && <Card className="rounded-3xl bg-app-surface p-4"><AppText className="text-sm text-app-muted">Agrega un rubro para comenzar a planear.</AppText></Card>}
            <View className="gap-2.5">{state.data.budgets.map((budget) => {
              const colors = departmentColor(budget.name);
                const displayColor = budget.name === 'Casa La Perla'
                  ? '#EA580C'
                  : budget.name === 'Yo en Veracruz'
                    ? '#0D9488'
                    : budget.color;
              const spent = budgetSpending.get(budget.id) ?? 0;
              const fundTotal = savingsBalances.get(budget.id) ?? 0;
              const planned = state.data.categories.filter((category) => category.budget_id === budget.id).reduce((sum, category) => sum + (planAmounts.get(category.id) ?? Number(category.planned_amount)), 0);
              const percent = planned > 0 ? spent / planned * 100 : 0;
              const near = percent >= 80 && percent <= 100;
              const over = percent > 100;
              const barClass = over ? 'bg-status-over-bar' : near ? 'bg-status-near-bar' : '';
              const status = budget.is_savings ? 'por apartar' : over ? `se pasó por ${formatCurrency(spent - planned)}` : near ? 'cerca del límite' : 'restan';
              const iconName = colors.icon as 'house.fill' | 'briefcase.fill' | 'dollarsign.circle.fill' | 'square.grid.2x2.fill';
              return <BudgetCard key={budget.id} href={`/rubros/${budget.id}`} name={budget.name} icon={<SymbolView name={{ ios: iconName, android: budget.is_savings ? 'savings' : 'home', web: budget.is_savings ? 'savings' : 'home' }} size={20} tintColor={displayColor || colors.strong} />} iconClassName="bg-app-background" iconBackgroundColor={departmentSoftColor(displayColor)} barClassName={barClass} barColor={!over && !near ? displayColor : undefined} leftLabel={budget.is_savings && budget.goal_amount ? `${formatCurrency(fundTotal)} de ${formatCurrency(budget.goal_amount)}` : `${formatCurrency(spent)} de ${formatCurrency(planned)}`} amount={formatCurrency(budget.is_savings ? planned : planned - spent)} status={status} statusClassName={over ? 'text-status-over' : near ? 'text-status-near' : 'text-status-good'} progress={budget.is_savings && budget.goal_amount ? fundTotal / Number(budget.goal_amount) * 100 : percent} />;
            })}</View>
          </>}
        </ScrollView>
        {state.status !== 'no-household' && <BottomNavigation />}
      </View>
    </>
  );
}
