import { Link, Stack } from 'expo-router';
import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, TextInput, View } from 'react-native';

import { BottomNavigation } from '@/components/bottom-navigation';
import { MonthSelector } from '@/components/month-selector';
import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { friendlyError, formatCurrency, getHouseholdContext, monthRange } from '@/lib/household';
import { currentMonthKey, getMonthLabel } from '@/lib/month';
import { supabase } from '@/lib/supabase';

type ExpenseRow = { id: string; budget_id: string; category_id: string | null; user_id: string; amount: number | string; description: string | null; spent_on: string };
type Lookup = { id: string; name: string };
type Member = { user_id: string; display_name: string; color: string };
type ScreenState = { status: 'loading' } | { status: 'error'; message: string } | { status: 'empty' } | { status: 'ready'; expenses: ExpenseRow[]; budgets: Lookup[]; categories: Lookup[]; members: Member[]; ownId: string };

export default function ExpensesScreen() {
  const [month, setMonth] = useState(currentMonthKey());
  const [state, setState] = useState<ScreenState>({ status: 'loading' });
  const [reload, setReload] = useState(0);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [draft, setDraft] = useState({ amount: '', description: '' });
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    async function load() {
      setState({ status: 'loading' });
      try {
        const context = await getHouseholdContext();
        if (!context) { if (active) setState({ status: 'empty' }); return; }
        const { start, end } = monthRange(month);
        const results = await Promise.all([
          supabase.from('expenses').select('id, budget_id, category_id, user_id, amount, description, spent_on').eq('household_id', context.householdId).gte('spent_on', start).lte('spent_on', end).order('spent_on', { ascending: false }),
          supabase.from('budgets').select('id, name').eq('household_id', context.householdId),
          supabase.from('budget_categories').select('id, name').eq('household_id', context.householdId),
          supabase.from('household_members').select('user_id, display_name, color').eq('household_id', context.householdId),
        ]);
        const failure = results.find((result) => result.error);
        if (failure?.error) throw failure.error;
        if (active) setState({ status: 'ready', expenses: results[0].data ?? [], budgets: results[1].data ?? [], categories: results[2].data ?? [], members: results[3].data ?? [], ownId: context.userId });
      } catch (loadError) { if (active) setState({ status: 'error', message: friendlyError(loadError) }); }
    }
    void load();
    return () => { active = false; };
  }, [month, reload]);

  const expenses = state.status === 'ready' ? state.expenses : [];
  const total = expenses.reduce((sum, expense) => sum + Number(expense.amount), 0);

  async function saveEdit(expense: ExpenseRow) {
    if (state.status !== 'ready') return;
    const amount = Number(draft.amount.replace(',', '.'));
    if (!Number.isFinite(amount) || amount <= 0) { setError('Escribe un monto mayor a cero.'); return; }
    setError(''); setBusyId(expense.id);
    const { error: updateError } = await supabase.from('expenses').update({ amount, description: draft.description.trim() || null }).eq('id', expense.id).eq('user_id', state.ownId);
    setBusyId(null);
    if (updateError) { setError(friendlyError(updateError)); return; }
    setEditingId(null); setReload((value) => value + 1);
  }

  async function deleteExpense(expense: ExpenseRow) {
    if (state.status !== 'ready') return;
    setBusyId(expense.id); setError('');
    const { error: deleteError } = await supabase.from('expenses').delete().eq('id', expense.id).eq('user_id', state.ownId);
    setBusyId(null);
    if (deleteError) { setError(friendlyError(deleteError)); return; }
    setDeleteId(null); setReload((value) => value + 1);
  }

  return <><Stack.Screen options={{ headerShown: false }} /><View className="flex-1 bg-app-background"><ScrollView contentInsetAdjustmentBehavior="automatic" keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 14, paddingHorizontal: 18, paddingTop: 8, paddingBottom: 24 }}>
    <MonthSelector month={month} onMonthChange={setMonth} />
    <Card className="min-h-[142px] flex-row items-center justify-between gap-3 rounded-3xl bg-summary-background p-4">
      <View className="min-w-0 flex-1 gap-1">
        <AppText className="text-sm text-summary-muted">Total de {getMonthLabel(month)}</AppText>
        <AppText className="text-3xl font-bold text-white">{formatCurrency(total)}</AppText>
        <AppText className="text-xs text-summary-muted">{expenses.length} gastos registrados</AppText>
      </View>
      <View className="h-[108px] w-[108px] items-center justify-center overflow-hidden rounded-2xl bg-app-surface p-1">
        <Image
          source={require('@/public/gasto.svg')}
          contentFit="contain"
          accessibilityLabel="Ilustración de registro de gastos"
          style={{ width: '100%', height: '100%' }}
        />
      </View>
    </Card>
    {state.status === 'loading' && <Card className="items-center gap-3 rounded-3xl bg-app-surface p-8"><ActivityIndicator color="#18181b" /><AppText className="text-sm text-app-muted">Cargando gastos…</AppText></Card>}
    {state.status === 'empty' && <Card className="rounded-3xl bg-app-surface p-4"><AppText className="text-sm text-app-muted">Inicia sesión y configura tu hogar para ver los gastos.</AppText></Card>}
    {state.status === 'error' && <Card className="gap-3 rounded-3xl bg-app-surface p-4"><AppText className="font-semibold text-app-ink">No pudimos cargar los gastos</AppText><AppText className="text-sm text-app-muted">{state.message}</AppText><Pressable onPress={() => setReload((value) => value + 1)}><AppText className="font-semibold text-app-ink">Reintentar</AppText></Pressable></Card>}
    {state.status === 'ready' && expenses.length === 0 && <Card className="items-center gap-2 rounded-3xl bg-app-surface p-6"><AppText className="font-semibold text-app-ink">Todavía no hay gastos</AppText><AppText className="text-sm text-app-muted">Registra el primero para ver el avance de tu presupuesto.</AppText></Card>}
    {state.status === 'ready' && expenses.map((expense) => {
      const member = state.members.find((item) => item.user_id === expense.user_id);
      const budget = state.budgets.find((item) => item.id === expense.budget_id);
      const category = state.categories.find((item) => item.id === expense.category_id);
      const own = expense.user_id === state.ownId;
      const editing = editingId === expense.id;
      const confirmingDelete = deleteId === expense.id;
      return <Card key={expense.id} className="gap-3 rounded-3xl bg-app-surface p-3.5">
        <View className="flex-row items-center gap-3"><View className="h-10 w-10 items-center justify-center rounded-full" style={{ backgroundColor: member?.color ?? '#52525b' }}><AppText className="font-semibold text-white">{member?.display_name.slice(0, 1) ?? '?'}</AppText></View><View className="min-w-0 flex-1"><AppText className="text-sm font-semibold text-app-ink">{expense.description || category?.name || 'Gasto'}</AppText><AppText className="text-xs text-app-muted">{budget?.name ?? 'Rubro'} · {category?.name ?? 'Sin concepto'} · {expense.spent_on}</AppText><AppText className="text-xs text-app-muted">{member?.display_name ?? 'Miembro'}{own ? ' · Tú' : ''}</AppText></View><AppText className="text-sm font-bold text-app-ink">{formatCurrency(expense.amount)}</AppText></View>
        {own && !editing && !confirmingDelete && <View className="flex-row justify-end gap-3 border-t border-app-divider pt-2"><Pressable onPress={() => { setError(''); setDeleteId(expense.id); }}><AppText className="text-xs font-medium text-status-over">Eliminar</AppText></Pressable><Pressable onPress={() => { setError(''); setDeleteId(null); setEditingId(expense.id); setDraft({ amount: String(expense.amount), description: expense.description ?? '' }); }}><AppText className="text-xs font-medium text-app-muted">Editar</AppText></Pressable></View>}
        {own && editing && <View className="gap-2 border-t border-app-divider pt-3"><TextInput accessibilityLabel="Descripción del gasto" className="rounded-xl bg-app-background px-3 py-2.5 text-sm text-app-ink" onChangeText={(description) => setDraft((current) => ({ ...current, description }))} value={draft.description} /><TextInput accessibilityLabel="Monto del gasto" className="rounded-xl bg-app-background px-3 py-2.5 text-sm text-app-ink" keyboardType="decimal-pad" onChangeText={(amount) => setDraft((current) => ({ ...current, amount }))} value={draft.amount} /><View className="flex-row justify-end gap-2"><Pressable onPress={() => setEditingId(null)} className="rounded-xl border border-app-divider px-3 py-2"><AppText className="text-xs text-app-muted">Cancelar</AppText></Pressable><Pressable disabled={busyId === expense.id} onPress={() => void saveEdit(expense)} className="rounded-xl bg-summary-background px-3 py-2"><AppText className="text-xs font-semibold text-white">{busyId === expense.id ? 'Guardando…' : 'Guardar'}</AppText></Pressable></View></View>}
        {own && confirmingDelete && <View className="flex-row items-center justify-end gap-2 border-t border-app-divider pt-3"><AppText className="mr-auto text-xs text-app-muted">¿Eliminar este gasto?</AppText><Pressable onPress={() => setDeleteId(null)} className="rounded-xl border border-app-divider px-3 py-2"><AppText className="text-xs text-app-muted">Cancelar</AppText></Pressable><Pressable disabled={busyId === expense.id} onPress={() => void deleteExpense(expense)} className="rounded-xl bg-status-over px-3 py-2"><AppText className="text-xs font-semibold text-white">{busyId === expense.id ? 'Eliminando…' : 'Eliminar'}</AppText></Pressable></View>}
      </Card>;
    })}
    {error !== '' && <AppText accessibilityRole="alert" className="text-sm text-status-over">{error}</AppText>}
    <Link href="/expenses/new" asChild><Pressable className="items-center rounded-2xl bg-summary-background px-4 py-4"><AppText className="font-semibold text-white">Registrar gasto</AppText></Pressable></Link>
  </ScrollView><BottomNavigation /></View></>;
}
