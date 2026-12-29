import { Stack } from 'expo-router';
import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, SectionList, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BottomNavigation } from '@/components/bottom-navigation';
import { MonthSelector } from '@/components/month-selector';
import { useToast } from '@/components/toast-provider';
import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { IconButton } from '@/components/ui/icon-button';
import { friendlyError, formatCurrency, getHouseholdContext, monthRange } from '@/lib/household';
import { currentMonthKey, getMonthLabel } from '@/lib/month';
import { supabase } from '@/lib/supabase';

type ExpenseRow = { id: string; budget_id: string; category_id: string | null; user_id: string; amount: number | string; description: string | null; spent_on: string };
type Lookup = { id: string; name: string };
type Member = { user_id: string; display_name: string; color: string };
type ExpenseSection = { day: string; title: string; total: number; data: ExpenseRow[] };
type ScreenState = { status: 'loading' } | { status: 'error'; message: string } | { status: 'empty' } | { status: 'ready'; expenses: ExpenseRow[]; budgets: Lookup[]; categories: Lookup[]; members: Member[]; ownId: string };

function dayLabel(isoDate: string) {
  const date = new Date(`${isoDate}T12:00:00`);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const expenseDate = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const difference = Math.round((today.getTime() - expenseDate.getTime()) / 86_400_000);
  if (difference === 0) return 'Hoy';
  if (difference === 1) return 'Ayer';
  const label = new Intl.DateTimeFormat('es-MX', { weekday: 'short', day: 'numeric', month: 'short' }).format(date);
  return label.charAt(0).toUpperCase() + label.slice(1);
}

function groupByDay(expenses: ExpenseRow[]): ExpenseSection[] {
  const groups = new Map<string, ExpenseRow[]>();
  expenses.forEach((expense) => groups.set(expense.spent_on, [...(groups.get(expense.spent_on) ?? []), expense]));
  return [...groups.entries()]
    .sort(([first], [second]) => second.localeCompare(first))
    .map(([day, items]) => ({
      day,
      title: dayLabel(day),
      total: items.reduce((sum, expense) => sum + Number(expense.amount), 0),
      data: items,
    }));
}

