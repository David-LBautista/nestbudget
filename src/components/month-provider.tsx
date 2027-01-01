import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';

import { currentMonthKey } from '@/lib/month';

type MonthContextValue = {
  month: string;
  setMonth: (month: string) => void;
};

const MonthContext = createContext<MonthContextValue | null>(null);

export function MonthProvider({ children }: { children: ReactNode }) {
  const [month, setMonth] = useState(currentMonthKey());
  const value = useMemo(() => ({ month, setMonth }), [month]);
  return <MonthContext.Provider value={value}>{children}</MonthContext.Provider>;
}

export function useMonth() {
  const context = useContext(MonthContext);
  if (!context) throw new Error('useMonth debe usarse dentro de MonthProvider.');
  return context;
}
