import DateTimePicker from '@react-native-community/datetimepicker';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, TextInput, View, type TextInputProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui/app-text';
import { shiftMonth, toMonthKey } from '@/lib/month';

const SOURCES = ['Nómina', 'Compensación', 'Vales', 'Remanente', 'Otro'];

export type IncomeValue = { amount: number; source: string; received_on: string; month: string };
export type ExistingIncome = { amount: number | string; source: string | null; received_on: string | null; month: string };

type AddIncomeSheetProps = {
  initialMonth: string;
  initial?: ExistingIncome;
  onClose: () => void;
  onSave: (value: IncomeValue) => Promise<void>;
};

function toIso(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function fromIso(value: string | null | undefined) {
  if (!value) return new Date();
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day, 12);
}

function monthName(value: string) {
  const [year, month] = value.split('-').map(Number);
  const label = new Intl.DateTimeFormat('es-MX', { month: 'long' }).format(new Date(year, month - 1, 1));
  return label.charAt(0).toUpperCase() + label.slice(1);
}

function shortDate(date: Date) {
  return new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'long', year: 'numeric' }).format(date);
}

export function AddIncomeSheet({ initialMonth, initial, onClose, onSave }: AddIncomeSheetProps) {
  const insets = useSafeAreaInsets();
  const initialDate = fromIso(initial?.received_on);
  const receivedMonth = toMonthKey(initialDate);
  const followingMonth = shiftMonth(receivedMonth, 1);
  const initialTargetMonth = initial?.month ?? initialMonth;
  const [amount, setAmount] = useState(initial ? String(initial.amount) : '');
  const [source, setSource] = useState(initial?.source ?? 'Nómina');
  const [date, setDate] = useState(initialDate);
  const [dateOptions, setDateOptions] = useState(
    initialTargetMonth === receivedMonth || initialTargetMonth === followingMonth
      ? [receivedMonth, followingMonth]
      : [initialTargetMonth, shiftMonth(initialTargetMonth, 1)],
  );
  const [targetMonth, setTargetMonth] = useState(initialTargetMonth);
  const [showPicker, setShowPicker] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const sourceChoices = source && !SOURCES.includes(source) ? [...SOURCES, source] : SOURCES;

  const webDateProps = { type: 'date' } as TextInputProps;

  function pickDate(nextDate: Date) {
    setDate(nextDate);
    const nextReceivedMonth = toMonthKey(nextDate);
    const nextMonth = shiftMonth(nextReceivedMonth, 1);
    setDateOptions([nextReceivedMonth, nextMonth]);
    setTargetMonth(nextDate.getDate() >= 25 ? nextMonth : nextReceivedMonth);
    setError('');
  }

  async function save() {
    const value = Number(amount.replace(/,/g, '').replace('$', '').trim());
    if (!Number.isFinite(value) || value <= 0) { setError('Escribe un monto mayor a cero.'); return; }
    setSaving(true);
    setError('');
    try {
      await onSave({ amount: value, source, received_on: toIso(date), month: targetMonth });
      onClose();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'No pudimos guardar el ingreso.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <View className="flex-1 justify-end">
        <Pressable accessibilityLabel="Cerrar panel de ingreso" onPress={onClose} className="absolute inset-0 bg-black/40" />
        <View className="max-h-[86%] rounded-t-[28px] bg-app-surface" style={{ paddingBottom: Math.max(insets.bottom, 12) + 14 }}>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 10, paddingHorizontal: 20, paddingTop: 8, paddingBottom: 6 }}>
            <View className="mb-1 h-1.5 w-10 self-center rounded-full bg-app-divider" />
            <View className="flex-row items-center justify-between">
              <AppText className="text-lg font-bold text-app-ink">{initial ? 'Editar ingreso' : 'Nuevo ingreso'}</AppText>
              <Pressable accessibilityLabel="Cerrar" onPress={onClose} className="h-9 w-9 items-center justify-center rounded-full bg-app-background"><SymbolView name={{ ios: 'xmark', android: 'close', web: 'close' }} size={16} tintColor="#18181b" /></Pressable>
            </View>

            <View className="h-[58px] w-full flex-row items-center justify-center">
              <AppText className="text-[36px] font-bold text-app-ink">$</AppText>
              <TextInput
                accessibilityLabel="Monto del ingreso"
                autoFocus
                className="w-44 text-center text-[42px] font-bold text-app-ink"
                keyboardType="decimal-pad"
                onChangeText={(value) => { setAmount(value); setError(''); }}
                placeholder="0"
                placeholderTextColor="#a1a1aa"
                selectTextOnFocus
                value={amount}
              />
            </View>

            <AppText className="text-xs font-semibold text-app-muted">Fuente</AppText>
            {[sourceChoices.slice(0, 3), sourceChoices.slice(3)].map((row, index) => <View key={index} className="flex-row gap-2">
              {row.map((item) => {
                const active = source === item;
                return <Pressable key={item} onPress={() => setSource(item)} className={`h-9 justify-center rounded-full px-3.5 ${active ? 'bg-summary-background' : 'bg-app-background'}`}><AppText className={`text-sm font-medium ${active ? 'text-white' : 'text-app-ink'}`}>{item}</AppText></Pressable>;
              })}
            </View>)}

            <AppText className="mt-1 text-xs font-semibold text-app-muted">Fecha recibida</AppText>
            {Platform.OS === 'web' ? <TextInput
              {...webDateProps}
              accessibilityLabel="Fecha recibida"
              className="h-10 rounded-xl border border-app-divider bg-app-background px-3 text-sm text-app-ink"
              onChangeText={(value) => { if (value) pickDate(fromIso(value)); }}
              value={toIso(date)}
            /> : <Pressable onPress={() => setShowPicker((shown) => !shown)} className="h-10 flex-row items-center justify-between rounded-xl bg-app-background px-3">
              <AppText className="text-sm font-medium text-app-ink">{shortDate(date)}</AppText>
              <SymbolView name={{ ios: 'calendar', android: 'calendar_month', web: 'calendar_month' }} size={18} tintColor="#52525b" />
            </Pressable>}
            {showPicker && Platform.OS !== 'web' && <DateTimePicker
              value={date}
              mode="date"
              display={Platform.OS === 'ios' ? 'inline' : 'default'}
              onChange={(_, value) => { setShowPicker(false); if (value) pickDate(value); }}
            />}

            <AppText className="mt-1 text-xs font-semibold text-app-muted">¿Para qué mes es?</AppText>
            <View className="flex-row rounded-2xl bg-app-background p-1">
              {dateOptions.map((option) => {
                const active = targetMonth === option;
                return <Pressable key={option} onPress={() => setTargetMonth(option)} className={`h-10 flex-1 items-center justify-center rounded-xl ${active ? 'bg-white' : ''}`}><AppText className={`text-sm font-medium ${active ? 'font-semibold text-app-ink' : 'text-app-muted'}`}>{monthName(option)}</AppText></Pressable>;
              })}
            </View>
            {error !== '' && <AppText accessibilityRole="alert" className="text-sm text-status-over">{error}</AppText>}
            <Pressable disabled={saving} onPress={() => void save()} className="mt-1 h-[50px] items-center justify-center rounded-2xl bg-summary-background disabled:opacity-60">
              <AppText className="text-sm font-semibold text-white">{saving ? 'Guardando…' : 'Guardar ingreso'}</AppText>
            </Pressable>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