export default function ExpensesScreen() {
  const insets = useSafeAreaInsets();
  const { showToast } = useToast();
  const [month, setMonth] = useState(currentMonthKey());
  const [state, setState] = useState<ScreenState>({ status: 'loading' });
  const [reload, setReload] = useState(0);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [draft, setDraft] = useState({ amount: '', description: '' });
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [person, setPerson] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [search, setSearch] = useState('');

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
  const visibleExpenses = expenses.filter((expense) => {
    if (person && expense.user_id !== person) return false;
    if (!search.trim() || state.status !== 'ready') return true;
    const budget = state.budgets.find((item) => item.id === expense.budget_id)?.name ?? '';
    const category = state.categories.find((item) => item.id === expense.category_id)?.name ?? '';
    return `${expense.description ?? ''} ${budget} ${category}`.toLocaleLowerCase('es-MX').includes(search.trim().toLocaleLowerCase('es-MX'));
  });
  const sections = groupByDay(visibleExpenses);
  const total = expenses.reduce((sum, expense) => sum + Number(expense.amount), 0);
  const totalByPerson = new Map<string, number>();
  expenses.forEach((expense) => totalByPerson.set(expense.user_id, (totalByPerson.get(expense.user_id) ?? 0) + Number(expense.amount)));

  async function saveEdit(expense: ExpenseRow) {
    if (state.status !== 'ready') return;
    const amount = Number(draft.amount.replace(',', '.'));
    if (!Number.isFinite(amount) || amount <= 0) { const message = 'Escribe un monto mayor a cero.'; setError(message); showToast(message, 'error'); return; }
    setError(''); setBusyId(expense.id);
    try {
      const { data, error: updateError } = await supabase.from('expenses').update({ amount, description: draft.description.trim() || null }).eq('id', expense.id).eq('user_id', state.ownId).select('id').maybeSingle();
      if (updateError) throw updateError;
      if (!data) throw new Error('No encontramos el gasto para actualizarlo.');
      setEditingId(null); setReload((value) => value + 1);
      showToast('Gasto actualizado');
    } catch (updateError) {
      const message = friendlyError(updateError); setError(message); showToast(message, 'error');
    } finally { setBusyId(null); }
  }

  async function deleteExpense(expense: ExpenseRow) {
    if (state.status !== 'ready') return;
    setBusyId(expense.id); setError('');
    try {
      const { data, error: deleteError } = await supabase.from('expenses').delete().eq('id', expense.id).eq('user_id', state.ownId).select('id').maybeSingle();
      if (deleteError) throw deleteError;
      if (!data) throw new Error('No encontramos el gasto para eliminarlo.');
      setDeleteId(null); setReload((value) => value + 1);
      showToast('Gasto eliminado');
    } catch (deleteError) {
      const message = friendlyError(deleteError); setError(message); showToast(message, 'error');
    } finally { setBusyId(null); }
  }

  const listHeader = (
    <View className="gap-4">
      <View className="flex-row items-center justify-between">
        <AppText className="text-2xl font-bold text-app-ink">Gastos</AppText>
        <IconButton
          label={searchOpen ? 'Cerrar búsqueda' : 'Buscar gastos'}
          symbol={searchOpen
            ? { ios: 'xmark', android: 'close', web: 'close' }
            : { ios: 'magnifyingglass', android: 'search', web: 'search' }}
          onPress={() => {
            setSearchOpen((open) => !open);
            if (searchOpen) setSearch('');
          }}
        />
      </View>
      <MonthSelector month={month} onMonthChange={setMonth} />
      {searchOpen && <TextInput
        accessibilityLabel="Buscar gastos"
        autoFocus
        className="rounded-2xl border border-app-divider bg-app-surface px-4 py-3 text-sm text-app-ink"
        onChangeText={setSearch}
        placeholder="Descripción, rubro o concepto"
        value={search}
      />}
      {state.status === 'ready' && <View className="flex-row flex-wrap gap-2">
        <Pressable onPress={() => setPerson(null)} className={`h-9 justify-center rounded-full px-4 ${person === null ? 'bg-summary-background' : 'bg-app-surface'}`}>
          <AppText className={`text-sm font-medium ${person === null ? 'text-white' : 'text-app-muted'}`}>Todos</AppText>
        </Pressable>
        {state.members.map((member) => {
          const active = person === member.user_id;
          return (
            <Pressable key={member.user_id} onPress={() => setPerson(active ? null : member.user_id)} className="h-9 flex-row items-center gap-2 rounded-full px-3" style={{ backgroundColor: active ? member.color : '#ffffff' }}>
              <View className="h-2 w-2 rounded-full" style={{ backgroundColor: active ? '#ffffff' : member.color }} />
              <AppText className={`text-sm font-medium ${active ? 'text-white' : 'text-app-muted'}`}>{member.display_name}</AppText>
            </Pressable>
          );
        })}
      </View>}
      {state.status === 'ready' && expenses.length > 0 && <Card className="gap-3 rounded-3xl bg-app-surface p-4">
        <View className="flex-row items-center justify-between gap-3">
          <AppText className="min-w-0 flex-1 text-sm font-medium text-app-muted">Total de {getMonthLabel(month).toLowerCase()}</AppText>
          <AppText className="text-2xl font-bold text-app-ink">{formatCurrency(total)}</AppText>
        </View>
        <View className="h-2 flex-row overflow-hidden rounded-full bg-app-background">
          {state.members.map((member) => <View key={member.user_id} style={{ width: `${total ? (totalByPerson.get(member.user_id) ?? 0) / total * 100 : 0}%`, backgroundColor: member.color }} />)}
        </View>
        <View className="flex-row flex-wrap justify-between gap-x-3 gap-y-1">
          {state.members.map((member) => (
            <View key={member.user_id} className="flex-row items-center gap-1.5">
              <View className="h-2 w-2 rounded-full" style={{ backgroundColor: member.color }} />
              <AppText className="text-xs text-app-muted">{member.display_name} {formatCurrency(totalByPerson.get(member.user_id) ?? 0)}</AppText>
            </View>
          ))}
          <AppText className="text-xs text-app-muted">{expenses.length} {expenses.length === 1 ? 'gasto' : 'gastos'}</AppText>
        </View>
      </Card>}
      {error !== '' && <AppText accessibilityRole="alert" className="text-sm text-status-over">{error}</AppText>}
    </View>
  );

  const emptyContent = state.status === 'loading'
    ? <Card className="items-center gap-3 rounded-3xl bg-app-surface p-8"><ActivityIndicator color="#18181b" /><AppText className="text-sm text-app-muted">Cargando gastos…</AppText></Card>
    : state.status === 'error'
      ? <Card className="gap-3 rounded-3xl bg-app-surface p-4"><AppText className="font-semibold text-app-ink">No pudimos cargar los gastos</AppText><AppText className="text-sm text-app-muted">{state.message}</AppText><Pressable onPress={() => setReload((value) => value + 1)}><AppText className="font-semibold text-app-ink">Reintentar</AppText></Pressable></Card>
      : state.status === 'empty'
        ? <Card className="rounded-3xl bg-app-surface p-4"><AppText className="text-sm text-app-muted">Inicia sesión y configura tu hogar para ver los gastos.</AppText></Card>
        : expenses.length === 0
          ? <Card className="items-center gap-3 rounded-3xl bg-app-surface p-5">
            <Image source={require('@/public/gasto.svg')} contentFit="contain" accessibilityLabel="Ilustración de gastos" style={{ width: 150, height: 112 }} />
            <View className="items-center gap-1">
              <AppText className="text-base font-semibold text-app-ink">Todavía no hay gastos</AppText>
              <AppText className="text-center text-sm text-app-muted">Registra el primero con el botón +.</AppText>
            </View>
          </Card>
          : <Card className="rounded-3xl bg-app-surface p-4"><AppText className="text-sm text-app-muted">No encontramos gastos con esos filtros.</AppText></Card>;

  return <>
    <Stack.Screen options={{ headerShown: false }} />
    <View className="flex-1 bg-app-background">
      <SectionList
        sections={sections}
        keyExtractor={(expense) => expense.id}
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior="never"
        contentContainerStyle={{ gap: 12, flexGrow: 1, paddingHorizontal: 18, paddingTop: insets.top + 12, paddingBottom: 120 }}
        ListHeaderComponent={listHeader}
        ListEmptyComponent={emptyContent}
        stickySectionHeadersEnabled={false}
        renderSectionHeader={({ section }) => (
          <View className="mb-2 mt-1 flex-row items-center justify-between">
            <AppText className="text-sm font-bold text-app-ink">{section.title}</AppText>
            <AppText className="text-sm font-semibold text-app-ink">{formatCurrency(section.total)}</AppText>
          </View>
        )}
        renderItem={({ item: expense }) => {
          const member = state.status === 'ready' ? state.members.find((candidate) => candidate.user_id === expense.user_id) : undefined;
          const budget = state.status === 'ready' ? state.budgets.find((candidate) => candidate.id === expense.budget_id) : undefined;
          const category = state.status === 'ready' ? state.categories.find((candidate) => candidate.id === expense.category_id) : undefined;
          const own = state.status === 'ready' && expense.user_id === state.ownId;
          const editing = editingId === expense.id;
          const confirmingDelete = deleteId === expense.id;
          return <Card className="gap-3 rounded-3xl bg-app-surface p-3.5">
            <View className="flex-row items-center gap-3">
              <View className="h-10 w-10 items-center justify-center rounded-full" style={{ backgroundColor: member?.color ?? '#52525b' }}>
                <AppText className="font-semibold text-white">{member?.display_name.slice(0, 1).toUpperCase() ?? '?'}</AppText>
              </View>
              <View className="min-w-0 flex-1">
                <AppText className="text-sm font-semibold text-app-ink">{expense.description || category?.name || 'Gasto'}</AppText>
                <AppText className="text-xs text-app-muted">{budget?.name ?? 'Rubro'} · {category?.name ?? 'Sin concepto'}</AppText>
              </View>
              <AppText className="text-sm font-bold text-app-ink">{formatCurrency(expense.amount)}</AppText>
            </View>
            {own && !editing && !confirmingDelete && <View className="flex-row justify-end gap-3 border-t border-app-divider pt-2"><Pressable onPress={() => { setError(''); setDeleteId(expense.id); }}><AppText className="text-xs font-medium text-status-over">Eliminar</AppText></Pressable><Pressable onPress={() => { setError(''); setDeleteId(null); setEditingId(expense.id); setDraft({ amount: String(expense.amount), description: expense.description ?? '' }); }}><AppText className="text-xs font-medium text-app-muted">Editar</AppText></Pressable></View>}
            {own && editing && <View className="gap-2 border-t border-app-divider pt-3"><TextInput accessibilityLabel="Descripción del gasto" className="rounded-xl bg-app-background px-3 py-2.5 text-sm text-app-ink" onChangeText={(description) => setDraft((current) => ({ ...current, description }))} value={draft.description} /><TextInput accessibilityLabel="Monto del gasto" className="rounded-xl bg-app-background px-3 py-2.5 text-sm text-app-ink" keyboardType="decimal-pad" onChangeText={(amount) => setDraft((current) => ({ ...current, amount }))} value={draft.amount} /><View className="flex-row justify-end gap-2"><Pressable onPress={() => setEditingId(null)} className="rounded-xl border border-app-divider px-3 py-2"><AppText className="text-xs text-app-muted">Cancelar</AppText></Pressable><Pressable disabled={busyId === expense.id} onPress={() => void saveEdit(expense)} className="rounded-xl bg-summary-background px-3 py-2"><AppText className="text-xs font-semibold text-white">{busyId === expense.id ? 'Guardando…' : 'Guardar'}</AppText></Pressable></View></View>}
            {own && confirmingDelete && <View className="flex-row items-center justify-end gap-2 border-t border-app-divider pt-3"><AppText className="mr-auto text-xs text-app-muted">¿Eliminar este gasto?</AppText><Pressable onPress={() => setDeleteId(null)} className="rounded-xl border border-app-divider px-3 py-2"><AppText className="text-xs text-app-muted">Cancelar</AppText></Pressable><Pressable disabled={busyId === expense.id} onPress={() => void deleteExpense(expense)} className="rounded-xl bg-status-over px-3 py-2"><AppText className="text-xs font-semibold text-white">{busyId === expense.id ? 'Eliminando…' : 'Eliminar'}</AppText></Pressable></View>}
          </Card>;
        }}
      />
      <BottomNavigation />
    </View>
  </>;
}
