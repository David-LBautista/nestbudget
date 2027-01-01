import { Link, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, TextInput, View } from 'react-native';
import { SymbolView } from 'expo-symbols';
import { SafeAreaView } from 'react-native-safe-area-context';

import { MonthSelector } from '@/components/month-selector';
import { BottomSheet } from '@/components/bottom-sheet';
import { useMonth } from '@/components/month-provider';
import { useHousehold } from '@/hooks/use-household';
import { usePlanTotals } from '@/hooks/use-plan-totals';
import { useToast } from '@/components/toast-provider';
import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { currentMonthKey, normalizeMonthKey } from '@/lib/month';
import { friendlyError, formatCurrency } from '@/lib/household';
import { supabase } from '@/lib/supabase';

type PlanItem = { id: string; category_id: string; planned_amount: number | string; amount: number | string; planned_month: number | string; period: 'monthly' | 'weekly'; due_day: number | null; category: { name: string; sort_order: number; budget: { name: string; color: string; sort_order: number } } };
type MonthSummary = { carryover: number | string; income: number | string; planned: number | string; unassigned: number | string };
type PlanState = { status: 'loading' } | { status: 'signed-out' | 'no-household' } | { status: 'error'; message: string } | { status: 'ready'; householdId: string; items: PlanItem[]; summary: MonthSummary | null };
type Group = { name: string; color: string; sortOrder: number; items: PlanItem[] };

function mondaysInMonth(month: string) {
  const date = new Date(`${month}-01T12:00:00`);
  const year = date.getFullYear();
  const monthIndex = date.getMonth();
  const lastDay = new Date(year, monthIndex + 1, 0).getDate();
  let mondays = 0;
  for (let day = 1; day <= lastDay; day += 1) {
    if (new Date(year, monthIndex, day).getDay() === 1) mondays += 1;
  }
  return mondays;
}

function groupItems(items: PlanItem[]) {
  const groups = new Map<string, Group>();
  for (const item of items) {
    const budget = item.category.budget;
    const group = groups.get(budget.name) ?? { name: budget.name, color: budget.color, sortOrder: budget.sort_order, items: [] };
    group.items.push(item);
    groups.set(budget.name, group);
  }
  return [...groups.values()].map((group) => ({ ...group, items: group.items.sort((a, b) => a.category.sort_order - b.category.sort_order) })).sort((a, b) => a.sortOrder - b.sortOrder);
}

