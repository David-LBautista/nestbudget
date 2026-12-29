import { Stack } from 'expo-router';
import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, TextInput, View } from 'react-native';

import { BottomNavigation } from '@/components/bottom-navigation';
import { MonthSelector } from '@/components/month-selector';
import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { friendlyError, formatCurrency, getHouseholdContext, localDateKey } from '@/lib/household';
import { getMonthLabel, suggestedIncomeMonth } from '@/lib/month';
import { supabase } from '@/lib/supabase';

type Member = { user_id: string; display_name: string; color: string };
type Income = { id: string; user_id: string; amount: number | string; source: string | null; received_on: string | null; month: string };
type IncomeDraft = { source: string; amount: string; receivedOn: string; month: string };

export default function IncomesScreen() {
  const [month, setMonth] = useState(() => suggestedIncomeMonth(localDateKey()));
  const [members, setMembers] = useState<Member[]>([]);
  const [incomes, setIncomes] = useState<Income[]>([]);
  const [carryover, setCarryover] = useState(0);
  const [ownId, setOwnId] = useState('');
  const [householdId, setHouseholdId] = useState('');
  const [drafts, setDrafts] = useState<Record<string, IncomeDraft>>({});
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [newSource, setNewSource] = useState('');
  const [newAmount, setNewAmount] = useState('');
  const [receivedOn, setReceivedOn] = useState(localDateKey());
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
        setMembers(membersResult.data ?? []); setIncomes(incomesResult.data ?? []); setCarryover(Number(summaryResult.data?.[0]?.carryover ?? 0)); setOwnId(context.userId); setHouseholdId(context.householdId); setState('ready');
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
    if (!/^\d{4}-\d{2}-01$/.test(draft.month)) { setError('El mes debe tener formato AAAA-MM-01.'); return; }
    setSaving(true); setError('');
    const { error: updateError } = await supabase.from('monthly_incomes').update({ amount, source: draft.source.trim() || null, received_on: draft.receivedOn || null, month: draft.month }).eq('id', income.id).eq('user_id', ownId);
    setSaving(false);
    if (updateError) { setError(friendlyError(updateError)); return; }
    setDrafts((current) => { const next = { ...current }; delete next[income.id]; return next; });
    setEditingId(null); setReload((value) => value + 1);
  }

  async function addIncome() {
    const amount = Number(newAmount.replace(',', '.'));
    if (!Number.isFinite(amount) || amount <= 0) { setError('Escribe un monto mayor a cero.'); return; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(receivedOn)) { setError('La fecha recibida debe tener formato AAAA-MM-DD.'); return; }
    setSaving(true); setError('');
    const { error: insertError } = await supabase.from('monthly_incomes').insert({ household_id: householdId, user_id: ownId, month, amount, source: newSource.trim() || null, received_on: receivedOn });
    setSaving(false);
    if (insertError) { setError(friendlyError(insertError)); return; }
    setNewAmount(''); setNewSource(''); setReload((value) => value + 1);
  }

  async function deleteIncome(id: string) {
    setSaving(true);
    const { error: deleteError } = await supabase.from('monthly_incomes').delete().eq('id', id).eq('user_id', ownId);
    setSaving(false);
    if (deleteError) { setError(friendlyError(deleteError)); return; }
    setDeleteId(null); setReload((value) => value + 1);
  }

  return <><Stack.Screen options={{ headerShown: false }} /><View className="flex-1 bg-app-background"><ScrollView contentInsetAdjustmentBehavior="automatic" keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 14, paddingHorizontal: 18, paddingTop: 8, paddingBottom: 24 }}>
    <MonthSelector month={month} onMonthChange={setMonth} />
    <View className="h-[104px] w-full items-center justify-center overflow-hidden rounded-3xl bg-app-surface">
      <Image
        source={require('@/public/income.svg')}
        contentFit="contain"
        accessibilityLabel="Ilustración de ingresos"
        style={{ width: '76%', height: '88%' }}
      />
    </View>
    <Card className="gap-3 rounded-3xl bg-app-surface p-4"><AppText className="text-xs text-app-muted">Ingresos que cubren {getMonthLabel(month)}</AppText><AppText className="text-3xl font-bold text-app-ink">{formatCurrency(total)}</AppText><View className="h-2 flex-row overflow-hidden rounded-full bg-app-background">{members.map((member) => <View key={member.user_id} style={{ width: `${total ? (totals.get(member.user_id) ?? 0) / total * 100 : 0}%`, backgroundColor: member.color }} />)}</View><View className="flex-row justify-between">{members.map((member) => <AppText key={member.user_id} className="text-xs text-app-muted">{member.display_name} · {total ? Math.round((totals.get(member.user_id) ?? 0) / total * 100) : 0}%</AppText>)}</View><View className="flex-row justify-between border-t border-app-divider pt-2"><AppText className="text-xs text-app-muted">Saldo anterior {formatCurrency(carryover)}</AppText><AppText className="text-xs font-semibold text-app-ink">Disponible {formatCurrency(carryover + total)}</AppText></View></Card>
    {state === 'loading' && <Card className="items-center gap-3 rounded-3xl bg-app-surface p-8"><ActivityIndicator color="#18181b" /><AppText className="text-sm text-app-muted">Cargando ingresos…</AppText></Card>}
    {state === 'empty' && <Card className="rounded-3xl bg-app-surface p-4"><AppText className="text-sm text-app-muted">Inicia sesión y configura tu hogar para ver los ingresos.</AppText></Card>}
    {state === 'error' && <Card className="rounded-3xl bg-app-surface p-4"><AppText className="text-sm text-status-over">{error}</AppText><Pressable onPress={() => setReload((value) => value + 1)}><AppText className="mt-2 font-semibold text-app-ink">Reintentar</AppText></Pressable></Card>}
    {state === 'ready' && members.map((member) => {
      const mine = member.user_id === ownId;
      const entries = incomes.filter((income) => income.user_id === member.user_id);
      return <Card key={member.user_id} className="gap-3 rounded-3xl bg-app-surface p-4"><View className="flex-row items-center gap-3"><View className="h-10 w-10 items-center justify-center rounded-full" style={{ backgroundColor: member.color }}><AppText className="font-semibold text-white">{member.display_name.slice(0, 1)}</AppText></View><AppText className="flex-1 text-sm font-semibold text-app-ink">{member.display_name}{mine ? ' (tú)' : ''}</AppText><AppText className="text-sm font-bold text-app-ink">{formatCurrency(totals.get(member.user_id) ?? 0)}</AppText></View>
        {entries.map((income) => {
          const draft = drafts[income.id];
          const editing = editingId === income.id;
          const deleting = deleteId === income.id;
          return <View key={income.id} className="gap-2 border-t border-app-divider pt-3"><View className="flex-row items-center justify-between"><AppText className="text-sm font-medium text-app-ink">{income.source || 'Ingreso'}</AppText><AppText className="text-sm font-semibold text-app-ink">{formatCurrency(income.amount)}</AppText></View><AppText className="text-xs text-app-muted">Recibido {income.received_on ?? 'sin fecha registrada'} · cubre {getMonthLabel(income.month)}</AppText>
            {mine && !editing && !deleting && <View className="flex-row justify-end gap-4"><Pressable onPress={() => { setError(''); setDeleteId(income.id); }}><AppText className="text-xs text-status-over">Eliminar</AppText></Pressable><Pressable onPress={() => { setEditingId(income.id); setDrafts((current) => ({ ...current, [income.id]: { source: income.source ?? '', amount: String(income.amount), receivedOn: income.received_on ?? '', month: income.month } })); }}><AppText className="text-xs font-medium text-app-muted">Editar</AppText></Pressable></View>}
            {mine && editing && draft && <View className="gap-2"><TextInput accessibilityLabel="Origen del ingreso" className="rounded-xl bg-app-background px-3 py-2.5 text-sm text-app-ink" onChangeText={(source) => setDrafts((current) => ({ ...current, [income.id]: { ...draft, source } }))} placeholder="Origen" value={draft.source} /><TextInput accessibilityLabel="Monto del ingreso" className="rounded-xl bg-app-background px-3 py-2.5 text-sm text-app-ink" keyboardType="decimal-pad" onChangeText={(amount) => setDrafts((current) => ({ ...current, [income.id]: { ...draft, amount } }))} value={draft.amount} /><TextInput accessibilityLabel="Fecha recibida" className="rounded-xl bg-app-background px-3 py-2.5 text-sm text-app-ink" onChangeText={(receivedOn) => setDrafts((current) => ({ ...current, [income.id]: { ...draft, receivedOn } }))} placeholder="Recibido · AAAA-MM-DD" value={draft.receivedOn} /><TextInput accessibilityLabel="Mes que cubre este ingreso" className="rounded-xl bg-app-background px-3 py-2.5 text-sm text-app-ink" onChangeText={(targetMonth) => setDrafts((current) => ({ ...current, [income.id]: { ...draft, month: targetMonth } }))} placeholder="Cubre · AAAA-MM-01" value={draft.month} /><View className="flex-row justify-end gap-2"><Pressable onPress={() => setEditingId(null)} className="rounded-xl border border-app-divider px-3 py-2"><AppText className="text-xs text-app-muted">Cancelar</AppText></Pressable><Pressable disabled={saving} onPress={() => void updateIncome(income)} className="rounded-xl bg-summary-background px-3 py-2"><AppText className="text-xs font-semibold text-white">{saving ? 'Guardando…' : 'Guardar'}</AppText></Pressable></View></View>}
            {mine && deleting && <View className="flex-row items-center justify-end gap-2"><AppText className="mr-auto text-xs text-app-muted">¿Eliminar este ingreso?</AppText><Pressable onPress={() => setDeleteId(null)}><AppText className="text-xs text-app-muted">Cancelar</AppText></Pressable><Pressable disabled={saving} onPress={() => void deleteIncome(income.id)}><AppText className="text-xs font-semibold text-status-over">Confirmar</AppText></Pressable></View>}
          </View>;
        })}
        {entries.length === 0 && <AppText className="text-xs text-app-muted">Sin ingresos registrados este mes.</AppText>}
      </Card>;
    })}
    {state === 'ready' && <Card className="gap-3 rounded-3xl bg-app-surface p-4"><AppText className="font-semibold text-app-ink">Agregar ingreso para {getMonthLabel(month)}</AppText><TextInput accessibilityLabel="Origen del ingreso nuevo" className="rounded-xl bg-app-background px-3 py-3 text-sm text-app-ink" onChangeText={setNewSource} placeholder="Nómina, compensación, vales…" value={newSource} /><TextInput accessibilityLabel="Monto del ingreso nuevo" className="rounded-xl bg-app-background px-3 py-3 text-sm text-app-ink" keyboardType="decimal-pad" onChangeText={setNewAmount} placeholder="Monto" value={newAmount} /><AppText className="text-xs font-medium text-app-muted">Fecha en que llegó</AppText><TextInput accessibilityLabel="Fecha recibida del ingreso nuevo" className="rounded-xl bg-app-background px-3 py-3 text-sm text-app-ink" onChangeText={(value) => { setReceivedOn(value); if (/^\d{4}-\d{2}-\d{2}$/.test(value)) setMonth(suggestedIncomeMonth(value)); }} placeholder="AAAA-MM-DD" value={receivedOn} /><AppText className="text-xs text-app-muted">Mes que cubrirá: {getMonthLabel(month)}. Los ingresos recibidos desde el día 25 sugieren el mes siguiente; puedes cambiarlo arriba.</AppText><Pressable disabled={saving} onPress={() => void addIncome()} className="items-center rounded-xl bg-summary-background px-4 py-3"><AppText className="text-sm font-semibold text-white">{saving ? 'Guardando…' : '+ Agregar ingreso'}</AppText></Pressable></Card>}
    {error !== '' && state === 'ready' && <AppText accessibilityRole="alert" className="text-sm text-status-over">{error}</AppText>}
  </ScrollView><BottomNavigation /></View></>;
}
