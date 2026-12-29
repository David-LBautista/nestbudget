create or replace function public.month_summary(p_household uuid, p_month date)
returns table (carryover numeric, income numeric, planned numeric, spent numeric, unassigned numeric)
language sql stable security invoker set search_path = ''
as $$
  with m as (select date_trunc('month', p_month)::date as d),
  v as (
    select
      coalesce((select sum(i.amount) from public.monthly_incomes i, m
                 where i.household_id = p_household and i.month < m.d), 0)
      - coalesce((select sum(e.amount) from public.expenses e, m
                 where e.household_id = p_household and e.spent_on < m.d), 0) as carryover,
      coalesce((select sum(i.amount) from public.monthly_incomes i, m
                 where i.household_id = p_household and i.month = m.d), 0) as income,
      coalesce((select sum(p.planned_amount) from public.monthly_plans p
                 join public.budget_categories c on c.id = p.category_id
                 join public.budgets b on b.id = c.budget_id, m
                 where p.household_id = p_household and p.month = m.d and not b.archived), 0) as planned,
      coalesce((select sum(e.amount) from public.expenses e, m
                 where e.household_id = p_household
                   and e.spent_on >= m.d and e.spent_on < (m.d + interval '1 month')), 0) as spent
  )
  select carryover, income, planned, spent, carryover + income - planned from v;
$$;

grant execute on function public.month_summary(uuid, date) to authenticated;
