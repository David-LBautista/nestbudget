import { useCallback, useEffect, useState } from 'react';

import { friendlyError } from '@/lib/household';
import { supabase } from '@/lib/supabase';

export type PlanTotal = { category_id: string; budget_id: string; name: string; period: 'monthly' | 'weekly'; due_day: number | null; is_savings: boolean; amount: number | string; planned_month: number | string };

export function usePlanTotals(householdId: string, month: string) {
  const [items, setItems] = useState<PlanTotal[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const reload = useCallback(async () => {
    if (!householdId || !month) return;
    setLoading(true);
    setError('');
    try {
      const { data, error: loadError } = await supabase
        .from('monthly_plan_totals')
        .select('category_id, budget_id, name, period, due_day, is_savings, amount, planned_month')
        .eq('household_id', householdId)
        .eq('month', month);
      if (loadError) throw loadError;
      setItems(data ?? []);
    } catch (loadError) {
      setError(friendlyError(loadError));
    } finally {
      setLoading(false);
    }
  }, [householdId, month]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void reload();
  }, [reload]);

  return { items, loading, error, reload };
}
