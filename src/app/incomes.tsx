import { Stack } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AddIncomeSheet, type ExistingIncome, type IncomeValue } from '@/components/add-income-sheet';
import { BottomNavigation } from '@/components/bottom-navigation';
import { MonthSelector } from '@/components/month-selector';
import { useToast } from '@/components/toast-provider';
import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { friendlyError, formatCurrency, getHouseholdContext, localDateKey } from '@/lib/household';
import { getMonthLabel, suggestedIncomeMonth } from '@/lib/month';
import { supabase } from '@/lib/supabase';

type Member = { user_id: string; display_name: string; color: string };
type Income = ExistingIncome & { id: string; user_id: string };

export default function IncomesScreen() {
  const insets = useSafeAreaInsets();
  const { showToast } = useToast();
  const [month, setMonth] = useState(() => suggestedIncomeMonth(localDateKey()));
  const [members, setMembers] = useState<Member[]>([]);
  const [incomes, setIncomes] = useState<Income[]>([]);
  const [carryover, setCarryover] = useState(0);
  const [ownId, setOwnId] = useState('');
  const [householdId, setHouseholdId] = useState('');
  const [editingIncome, setEditingIncome] = useState<Income | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [sheetSession, setSheetSession] = useState(0);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [state, setState] = useState<'loading' | 'empty' | 'ready' | 'error'>('loading');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let active = true;
    async function load() {
      setState('loading'); setError('');
      try {
        const context = await getHouseholdContext();
        if (!context) { if (active) setState('empty'); return; }
        const [membersResult, incomesResult, summaryResult] = await Promise.all([
          supabase.from('household_members').select('user_id, display_name, color').eq('household_id', context.householdId),
          supabase.from('monthly_incomes').select('id, user_id, amount, source, received_on, month').eq('household_id', context.householdId).eq('month', month).order('created_at'),
          supabase.rpc('month_summary', { p_household: context.householdId, p_month: month }),
        ]);
        if (membersResult.error) throw membersResult.error;
        if (incomesResult.error) throw incomesResult.error;
        if (summaryResult.error) throw summaryResult.error;
        if (!active) return;
        setMembers(membersResult.data ?? []);
        setIncomes(incomesResult.data ?? []);
        setCarryover(Number(summaryResult.data?.[0]?.carryover ?? 0));
        setOwnId(context.userId);
        setHouseholdId(context.householdId);
        setState('ready');
      } catch (loadError) {
        if (active) { setError(friendlyError(loadError)); setState('error'); }
      }
    }
    void load();
    return () => { active = false; };
  }, [month, reload]);

  const total = incomes.reduce((sum, income) => sum + Number(income.amount), 0);
  const available = carryover + total;
  const totals = new Map<string, number>();
  incomes.forEach((income) => totals.set(income.user_id, (totals.get(income.user_id) ?? 0) + Number(income.amount)));
  const earningMembers = members.filter((member) => (totals.get(member.user_id) ?? 0) > 0);

  async function saveIncome(value: IncomeValue) {
    setSaving(true);
    setError('');
    try {
      if (editingIncome) {
        const { data, error: updateError } = await supabase.from('monthly_incomes').update({ amount: value.amount, source: value.source, received_on: value.received_on, month: value.month }).eq('id', editingIncome.id).eq('user_id', ownId).select('id').maybeSingle();
        if (updateError) throw new Error(friendlyError(updateError));
        if (!data) throw new Error('No encontramos el ingreso para actualizarlo.');
      } else {
        const { error: insertError } = await supabase.from('monthly_incomes').insert({ household_id: householdId, user_id: ownId, ...value });
        if (insertError) throw new Error(friendlyError(insertError));
      }
      showToast(editingIncome ? 'Ingreso actualizado' : 'Ingreso guardado');
      setEditingIncome(null);
      if (value.month === month) setReload((current) => current + 1);
      else setMonth(value.month);
    } catch (saveError) {
      throw saveError instanceof Error ? saveError : new Error(friendlyError(saveError));
    } finally {
      setSaving(false);
    }
  }

  async function deleteIncome(id: string) {
    setSaving(true);
    setError('');
    try {
      const { data, error: deleteError } = await supabase.from('monthly_incomes').delete().eq('id', id).eq('user_id', ownId).select('id').maybeSingle();
      if (deleteError) throw deleteError;
      if (!data) throw new Error('No encontramos el ingreso para eliminarlo.');
      setDeleteId(null); setReload((value) => value + 1);
      showToast('Ingreso eliminado');
    } catch (deleteError) {
      const message = friendlyError(deleteError); setError(message); showToast(message, 'error');
    } finally { setSaving(false); }
  }

  function openAddSheet() {
    setEditingIncome(null);
    setSheetSession((session) => session + 1);
    setError('');
    setSheetOpen(true);
  }

  function shortReceivedDate(value: string | null) {
    if (!value) return 'sin fecha';
    const [year, monthNumber, day] = value.split('-').map(Number);
    return new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short' }).format(new Date(year, monthNumber - 1, day, 12));
  }

  return <>
    <Stack.Screen options={{ headerShown: false }} />
    <View className="flex-1 bg-app-background">
      <ScrollView
        contentInsetAdjustmentBehavior="never"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ gap: 14, paddingHorizontal: 18, paddingTop: insets.top + 12, paddingBottom: 24 }}
      >
        <AppText className="text-2xl font-bold text-app-ink">Ingresos</AppText>
        <MonthSelector month={month} onMonthChange={setMonth} />

        {state === 'loading' && <Card className="items-center gap-3 rounded-3xl bg-app-surface p-8"><ActivityIndicator color="#18181b" /><AppText className="text-sm text-app-muted">Cargando ingresos…</AppText></Card>}
        {state === 'empty' && <Card className="rounded-3xl bg-app-surface p-4"><AppText className="text-sm text-app-muted">Inicia sesión y configura tu hogar para ver los ingresos.</AppText></Card>}
        {state === 'error' && <Card className="rounded-3xl bg-app-surface p-4"><AppText className="text-sm text-status-over">{error}</AppText><Pressable onPress={() => setReload((value) => value + 1)}><AppText className="mt-2 font-semibold text-app-ink">Reintentar</AppText></Pressable></Card>}

        {state === 'ready' && <>
          <Card className="gap-3 rounded-3xl bg-summary-background p-5">
            <AppText className="text-sm text-summary-muted">Disponible para {getMonthLabel(month).split(' de ')[0].toLowerCase()}</AppText>
            <AppText className="text-3xl font-bold text-white">{formatCurrency(available)}</AppText>
            {earningMembers.length > 1 && <>
              <View className="h-2 flex-row overflow-hidden rounded-full bg-[#3f3f46]">
                {earningMembers.map((member) => <View key={member.user_id} style={{ width: `${total ? (totals.get(member.user_id) ?? 0) / total * 100 : 0}%`, backgroundColor: member.color }} />)}
              </View>
              <View className="flex-row justify-between gap-3">
                {earningMembers.map((member) => <AppText key={member.user_id} className="text-xs text-summary-muted">{member.display_name} · {Math.round((totals.get(member.user_id) ?? 0) / total * 100)}%</AppText>)}
              </View>
            </>}
            <View className="flex-row justify-between border-t border-[#3f3f46] pt-2"><AppText className="text-xs text-summary-muted">Saldo anterior</AppText><AppText className="text-xs font-semibold text-white">{formatCurrency(carryover)}</AppText></View>
            <View className="flex-row justify-between"><AppText className="text-xs text-summary-muted">Ingresos del mes</AppText><AppText className="text-xs font-semibold text-white">{formatCurrency(total)}</AppText></View>
          </Card>

          {members.map((member) => {
            const mine = member.user_id === ownId;
            const entries = incomes.filter((income) => income.user_id === member.user_id);
            return <Card key={member.user_id} className="gap-3 rounded-3xl bg-app-surface p-4">
              <View className="flex-row items-center gap-3">
                <View className="h-10 w-10 items-center justify-center rounded-full" style={{ backgroundColor: member.color }}><AppText className="font-semibold text-white">{member.display_name.slice(0, 1).toUpperCase()}</AppText></View>
                <AppText className="min-w-0 flex-1 text-sm font-semibold text-app-ink">{member.display_name}{mine ? ' (tú)' : ''}</AppText>
                <AppText className="text-sm font-bold text-app-ink">{formatCurrency(totals.get(member.user_id) ?? 0)}</AppText>
              </View>
              {entries.map((income) => <View key={income.id} className="gap-2 border-t border-app-divider pt-3">
                <View className="flex-row items-center justify-between gap-3"><AppText className="min-w-0 flex-1 text-sm font-medium text-app-ink">{income.source || 'Ingreso'} · llegó {shortReceivedDate(income.received_on)}</AppText><AppText className="text-sm font-semibold text-app-ink">{formatCurrency(income.amount)}</AppText></View>
                {mine && deleteId !== income.id && <View className="flex-row justify-end gap-4"><Pressable onPress={() => { setError(''); setDeleteId(income.id); }}><AppText className="text-xs text-status-over">Eliminar</AppText></Pressable><Pressable onPress={() => { setEditingIncome(income); setSheetSession((session) => session + 1); setSheetOpen(true); setError(''); }}><AppText className="text-xs font-medium text-app-muted">Editar</AppText></Pressable></View>}
                {mine && deleteId === income.id && <View className="flex-row items-center justify-end gap-3"><AppText className="mr-auto text-xs text-app-muted">¿Eliminar este ingreso?</AppText><Pressable onPress={() => setDeleteId(null)}><AppText className="text-xs text-app-muted">Cancelar</AppText></Pressable><Pressable disabled={saving} onPress={() => void deleteIncome(income.id)}><AppText className="text-xs font-semibold text-status-over">{saving ? 'Eliminando…' : 'Confirmar'}</AppText></Pressable></View>}
              </View>)}
              {entries.length === 0 && <AppText className="border-t border-app-divider pt-3 text-xs text-app-muted">Aún no registra ingresos.</AppText>}
              {mine && <Pressable onPress={openAddSheet} className="items-center rounded-xl border border-dashed border-app-divider py-2.5"><AppText className="text-sm font-semibold text-app-ink">+ Agregar ingreso</AppText></Pressable>}
            </Card>;
          })}
          {error !== '' && <AppText accessibilityRole="alert" className="text-sm text-status-over">{error}</AppText>}
        </>}
      </ScrollView>
      <BottomNavigation />
      <AddIncomeSheet
        key={`${editingIncome?.id ?? 'new-income'}-${sheetSession}`}
        visible={sheetOpen}
        initialMonth={month}
        initial={editingIncome ?? undefined}
        onClose={() => { setSheetOpen(false); setEditingIncome(null); }}
        onSave={saveIncome}
      />
    </View>
  </>;
}
