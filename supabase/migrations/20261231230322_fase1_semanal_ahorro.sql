-- =========================================================
-- 1. Conceptos: día de pago y periodo
-- =========================================================
alter table public.budget_categories
  add column if not exists due_day int check (due_day between 0 and 31),
  add column if not exists period text not null default 'monthly'
    check (period in ('monthly', 'weekly'));

-- =========================================================
-- 2. Miembros: día en que cobra cada uno
-- =========================================================
alter table public.household_members
  add column if not exists pay_day int check (pay_day between 0 and 31);

-- =========================================================
-- 3. Helper: cuántos lunes tiene un mes
-- =========================================================
create or replace function public.mondays_in_month(p_month date)
returns int
language sql immutable set search_path = ''
as $$
  select count(*)::int
  from generate_series(
    date_trunc('month', p_month)::date,
    (date_trunc('month', p_month) + interval '1 month' - interval '1 day')::date,
    interval '1 day'
  ) d
  where extract(isodow from d) = 1;
$$;

-- =========================================================
-- 4. Vista: monto planeado del mes por concepto
-- =========================================================
create or replace view public.monthly_plan_totals
with (security_invoker = true) as
select
  p.household_id,
  p.month,
  p.category_id,
  c.budget_id,
  c.name,
  c.period,
  c.due_day,
  b.is_savings,
  p.planned_amount as amount,
  case when c.period = 'weekly'
       then p.planned_amount * public.mondays_in_month(p.month)
       else p.planned_amount end as planned_month
from public.monthly_plans p
join public.budget_categories c on c.id = p.category_id
join public.budgets b on b.id = c.budget_id
where not b.archived;

-- =========================================================
-- 5. month_summary: cuenta semanales
-- =========================================================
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
      coalesce((select sum(t.planned_month) from public.monthly_plan_totals t, m
                 where t.household_id = p_household and t.month = m.d), 0) as planned,
      coalesce((select sum(e.amount) from public.expenses e, m
                 where e.household_id = p_household
                   and e.spent_on >= m.d and e.spent_on < (m.d + interval '1 month')), 0) as spent
  )
  select carryover, income, planned, spent, carryover + income - planned from v;
$$;

-- =========================================================
-- 6. suggest_savings
-- =========================================================
create or replace function public.suggest_savings(
  p_household uuid, p_month date, p_buffer numeric default 1000
)
returns table (
  carryover numeric,
  income numeric,
  planned numeric,
  saved numeric,
  buffer numeric,
  free numeric,
  can_save numeric
)
language sql stable security invoker set search_path = ''
as $$
  with m as (select date_trunc('month', p_month)::date as d),
  cats as (
    select t.is_savings, t.planned_month,
           coalesce((select sum(e.amount) from public.expenses e
                      where e.category_id = t.category_id
                        and e.spent_on >= m.d and e.spent_on < m.d + interval '1 month'), 0) as spent
    from public.monthly_plan_totals t, m
    where t.household_id = p_household and t.month = m.d
  ),
  tot as (
    select
      coalesce(sum(greatest(planned_month, spent)) filter (where not is_savings), 0) as planned,
      coalesce(sum(spent) filter (where is_savings), 0) as saved
    from cats
  ),
  s as (select * from public.month_summary(p_household, p_month))
  select s.carryover, s.income, tot.planned, tot.saved, p_buffer,
         s.carryover + s.income - tot.planned - tot.saved,
         greatest(0, s.carryover + s.income - tot.planned - tot.saved - p_buffer)
  from s, tot;
$$;

-- =========================================================
-- 7. Tablas de consejos
-- =========================================================
create table if not exists public.weekly_advice (
  household_id uuid not null references public.households(id) on delete cascade,
  week_start date not null,
  content jsonb not null,
  created_at timestamptz not null default now(),
  primary key (household_id, week_start)
);

create table if not exists public.monthly_insights (
  household_id uuid not null references public.households(id) on delete cascade,
  month date not null,
  content jsonb not null,
  created_at timestamptz not null default now(),
  primary key (household_id, month)
);

alter table public.weekly_advice enable row level security;
alter table public.monthly_insights enable row level security;

create policy "members manage advice" on public.weekly_advice
  for all using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));

create policy "members manage insights" on public.monthly_insights
  for all using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));

grant execute on function public.mondays_in_month(date) to authenticated;
grant execute on function public.month_summary(uuid, date) to authenticated;
grant execute on function public.suggest_savings(uuid, date, numeric) to authenticated;