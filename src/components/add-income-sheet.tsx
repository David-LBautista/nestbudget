import DateTimePicker from '@react-native-community/datetimepicker';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, TextInput, View, useWindowDimensions, type TextInputProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui/app-text';
import { ToastHost, useToast } from '@/components/toast-provider';
import { formatCurrency } from '@/lib/household';
import { shiftMonth, toMonthKey } from '@/lib/month';

const SOURCES = ['Nómina', 'Compensación', 'Vales', 'Remanente', 'Otro'];

export type IncomeValue = { amount: number; source: string; received_on: string; month: string };
export type ExistingIncome = { amount: number | string; source: string | null; received_on: string | null; month: string };

type AddIncomeSheetProps = {
  visible: boolean;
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

export function AddIncomeSheet({ visible, initialMonth, initial, onClose, onSave }: AddIncomeSheetProps) {
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const { showToast } = useToast();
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
    if (!Number.isFinite(value) || value <= 0) { const message = 'Escribe un monto mayor a cero.'; setError(message); showToast(message, 'error'); return; }
    setSaving(true);
    setError('');
    try {
      await onSave({ amount: value, source, received_on: toIso(date), month: targetMonth });
      onClose();
    } catch (saveError) {
      const message = saveError instanceof Error ? saveError.message : 'No pudimos guardar el ingreso.';
      setError(message);
      showToast(message, 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        className="flex-1"
      >
        <View className="flex-1 justify-end px-3" style={{ paddingBottom: Math.max(insets.bottom, 14) }}>
          <Pressable accessibilityLabel="Cerrar panel de ingreso" onPress={onClose} className="absolute inset-0 bg-black/40" />
          <View
            className="w-full overflow-hidden rounded-[20px] bg-app-surface"
            style={{ maxHeight: windowHeight * 0.82, zIndex: 1 }}
          >
          <ScrollView keyboardShouldPersistTaps="handled" style={{ maxHeight: windowHeight * 0.82 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 14, paddingTop: 7, paddingBottom: 14 }}>
            <View className="mb-1 h-1 w-10 self-center rounded-full bg-app-divider" />
            <View className="flex-row items-center justify-between">
              <View className="min-w-0 flex-1">
                <AppText className="text-[11px] font-medium text-app-muted">Ingreso para {monthName(targetMonth).toLowerCase()}</AppText>
                <AppText className="text-base font-bold leading-5 text-app-ink">{initial ? 'Editar ingreso' : 'Nuevo ingreso'}</AppText>
              </View>
              <Pressable accessibilityLabel="Cerrar" onPress={onClose} className="h-8 w-8 items-center justify-center rounded-full bg-app-background"><SymbolView name={{ ios: 'xmark', android: 'close', web: 'close' }} size={14} tintColor="#18181b" /></Pressable>
            </View>

            <AppText className="mt-1 text-[11px] font-semibold text-app-muted">Monto</AppText>
            <View className="h-10 flex-row items-center rounded-xl border-[1.5px] border-app-ink bg-white px-2.5">
              <AppText className="mr-1 text-lg font-bold text-app-ink">$</AppText>
              <TextInput
                accessibilityLabel="Monto del ingreso"
                className="min-w-0 flex-1 py-0 text-lg font-bold text-app-ink"
                keyboardType="decimal-pad"
                onChangeText={(value) => { setAmount(value); setError(''); }}
                placeholder="0"
                placeholderTextColor="#a1a1aa"
                selectTextOnFocus
                value={amount}
              />
            </View>
            <AppText className="text-[10px] text-app-muted">{initial ? `Antes: ${formatCurrency(initial.amount)} · llegó ${shortDate(initialDate)}` : `Se suma al disponible de ${monthName(targetMonth).toLowerCase()}.`}</AppText>

            <AppText className="mt-1 text-[11px] font-semibold text-app-muted">Fuente</AppText>
            {[sourceChoices.slice(0, 3), sourceChoices.slice(3)].map((row, index) => <View key={index} className="flex-row gap-1.5">
              {row.map((item) => {
                const active = source === item;
                return <Pressable key={item} onPress={() => setSource(item)} className={`h-8 justify-center rounded-full px-3 ${active ? 'bg-summary-background' : 'bg-app-background'}`}><AppText className={`text-xs font-medium ${active ? 'text-white' : 'text-app-ink'}`}>{item}</AppText></Pressable>;
              })}
            </View>)}

            <AppText className="mt-1 text-[11px] font-semibold text-app-muted">Fecha recibida</AppText>
            {Platform.OS === 'web' ? <TextInput
              {...webDateProps}
              accessibilityLabel="Fecha recibida"
              className="h-9 rounded-xl border border-app-divider bg-white px-3 text-xs text-app-ink"
              onChangeText={(value) => { if (value) pickDate(fromIso(value)); }}
              value={toIso(date)}
            /> : <Pressable onPress={() => setShowPicker((shown) => !shown)} className="h-9 flex-row items-center justify-between rounded-xl border border-app-divider bg-white px-3">
              <AppText className="text-xs font-medium text-app-ink">{shortDate(date)}</AppText>
              <SymbolView name={{ ios: 'calendar', android: 'calendar_month', web: 'calendar_month' }} size={16} tintColor="#52525b" />
            </Pressable>}
            {showPicker && Platform.OS !== 'web' && <DateTimePicker
              value={date}
              mode="date"
              display={Platform.OS === 'ios' ? 'compact' : 'default'}
              onChange={(_, value) => { setShowPicker(false); if (value) pickDate(value); }}
            />}

            <AppText className="mt-1 text-[11px] font-semibold text-app-muted">¿Para qué mes es?</AppText>
            <View className="gap-1.5">
              {dateOptions.map((option, index) => {
                const active = targetMonth === option;
                return <Pressable key={option} onPress={() => setTargetMonth(option)} className={`min-h-[46px] flex-row items-center gap-2.5 rounded-xl border px-2.5 py-1.5 ${active ? 'border-app-ink bg-[#fafafa]' : 'border-app-divider bg-white'}`}>
                  <View className={`h-4 w-4 items-center justify-center rounded-full border ${active ? 'border-app-ink' : 'border-[#a1a1aa]'}`}>
                    {active && <View className="h-2 w-2 rounded-full bg-app-ink" />}
                  </View>
                  <View className="min-w-0 flex-1">
                    <AppText className="text-xs font-semibold text-app-ink">{monthName(option)}</AppText>
                    <AppText className="text-[10px] leading-3 text-app-muted">{index === 0 ? 'Se suma al disponible de este mes' : 'Se suma al disponible del mes siguiente'}</AppText>
                  </View>
                </Pressable>;
              })}
            </View>
            {error !== '' && <AppText accessibilityRole="alert" className="text-xs text-status-over">{error}</AppText>}
            <Pressable disabled={saving} onPress={() => void save()} className="mt-1 h-[42px] items-center justify-center rounded-xl bg-summary-background disabled:opacity-60">
              <AppText className="text-xs font-semibold text-white">{saving ? 'Guardando…' : 'Guardar ingreso'}</AppText>
            </Pressable>
          </ScrollView>
          </View>
          <ToastHost />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
