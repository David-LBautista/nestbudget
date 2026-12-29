import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';

import { MonthSelector } from '@/components/month-selector';
import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { currentMonthKey, normalizeMonthKey } from '@/lib/month';
import { supabase } from '@/lib/supabase';

type PlanItem = {
  id: string;
  category_id: string;
  planned_amount: number | string;
  category: {
    name: string;
    sort_order: number;
    budget: {
      name: string;
      color: string;
      sort_order: number;
    };
  };
};

type PlanScreenState =
  | { status: 'loading' }
  | { status: 'signed-out' }
  | { status: 'no-household' }
  | { status: 'error'; message: string }
  | { status: 'ready'; householdId: string; items: PlanItem[] };

type DepartmentGroup = {
  name: string;
  color: string;
  sortOrder: number;
  items: PlanItem[];
};

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'Ocurrió un error inesperado.';
}

function groupItems(items: PlanItem[]) {
  const groups = new Map<string, DepartmentGroup>();

  for (const item of items) {
    const department = item.category.budget;
    const group = groups.get(department.name) ?? {
      name: department.name,
      color: department.color,
      sortOrder: department.sort_order,
      items: [],
    };
    group.items.push(item);
    groups.set(department.name, group);
  }

  return [...groups.values()]
    .map((group) => ({
      ...group,
      items: group.items.sort((a, b) => a.category.sort_order - b.category.sort_order),
    }))
    .sort((a, b) => a.sortOrder - b.sortOrder);
}

