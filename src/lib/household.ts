import { supabase } from '@/lib/supabase';

export type HouseholdContext = {
  householdId: string;
  userId: string;
};

export async function getHouseholdContext(): Promise<HouseholdContext | null> {
  const { data: auth, error: authError } = await supabase.auth.getUser();
  if (authError) {
    const missingSession = authError.name === 'AuthSessionMissingError' || /auth session missing/i.test(authError.message);
    if (missingSession) return null;
    throw authError;
  }
  if (!auth.user) return null;

  const { data, error } = await supabase
    .from('household_members')
    .select('household_id')
    .eq('user_id', auth.user.id)
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;

  return { householdId: data.household_id, userId: auth.user.id };
}

export function formatCurrency(value: number | string) {
  return new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN',
    maximumFractionDigits: 0,
  }).format(Number(value) || 0);
}

export function monthRange(month: string) {
  const [year, monthNumber] = month.split('-').map(Number);
  const start = new Date(year, monthNumber - 1, 1);
  const end = new Date(year, monthNumber, 0);
  const asDate = (date: Date) =>
    `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  return { start: asDate(start), end: asDate(end) };
}

export function localDateKey(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function friendlyError(error: unknown) {
  if (error && typeof error === 'object') {
    const candidate = error as { code?: unknown; message?: unknown };
    const code = typeof candidate.code === 'string' ? candidate.code : '';
    const message = typeof candidate.message === 'string' ? candidate.message : '';
    if (['PGRST204', 'PGRST205', '42P01', '42703'].includes(code) || /schema cache|could not find the table|does not exist/i.test(message)) {
      return 'Falta aplicar una o más migraciones de la base de datos. Ejecuta las migraciones del proyecto y vuelve a intentarlo.';
    }
    if (message) return message;
  }
  return 'Ocurrió un error inesperado.';
}
