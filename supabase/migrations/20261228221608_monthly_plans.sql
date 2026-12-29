create table public.monthly_plans (
  id             uuid primary key default gen_random_uuid(),
  household_id   uuid not null references public.households(id) on delete cascade,
  category_id    uuid not null references public.budget_categories(id) on delete cascade,
  month          date not null check (extract(day from month) = 1),
  planned_amount numeric(12,2) not null check (planned_amount >= 0),
  updated_at     timestamptz not null default now(),
  unique (category_id, month)
);

create index on public.monthly_plans (household_id, month);

alter table public.monthly_plans enable row level security;

create policy "members manage monthly plans" on public.monthly_plans
  for all using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));

-- Seed each month from the latest earlier plan, falling back to the base amount.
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
         coalesce(
           (select mp.planned_amount from public.monthly_plans mp
             where mp.category_id = c.id and mp.month < v_month
             order by mp.month desc limit 1),
           c.planned_amount)
  from public.budget_categories c
  join public.budgets b on b.id = c.budget_id
  where c.household_id = p_household and not b.archived
  on conflict (category_id, month) do nothing;
end;
$$;

grant execute on function public.ensure_month_plan(uuid, date) to authenticated;
