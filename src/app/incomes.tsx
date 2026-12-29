import { Stack } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, TextInput, View } from 'react-native';

import { BottomNavigation } from '@/components/bottom-navigation';
import { MonthSelector } from '@/components/month-selector';
import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { currentMonthKey, getMonthLabel } from '@/lib/month';
import { friendlyError, formatCurrency, getHouseholdContext } from '@/lib/household';
import { supabase } from '@/lib/supabase';

type Member = { user_id: string; display_name: string; color: string };
type Income = { id: string; user_id: string; amount: number | string; source: string | null };

export default function IncomesScreen() {
  const [month, setMonth] = useState(currentMonthKey());
  const [members, setMembers] = useState<Member[]>([]);
  const [incomes, setIncomes] = useState<Income[]>([]);
  const [ownId, setOwnId] = useState('');
  const [householdId, setHouseholdId] = useState('');
  const [drafts, setDrafts] = useState<Record<string, { source: string; amount: string }>>({});
  const [newSource, setNewSource] = useState('');
  const [newAmount, setNewAmount] = useState('');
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
        const [membersResult, incomesResult] = await Promise.all([
          supabase.from('household_members').select('user_id, display_name, color').eq('household_id', context.householdId),
          supabase.from('monthly_incomes').select('id, user_id, amount, source').eq('household_id', context.householdId).eq('month', month).order('created_at'),
        ]);
        if (membersResult.error) throw membersResult.error;
        if (incomesResult.error) throw incomesResult.error;
        if (!active) return;
        setMembers(membersResult.data ?? []); setIncomes(incomesResult.data ?? []); setOwnId(context.userId); setHouseholdId(context.householdId); setState('ready');
      } catch (loadError) { if (active) { setError(friendlyError(loadError)); setState('error'); } }
    }
    void load();
    return () => { active = false; };
  }, [month, reload]);

  const total = incomes.reduce((sum, income) => sum + Number(income.amount), 0);
  const totals = new Map<string, number>();
  incomes.forEach((income) => totals.set(income.user_id, (totals.get(income.user_id) ?? 0) + Number(income.amount)));

  async function updateIncome(income: Income) {
    const draft = drafts[income.id];
    if (!draft) return;
    const amount = Number(draft.amount.replace(',', '.'));
    if (!Number.isFinite(amount) || amount < 0) { setError('Escribe un monto válido.'); return; }
    setSaving(true); setError('');
    const { error: updateError } = await supabase.from('monthly_incomes').update({ amount, source: draft.source.trim() || null }).eq('id', income.id).eq('user_id', ownId);
    setSaving(false);
    if (updateError) { setError(friendlyError(updateError)); return; }
    setDrafts((current) => { const next = { ...current }; delete next[income.id]; return next; });
    setReload((value) => value + 1);
  }

  async function addIncome() {
    const amount = Number(newAmount.replace(',', '.'));
    if (!Number.isFinite(amount) || amount <= 0) { setError('Escribe un monto mayor a cero.'); return; }
    setSaving(true); setError('');
    const { error: insertError } = await supabase.from('monthly_incomes').insert({ household_id: householdId, user_id: ownId, month, amount, source: newSource.trim() || null });
    setSaving(false);
    if (insertError) { setError(friendlyError(insertError)); return; }
    setNewAmount(''); setNewSource(''); setReload((value) => value + 1);
  }

  async function deleteIncome(id: string) {
    setSaving(true);
    const { error: deleteError } = await supabase.from('monthly_incomes').delete().eq('id', id).eq('user_id', ownId);
    setSaving(false);
    if (deleteError) { setError(friendlyError(deleteError)); return; }
    setReload((value) => value + 1);
  }

  return <><Stack.Screen options={{ title: 'Ingresos del mes' }} /><View className="flex-1 bg-app-background"><ScrollView contentInsetAdjustmentBehavior="automatic" keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 14, paddingHorizontal: 18, paddingTop: 8, paddingBottom: 24 }}>
    <MonthSelector month={month} onMonthChange={setMonth} />
    <Card className="gap-3 rounded-3xl bg-app-surface p-4"><AppText className="text-xs text-app-muted">Ingresos total del hogar · {getMonthLabel(month)}</AppText><AppText className="text-3xl font-bold text-app-ink">{formatCurrency(total)}</AppText><View className="h-2 flex-row overflow-hidden rounded-full bg-app-background">{members.map((member) => <View key={member.user_id} style={{ width: `${total ? (totals.get(member.user_id) ?? 0) / total * 100 : 0}%`, backgroundColor: member.color }} />)}</View><View className="flex-row justify-between">{members.map((member) => <AppText key={member.user_id} className="text-xs text-app-muted">{member.display_name} {total ? Math.round((totals.get(member.user_id) ?? 0) / total * 100) : 0}%</AppText>)}</View></Card>
    {state === 'loading' && <Card className="items-center gap-3 rounded-3xl bg-app-surface p-8"><ActivityIndicator color="#18181b" /><AppText className="text-sm text-app-muted">Cargando ingresos…</AppText></Card>}
    {state === 'empty' && <Card className="rounded-3xl bg-app-surface p-4"><AppText className="text-sm text-app-muted">Inicia sesión y configura tu hogar para ver los ingresos.</AppText></Card>}
    {state === 'error' && <Card className="rounded-3xl bg-app-surface p-4"><AppText className="text-sm text-status-over">{error}</AppText><Pressable onPress={() => setReload((value) => value + 1)}><AppText className="mt-2 font-semibold text-app-ink">Reintentar</AppText></Pressable></Card>}
    {state === 'ready' && members.map((member) => { const mine = member.user_id === ownId; const entries = incomes.filter((income) => income.user_id === member.user_id); return <Card key={member.user_id} className="gap-3 rounded-3xl bg-app-surface p-4"><View className="flex-row items-center gap-3"><View className="h-10 w-10 items-center justify-center rounded-full" style={{ backgroundColor: member.color }}><AppText className="font-semibold text-white">{member.display_name.slice(0, 1)}</AppText></View><AppText className="flex-1 text-sm font-semibold text-app-ink">{member.display_name}{mine ? ' (tú)' : ''}</AppText><AppText className="text-sm font-bold text-app-ink">{formatCurrency(totals.get(member.user_id) ?? 0)}</AppText></View>{entries.map((income) => { const draft = drafts[income.id]; return <View key={income.id} className="gap-2 border-t border-app-divider pt-3"><View className="flex-row items-center gap-2"><TextInput editable={mine} accessibilityLabel="Origen del ingreso" className="min-w-0 flex-1 rounded-xl bg-app-background px-3 py-2 text-sm text-app-ink" onChangeText={(source) => setDrafts((current) => ({ ...current, [income.id]: { source, amount: current[income.id]?.amount ?? String(income.amount) } }))} placeholder="Origen" value={draft?.source ?? income.source ?? 'Ingreso'} /><TextInput editable={mine} accessibilityLabel="Monto del ingreso" className="w-28 rounded-xl bg-app-background px-3 py-2 text-right text-sm font-semibold text-app-ink" keyboardType="decimal-pad" onChangeText={(amount) => setDrafts((current) => ({ ...current, [income.id]: { source: current[income.id]?.source ?? income.source ?? '', amount } }))} value={draft?.amount ?? String(income.amount)} /></View>{mine && draft && <View className="flex-row justify-end gap-2"><Pressable onPress={() => void deleteIncome(income.id)} disabled={saving} className="rounded-xl border border-app-divider px-3 py-2"><AppText className="text-xs text-status-over">Eliminar</AppText></Pressable><Pressable onPress={() => void updateIncome(income)} disabled={saving} className="rounded-xl bg-summary-background px-3 py-2"><AppText className="text-xs font-semibold text-white">Guardar</AppText></Pressable></View>}</View>; })}{entries.length === 0 && <AppText className="text-xs text-app-muted">Sin ingresos registrados este mes.</AppText>}</Card>; })}
    {state === 'ready' && <Card className="gap-3 rounded-3xl bg-app-surface p-4"><AppText className="font-semibold text-app-ink">Agregar ingreso</AppText><TextInput accessibilityLabel="Origen del ingreso nuevo" className="rounded-xl bg-app-background px-3 py-3 text-sm text-app-ink" onChangeText={setNewSource} placeholder="Nómina, compensación, vales…" value={newSource} /><TextInput accessibilityLabel="Monto del ingreso nuevo" className="rounded-xl bg-app-background px-3 py-3 text-sm text-app-ink" keyboardType="decimal-pad" onChangeText={setNewAmount} placeholder="Monto" value={newAmount} /><Pressable disabled={saving} onPress={() => void addIncome()} className="items-center rounded-xl bg-summary-background px-4 py-3"><AppText className="text-sm font-semibold text-white">{saving ? 'Guardando…' : '+ Agregar ingreso'}</AppText></Pressable></Card>}
    {error !== '' && state === 'ready' && <AppText accessibilityRole="alert" className="text-sm text-status-over">{error}</AppText>}
  </ScrollView><BottomNavigation /></View></>;
}
