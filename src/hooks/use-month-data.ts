import { useCallback, useEffect, useState } from 'react';

import { friendlyError, monthRange } from '@/lib/household';
import { supabase } from '@/lib/supabase';

export type MonthExpense = { id: string; budget_id: string; category_id: string | null; user_id: string; amount: number | string; description: string | null; spent_on: string };
export type MonthIncome = { id: string; user_id: string; amount: number | string; source: string | null; received_on: string | null; month: string };
export type MonthBudget = { id: string; name: string; color: string; icon: string | null; is_savings: boolean; sort_order: number; goal_amount: number | null };
export type MonthCategory = { id: string; budget_id: string; name: string; planned_amount: number | string; sort_order: number };
export type MonthSummary = { carryover: number | string; income: number | string; planned: number | string; spent: number | string; unassigned: number | string };

export function useMonthData(householdId: string, month: string) {
  const [expenses, setExpenses] = useState<MonthExpense[]>([]);
  const [incomes, setIncomes] = useState<MonthIncome[]>([]);
  const [budgets, setBudgets] = useState<MonthBudget[]>([]);
  const [categories, setCategories] = useState<MonthCategory[]>([]);
  const [summary, setSummary] = useState<MonthSummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const reload = useCallback(async () => {
    if (!householdId || !month) return;
    setLoading(true);
    setError('');
    try {
      const { start, end } = monthRange(month);
      const [expensesResult, incomesResult, budgetsResult, categoriesResult, summaryResult] = await Promise.all([
        supabase.from('expenses').select('id, budget_id, category_id, user_id, amount, description, spent_on').eq('household_id', householdId).gte('spent_on', start).lte('spent_on', end).order('spent_on', { ascending: false }),
        supabase.from('monthly_incomes').select('id, user_id, amount, source, received_on, month').eq('household_id', householdId).eq('month', month).order('created_at'),
        supabase.from('budgets').select('id, name, color, icon, is_savings, sort_order, goal_amount').eq('household_id', householdId).eq('archived', false).order('sort_order'),
        supabase.from('budget_categories').select('id, budget_id, name, planned_amount, sort_order').eq('household_id', householdId).order('sort_order'),
        supabase.rpc('month_summary', { p_household: householdId, p_month: month }),
      ]);
      const failed = [expensesResult, incomesResult, budgetsResult, categoriesResult, summaryResult].find((result) => result.error);
      if (failed?.error) throw failed.error;
      setExpenses(expensesResult.data ?? []);
      setIncomes(incomesResult.data ?? []);
      setBudgets(budgetsResult.data ?? []);
      setCategories(categoriesResult.data ?? []);
      setSummary(summaryResult.data?.[0] ?? null);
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

  return { expenses, incomes, budgets, categories, summary, loading, error, reload };
}