export default function MonthlyPlanScreen() {
  const { showToast } = useToast();
  const params = useLocalSearchParams<{ month?: string | string[] }>();
  const routeMonth = typeof params.month === 'string' ? params.month : undefined;
  const sharedMonth = useMonth();
  const [month, setMonth] = useState(() => normalizeMonthKey(routeMonth ?? sharedMonth.month));
  const household = useHousehold();
  const planTotals = usePlanTotals(household.householdId, month);
  const [screen, setScreen] = useState<PlanState>({ status: 'loading' });
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { setMonth(normalizeMonthKey(routeMonth ?? currentMonthKey())); }, [routeMonth]);
  useEffect(() => {
    let active = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setScreen({ status: 'loading' }); setDrafts({}); setErrors({});
    async function load() {
      try {
        const { data: auth, error: authError } = await supabase.auth.getUser();
        if (authError) throw authError;
        if (!auth.user) { if (active) setScreen({ status: 'signed-out' }); return; }
        const { data: member, error: memberError } = await supabase.from('household_members').select('household_id').eq('user_id', auth.user.id).limit(1).maybeSingle();
        if (memberError) throw memberError;
        if (!member) { if (active) setScreen({ status: 'no-household' }); return; }
        const householdId = member.household_id as string;
        const { error: ensureError } = await supabase.rpc('ensure_month_plan', { p_household: householdId, p_month: month });
        if (ensureError) throw ensureError;
        const [plansResult, summaryResult] = await Promise.all([
          supabase.from('monthly_plan_totals').select('category_id, amount, planned_month, period, due_day, category:budget_categories!inner(id, name, sort_order, budget:budgets!inner(name, color, sort_order))').eq('household_id', householdId).eq('month', month),
          supabase.rpc('month_summary', { p_household: householdId, p_month: month }),
        ]);
        if (plansResult.error) throw plansResult.error;
        if (summaryResult.error) throw summaryResult.error;
        const items = ((plansResult.data ?? []) as unknown as (Omit<PlanItem, 'id' | 'planned_amount'> & { category: PlanItem['category'] & { id: string } })[]).map((item) => ({
          ...item,
          id: item.category.id,
          planned_amount: item.amount,
        })).sort((a, b) => a.category.budget.sort_order - b.category.budget.sort_order || a.category.sort_order - b.category.sort_order);
        if (active) setScreen({ status: 'ready', householdId, items, summary: summaryResult.data?.[0] ?? null });
      } catch (error) { if (active) setScreen({ status: 'error', message: friendlyError(error) }); }
    }
    void load();
    return () => { active = false; };
  }, [month, reload]);

  async function saveItem(item: PlanItem, includeFuture: boolean) {
    if (screen.status !== 'ready' || savingId) return;
    const raw = (drafts[item.id] ?? String(item.planned_amount)).trim().replace(',', '.');
    if (!/^\d+(\.\d{0,2})?$/.test(raw)) { const message = 'Escribe un monto válido, por ejemplo 4,500.'; setErrors((current) => ({ ...current, [item.id]: message })); showToast(message, 'error'); return; }
    setSavingId(item.id); setErrors((current) => ({ ...current, [item.id]: '' }));
    try {
      const base = supabase.from('monthly_plans').update({ planned_amount: Number(raw), updated_at: new Date().toISOString() }).eq('household_id', screen.householdId).eq('category_id', item.category_id);
      const { data, error } = await (includeFuture ? base.gte('month', month) : base.eq('month', month)).select('id, month, planned_amount');
      if (error) throw error;
      const currentPlan = data.find((plan) => plan.month === month);
      if (!currentPlan) throw new Error('No encontramos el plan de este mes para guardar.');
      setScreen((current) => {
        if (current.status !== 'ready') return current;
        const items = current.items.map((plan) => plan.id === item.id
          ? {
              ...plan,
              planned_amount: Number(currentPlan.planned_amount),
              amount: Number(currentPlan.planned_amount),
              planned_month: plan.period === 'weekly'
                ? Number(currentPlan.planned_amount) * mondaysInMonth(month)
                : Number(currentPlan.planned_amount),
            }
          : plan);
        const plannedTotal = items.reduce((sum, plan) => sum + Number(plan.planned_month), 0);
        const summary = current.summary ? {
          ...current.summary,
          planned: plannedTotal,
          unassigned: Number(current.summary.carryover) + Number(current.summary.income) - plannedTotal,
        } : null;
        return { ...current, items, summary };
      });
      setDrafts((current) => { const next = { ...current }; delete next[item.id]; return next; });
      showToast(includeFuture ? 'Plan actualizado para este mes y los siguientes' : 'Plan del mes actualizado');
    } catch (error) { const message = friendlyError(error); setErrors((current) => ({ ...current, [item.id]: message })); showToast(message, 'error'); }
    finally { setSavingId(null); }
  }

  const groups = screen.status === 'ready' ? groupItems(screen.items) : [];
  const planned = planTotals.items.length > 0
    ? planTotals.items.reduce((sum, item) => sum + Number(item.planned_month), 0)
    : screen.status === 'ready'
      ? screen.items.reduce((sum, item) => sum + Number(item.planned_month), 0)
      : 0;

  return <><Stack.Screen options={{ headerShown: false }} /><SafeAreaView edges={['top']} className="flex-1 bg-app-background"><ScrollView keyboardShouldPersistTaps="handled" contentInsetAdjustmentBehavior="never" contentContainerStyle={{ gap: 14, paddingHorizontal: 18, paddingTop: 12, paddingBottom: 120 }}>
    <MonthSelector month={month} onMonthChange={setMonth} />
    {screen.status === 'ready' && <Card className="gap-3 rounded-3xl bg-summary-background p-4"><View className="flex-row justify-between"><View><AppText className="text-xs text-summary-muted">Ingresos</AppText><AppText className="text-base font-bold text-white">{formatCurrency(screen.summary?.income ?? 0)}</AppText></View><View className="items-end"><AppText className="text-xs text-summary-muted">Planeado · {screen.items.length} conceptos</AppText><AppText className="text-base font-bold text-white">{formatCurrency(planned)}</AppText></View></View><View className="flex-row justify-between border-t border-[#3f3f46] pt-2"><AppText className="text-xs text-summary-muted">Saldo anterior {formatCurrency(screen.summary?.carryover ?? 0)}</AppText><AppText className="text-xs font-semibold text-white">Sin asignar {formatCurrency(screen.summary?.unassigned ?? Number(screen.summary?.income ?? 0) - planned)}</AppText></View></Card>}
    <Card className="gap-1 rounded-2xl bg-app-surface p-4"><AppText className="text-sm font-semibold text-app-ink">Todos los conceptos se editan por mes</AppText><AppText className="text-sm leading-5 text-app-muted">Un mes nuevo copia el plan más reciente. Decide si el cambio aplica a este mes o también a los siguientes.</AppText></Card>
    {screen.status === 'loading' && <Card className="items-center gap-3 rounded-3xl bg-app-surface p-8"><ActivityIndicator color="#18181b" /><AppText className="text-sm text-app-muted">Cargando el plan…</AppText></Card>}
    {screen.status === 'signed-out' && <Card className="gap-3 rounded-3xl bg-app-surface p-4"><AppText className="font-semibold text-app-ink">Inicia sesión para editar el plan</AppText><Link href="/login" asChild><Pressable className="self-start rounded-xl bg-summary-background px-4 py-3"><AppText className="text-sm font-semibold text-white">Iniciar sesión</AppText></Pressable></Link></Card>}
    {screen.status === 'no-household' && <Card className="gap-3 rounded-3xl bg-app-surface p-4"><AppText className="font-semibold text-app-ink">Todavía no hay un hogar</AppText><Link href="/welcome" asChild><Pressable className="self-start rounded-xl bg-summary-background px-4 py-3"><AppText className="text-sm font-semibold text-white">Configurar hogar</AppText></Pressable></Link></Card>}
    {screen.status === 'error' && <Card className="gap-3 rounded-3xl bg-app-surface p-4"><AppText className="font-semibold text-app-ink">No pudimos cargar el plan</AppText><AppText className="text-sm text-app-muted">{screen.message}</AppText><Pressable onPress={() => setReload((value) => value + 1)} className="self-start rounded-xl bg-summary-background px-4 py-2.5"><AppText className="text-sm font-semibold text-white">Reintentar</AppText></Pressable></Card>}
    {screen.status === 'ready' && screen.items.length === 0 && <Card className="rounded-3xl bg-app-surface p-4"><AppText className="text-sm text-app-muted">Agrega conceptos en Ajustes para editar el plan de este mes.</AppText></Card>}
    {groups.map((group) => <Card key={group.name} className="overflow-hidden rounded-3xl bg-app-surface p-4"><View className="mb-1 flex-row items-center gap-2"><View className="h-3 w-3 rounded-full" style={{ backgroundColor: group.color }} /><AppText className="text-base font-bold text-app-ink">{group.name}</AppText></View>{group.items.map((item, index) => {
      const amount = item.period === 'weekly' ? item.planned_month : item.planned_amount;
      return <Pressable key={item.id} onPress={() => setEditingItemId(item.id)} className={`flex-row items-center gap-3 py-3 ${index ? 'border-t border-app-divider' : ''}`}>
        <View className="min-w-0 flex-1"><AppText className="text-sm font-semibold text-app-ink">{item.category.name}</AppText><AppText className="text-xs text-app-muted">{item.period === 'weekly' ? `${formatCurrency(item.amount)} por semana · ${formatCurrency(item.planned_month)} este mes` : formatCurrency(amount)}</AppText></View>
        <AppText className="text-sm font-bold text-app-ink">{formatCurrency(amount)}</AppText>
        <SymbolView name={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }} size={16} tintColor="#71717a" />
      </Pressable>;
    })}</Card>)}
  </ScrollView>
  {(() => {
    const item = screen.status === 'ready' ? screen.items.find((candidate) => candidate.id === editingItemId) : undefined;
    if (!item) return null;
    const original = Number(item.planned_amount);
    const draft = drafts[item.id] ?? String(original);
    const changed = draft !== String(original) && Number(draft.replace(',', '.')) !== original;
    return <BottomSheet visible onClose={() => setEditingItemId(null)}>
          <View className="flex-row items-center justify-between"><View><AppText className="text-lg font-bold text-app-ink">{item.category.name}</AppText><AppText className="text-xs text-app-muted">{item.period === 'weekly' ? 'Monto por semana' : 'Monto mensual'}</AppText></View><Pressable accessibilityLabel="Cerrar" onPress={() => setEditingItemId(null)} className="h-9 w-9 items-center justify-center rounded-full bg-app-background"><AppText className="text-lg text-app-ink">×</AppText></Pressable></View>
          <View className="flex-row items-center rounded-2xl border border-app-divider bg-app-background px-4"><AppText className="mr-2 text-xl font-bold text-app-muted">$</AppText><TextInput accessibilityLabel={`Monto planeado de ${item.category.name}`} autoFocus keyboardType="decimal-pad" className="min-w-0 flex-1 py-4 text-xl font-bold text-app-ink" onChangeText={(value) => { setDrafts((current) => ({ ...current, [item.id]: value })); setErrors((current) => ({ ...current, [item.id]: '' })); }} selectTextOnFocus value={draft} /></View>
          {item.period === 'weekly' && <AppText className="text-xs text-app-muted">{formatCurrency(item.planned_month)} este mes</AppText>}
          {errors[item.id] ? <AppText accessibilityRole="alert" className="text-xs text-status-over">{errors[item.id]}</AppText> : null}
          <View className="gap-2"><AppText className="text-xs font-medium text-app-muted">¿A qué meses aplica?</AppText><View className="flex-row gap-2"><Pressable disabled={!changed || savingId !== null} onPress={() => { void saveItem(item, false).then(() => setEditingItemId(null)); }} className="flex-1 items-center rounded-xl border border-app-divider bg-app-background px-2 py-3 disabled:opacity-40"><AppText className="text-xs font-semibold text-app-ink">Solo {month.slice(0, 7)}</AppText></Pressable><Pressable disabled={!changed || savingId !== null} onPress={() => { void saveItem(item, true).then(() => setEditingItemId(null)); }} className="flex-1 items-center rounded-xl bg-summary-background px-2 py-3 disabled:opacity-40"><AppText className="text-xs font-semibold text-white">{savingId === item.id ? 'Guardando…' : 'Este y siguientes'}</AppText></Pressable></View></View>
    </BottomSheet>;
  })()}
  </SafeAreaView></>;
}
