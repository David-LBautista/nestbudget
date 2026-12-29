-- Income is assigned to the month it covers and keeps its actual receipt date.
alter table public.monthly_incomes
  add column received_on date;

-- A non-recurring category starts at zero in each new monthly plan.
alter table public.budget_categories
  add column is_recurring boolean not null default true;

-- January 2027 is the household's opening month. Remove template amounts and
-- uninitialized future plans so the family can allocate income from scratch.
update public.budget_categories set planned_amount = 0;
update public.budget_categories set name = U&'Tel\00e9fonos' where name = U&'Tel\fffdonos';
update public.budget_categories set name = U&'Cami\00f3n urbano' where name = U&'Cami\fffdn urbano';
update public.budget_categories set name = U&'B\00e1sicos' where name = U&'B\fffdsicos';
update public.monthly_plans
set planned_amount = 0, updated_at = now()
where month >= date '2027-01-01';

create or replace function public.ensure_month_plan(p_household uuid, p_month date)
returns void
language plpgsql security invoker set search_path = ''
as $$
declare v_month date := date_trunc('month', p_month)::date;
begin
  if not public.is_household_member(p_household) then
    raise exception 'No perteneces a este hogar';
  end if;

  insert into public.monthly_plans (household_id, category_id, month, planned_amount)
  select c.household_id, c.id, v_month,
         case when c.is_recurring then coalesce(
           (select mp.planned_amount from public.monthly_plans mp
             where mp.category_id = c.id and mp.month < v_month
             order by mp.month desc limit 1),
           c.planned_amount)
         else 0 end
  from public.budget_categories c
  join public.budgets b on b.id = c.budget_id
  where c.household_id = p_household and not b.archived
  on conflict (category_id, month) do nothing;
end;
$$;

create or replace function public.month_summary(p_household uuid, p_month date)
returns table (carryover numeric, income numeric, planned numeric, spent numeric, unassigned numeric)
language sql stable security invoker set search_path = ''
as $$
  with m as (select date_trunc('month', p_month)::date as d),
  v as (
    select
      coalesce((select sum(i.amount) from public.monthly_incomes i, m
                 where i.household_id = p_household
                   and i.month >= date '2027-01-01' and i.month < m.d), 0)
      - coalesce((select sum(e.amount) from public.expenses e, m
                 where e.household_id = p_household
                   and e.spent_on >= date '2027-01-01' and e.spent_on < m.d), 0) as carryover,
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

-- New households start with zero planned amounts and a separate fund goal.
create or replace function public.create_household(
  p_name text, p_display_name text, p_color text default '#2563EB'
) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_household uuid;
  v_casa uuid; v_yo uuid; v_ahorro uuid;
begin
  insert into public.households (name, created_by)
  values (p_name, auth.uid()) returning id into v_household;

  insert into public.household_members (household_id, user_id, display_name, color, role)
  values (v_household, auth.uid(), p_display_name, p_color, 'owner');

  insert into public.budgets (household_id, name, color, sort_order)
  values (v_household, 'Casa La Perla', '#EA580C', 1) returning id into v_casa;
  insert into public.budgets (household_id, name, color, sort_order)
  values (v_household, 'Yo en Veracruz', '#0D9488', 2) returning id into v_yo;
  insert into public.budgets (household_id, name, color, sort_order, is_savings, goal_amount)
  values (v_household, 'Ahorro', '#7C3AED', 3, true, 90000) returning id into v_ahorro;

  insert into public.budget_categories (budget_id, household_id, name, planned_amount, sort_order) values
    (v_casa, v_household, 'Renta', 0, 1),
    (v_casa, v_household, 'Coche', 0, 2),
    (v_casa, v_household, 'Colegiatura', 0, 3),
    (v_casa, v_household, 'Despensa', 0, 4),
    (v_casa, v_household, 'Gasolina', 0, 5),
    (v_casa, v_household, 'Teléfonos', 0, 6),
    (v_casa, v_household, 'Luz, agua y gas', 0, 7),
    (v_casa, v_household, 'Gastos varios', 0, 8),
    (v_yo, v_household, 'Cuarto', 0, 1),
    (v_yo, v_household, 'Comida', 0, 2),
    (v_yo, v_household, 'Camión urbano', 0, 3),
    (v_yo, v_household, 'Viajes a La Perla', 0, 4),
    (v_yo, v_household, 'Básicos', 0, 5),
    (v_ahorro, v_household, 'Fondo de emergencia', 0, 1);

  return v_household;
end;
$$;