export default function MonthlyPlanScreen() {
  const params = useLocalSearchParams<{ month?: string | string[] }>();
  const routeMonth = typeof params.month === 'string' ? params.month : undefined;
  const [month, setMonth] = useState(() => normalizeMonthKey(routeMonth ?? currentMonthKey()));
  const [screen, setScreen] = useState<PlanScreenState>({ status: 'loading' });
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [saveErrors, setSaveErrors] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [reloadVersion, setReloadVersion] = useState(0);

  useEffect(() => {
    setMonth(normalizeMonthKey(routeMonth ?? currentMonthKey()));
  }, [routeMonth]);

  useEffect(() => {
    let active = true;
    setScreen({ status: 'loading' });
    setDrafts({});
    setSaveErrors({});

    async function loadPlan() {
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError) throw authError;
      if (!authData.user) {
        if (active) setScreen({ status: 'signed-out' });
        return;
      }

      const { data: membership, error: membershipError } = await supabase
        .from('household_members')
        .select('household_id')
        .eq('user_id', authData.user.id)
        .limit(1)
        .maybeSingle();
      if (membershipError) throw membershipError;
      if (!membership) {
        if (active) setScreen({ status: 'no-household' });
        return;
      }

      const householdId = membership.household_id as string;
      const { error: ensureError } = await supabase.rpc('ensure_month_plan', {
        p_household: householdId,
        p_month: month,
      });
      if (ensureError) throw ensureError;

      const { data, error: plansError } = await supabase
        .from('monthly_plans')
        .select(
          'id, category_id, planned_amount, category:budget_categories!inner(name, sort_order, budget:budgets!inner(name, color, sort_order))',
        )
        .eq('household_id', householdId)
        .eq('month', month);
      if (plansError) throw plansError;

      const items = ((data ?? []) as unknown as PlanItem[]).sort(
        (a, b) =>
          a.category.budget.sort_order - b.category.budget.sort_order ||
          a.category.sort_order - b.category.sort_order,
      );
      if (active) setScreen({ status: 'ready', householdId, items });
    }

    loadPlan().catch((error: unknown) => {
      if (active) setScreen({ status: 'error', message: errorMessage(error) });
    });

    return () => {
      active = false;
    };
  }, [month, reloadVersion]);

  async function saveItem(item: PlanItem, includeFutureMonths = false) {
    if (screen.status !== 'ready' || savingId) return;

    const rawAmount = (drafts[item.id] ?? String(item.planned_amount)).trim().replace(',', '.');
    if (!/^\d+(\.\d{0,2})?$/.test(rawAmount)) {
      setSaveErrors((current) => ({ ...current, [item.id]: 'Escribe un monto válido, por ejemplo 4500.' }));
      return;
    }

    const amount = Number(rawAmount);
    setSavingId(item.id);
    setSaveErrors((current) => ({ ...current, [item.id]: '' }));

    try {
      const baseQuery = supabase
        .from('monthly_plans')
        .update({ planned_amount: amount, updated_at: new Date().toISOString() })
        .eq('household_id', screen.householdId)
        .eq('category_id', item.category_id);
      const query = includeFutureMonths
        ? baseQuery.gte('month', month)
        : baseQuery.eq('month', month);
      const { data, error } = await query.select('id, month, planned_amount');
      if (error) throw error;

      const savedCurrentMonth = data.find((plan) => plan.month === month);
      if (!savedCurrentMonth) throw new Error('No encontramos el plan de este mes para guardar.');

      const savedAmount = Number(savedCurrentMonth.planned_amount);
      setScreen((current) => {
        if (current.status !== 'ready') return current;
        return {
          ...current,
          items: current.items.map((plan) =>
            plan.id === item.id ? { ...plan, planned_amount: savedAmount } : plan,
          ),
        };
      });
      setDrafts((current) => {
        const next = { ...current };
        delete next[item.id];
        return next;
      });
    } catch (error) {
      setSaveErrors((current) => ({ ...current, [item.id]: errorMessage(error) }));
    } finally {
      setSavingId(null);
    }
  }

  const groups = screen.status === 'ready' ? groupItems(screen.items) : [];

  return (
    <>
      <Stack.Screen
        options={{
          title: 'Editar plan del mes',
          headerShadowVisible: false,
          headerStyle: { backgroundColor: '#f4f3f5' },
          headerTitleStyle: { color: '#111318', fontSize: 16, fontWeight: '600' },
        }}
      />
      <View className="flex-1 bg-app-background">
        <ScrollView
          className="flex-1"
          contentInsetAdjustmentBehavior="automatic"
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ gap: 14, paddingHorizontal: 18, paddingBottom: 28, paddingTop: 8 }}
        >
          <MonthSelector month={month} onMonthChange={setMonth} />
          <Card className="gap-1 rounded-2xl bg-app-surface p-4">
            <AppText className="text-sm font-semibold text-app-ink">Cada concepto se edita por separado</AppText>
            <AppText className="text-sm leading-5 text-app-muted">
              Los cambios aplican a {month}. Un mes que todavía no tenga plan copiará el más reciente.
            </AppText>
          </Card>

          {screen.status === 'loading' && (
            <Card className="rounded-2xl bg-app-surface p-4">
              <AppText className="text-sm text-app-muted">Cargando los conceptos de este mes…</AppText>
            </Card>
          )}

          {screen.status === 'signed-out' && (
            <Card className="gap-1 rounded-2xl bg-app-surface p-4">
              <AppText className="font-semibold text-app-ink">Inicia sesión para editar el plan</AppText>
              <AppText className="text-sm leading-5 text-app-muted">
                Los montos se guardan en el hogar de tu cuenta y no afectan otros meses.
              </AppText>
            </Card>
          )}

          {screen.status === 'no-household' && (
            <Card className="gap-1 rounded-2xl bg-app-surface p-4">
              <AppText className="font-semibold text-app-ink">Todavía no hay un hogar</AppText>
              <AppText className="text-sm leading-5 text-app-muted">
                Crea un hogar o únete con un código para cargar sus conceptos.
              </AppText>
            </Card>
          )}

          {screen.status === 'error' && (
            <Card className="gap-3 rounded-2xl bg-app-surface p-4">
              <AppText className="font-semibold text-app-ink">No pudimos cargar el plan</AppText>
              <AppText selectable className="text-sm leading-5 text-app-muted">
                {screen.message}
              </AppText>
              <Pressable
                accessibilityRole="button"
                className="self-start rounded-xl bg-summary-background px-4 py-2.5"
                onPress={() => setReloadVersion((value) => value + 1)}
              >
                <AppText className="text-sm font-semibold text-white">Reintentar</AppText>
              </Pressable>
            </Card>
          )}

          {screen.status === 'ready' && screen.items.length === 0 && (
            <Card className="gap-1 rounded-2xl bg-app-surface p-4">
              <AppText className="font-semibold text-app-ink">No hay conceptos para este mes</AppText>
              <AppText className="text-sm leading-5 text-app-muted">
                Agrega conceptos a un departamento y vuelve a abrir el plan mensual.
              </AppText>
            </Card>
          )}

          {groups.map((group) => (
            <Card key={group.name} className="overflow-hidden rounded-3xl bg-app-surface p-4">
              <View className="mb-2 flex-row items-center gap-2">
                <View className="h-3 w-3 rounded-full" style={{ backgroundColor: group.color }} />
                <AppText className="text-base font-bold text-app-ink">{group.name}</AppText>
              </View>
              {group.items.map((item, index) => {
                const originalAmount = Number(item.planned_amount);
                const draft = drafts[item.id] ?? String(originalAmount);
                const amountIsChanged = Number(draft.replace(',', '.')) !== originalAmount;

                return (
                  <View
                    key={item.id}
                    className={`gap-2 py-3 ${index > 0 ? 'border-t border-app-divider' : ''}`}
                  >
                    <View className="flex-row items-center justify-between gap-3">
                      <AppText className="flex-1 text-sm font-medium text-app-ink">
                        {item.category.name}
                      </AppText>
                      <View className="flex-row items-center gap-2">
                        <AppText className="text-sm text-app-muted">$</AppText>
                        <TextInput
                          accessibilityLabel={`Monto planeado de ${item.category.name}`}
                          className="w-28 rounded-xl border border-app-divider bg-app-background px-3 py-2 text-right text-base font-semibold text-app-ink"
                          keyboardType="decimal-pad"
                          maxLength={12}
                          onChangeText={(value) => {
                            setDrafts((current) => ({ ...current, [item.id]: value }));
                            setSaveErrors((current) => ({ ...current, [item.id]: '' }));
                          }}
                          returnKeyType="done"
                          selectTextOnFocus
                          value={draft}
                        />
                      </View>
                    </View>
                    {Boolean(saveErrors[item.id]) && (
                      <AppText accessibilityRole="alert" className="text-xs text-status-warning">
                        {saveErrors[item.id]}
                      </AppText>
                    )}
                    {amountIsChanged && (
                      <View className="flex-row justify-end gap-2">
                        <Pressable
                          accessibilityRole="button"
                          className="rounded-xl border border-app-divider px-3 py-2.5"
                          disabled={savingId !== null}
                          onPress={() => void saveItem(item, true)}
                        >
                          <AppText className="text-xs font-semibold text-app-ink">
                            {savingId === item.id ? 'Guardando…' : 'Este y siguientes'}
                          </AppText>
                        </Pressable>
                        <Pressable
                          accessibilityRole="button"
                          className="rounded-xl bg-summary-background px-3 py-2.5"
                          disabled={savingId !== null}
                          onPress={() => void saveItem(item)}
                        >
                          <AppText className="text-xs font-semibold text-white">
                            {savingId === item.id ? 'Guardando…' : 'Solo este mes'}
                          </AppText>
                        </Pressable>
                      </View>
                    )}
                  </View>
                );
              })}
            </Card>
          ))}
        </ScrollView>
      </View>
    </>
  );
}
