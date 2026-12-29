export function toMonthKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-01`;
}

export function currentMonthKey(date = new Date()) {
  return toMonthKey(date);
}

export function normalizeMonthKey(value: string | undefined) {
  if (value && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [year, month] = value.split('-').map(Number);
    if (month >= 1 && month <= 12) {
      return `${year}-${String(month).padStart(2, '0')}-01`;
    }
  }

  return currentMonthKey();
}

export function getMonthLabel(month: string) {
  const [year, numericMonth] = month.split('-').map(Number);
  const label = new Intl.DateTimeFormat('es-MX', {
    month: 'long',
    year: 'numeric',
  }).format(new Date(year, numericMonth - 1, 1));

  return label.charAt(0).toUpperCase() + label.slice(1);
}

export function shiftMonth(month: string, offset: number) {
  const [year, numericMonth] = month.split('-').map(Number);
  return toMonthKey(new Date(year, numericMonth - 1 + offset, 1));
}

export function suggestedIncomeMonth(receivedOn: string) {
  const [year, month, day] = receivedOn.split('-').map(Number);
  if (!year || !month || !day) return currentMonthKey();
  const firstOfMonth = new Date(year, month - 1, 1);
  if (day >= 25) firstOfMonth.setMonth(firstOfMonth.getMonth() + 1);
  return normalizeMonthKey(toMonthKey(firstOfMonth));
}
