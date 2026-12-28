-- =========================================================
-- Tablas
-- =========================================================
create table public.households (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  invite_code text not null unique default upper(substr(md5(random()::text), 1, 6)),
  created_by  uuid not null default auth.uid() references auth.users(id),
  created_at  timestamptz not null default now()
);

create table public.household_members (
  household_id uuid not null references public.households(id) on delete cascade,
  user_id      uuid not null references auth.users(id) on delete cascade,
  display_name text not null,
  color        text not null default '#3B82F6',
  role         text not null default 'member' check (role in ('owner', 'member')),
  joined_at    timestamptz not null default now(),
  primary key (household_id, user_id)
);

create table public.budgets (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  name         text not null,
  color        text not null default '#6366F1',
  icon         text,
  is_savings   boolean not null default false,
  sort_order   int not null default 0,
  archived     boolean not null default false,
  created_at   timestamptz not null default now()
);

create table public.budget_categories (
  id             uuid primary key default gen_random_uuid(),
  budget_id      uuid not null references public.budgets(id) on delete cascade,
  household_id   uuid not null references public.households(id) on delete cascade,
  name           text not null,
  planned_amount numeric(12,2) not null default 0 check (planned_amount >= 0),
  sort_order     int not null default 0,
  created_at     timestamptz not null default now()
);

create table public.monthly_incomes (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  user_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  month        date not null check (extract(day from month) = 1), -- siempre día 1 del mes
  amount       numeric(12,2) not null check (amount >= 0),
  source       text, -- ej. "Sueldo", "Vales"
  created_at   timestamptz not null default now()
);

create table public.expenses (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  budget_id    uuid not null references public.budgets(id) on delete cascade,
  category_id  uuid references public.budget_categories(id) on delete set null,
  user_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  amount       numeric(12,2) not null check (amount > 0),
  description  text,
  spent_on     date not null default current_date,
  created_at   timestamptz not null default now()
);

create index on public.expenses (household_id, spent_on);
create index on public.expenses (budget_id, spent_on);
create index on public.monthly_incomes (household_id, month);

-- =========================================================
-- Helper: ¿el usuario actual pertenece al hogar?
-- =========================================================
create or replace function public.is_household_member(hid uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.household_members m
    where m.household_id = hid and m.user_id = auth.uid()
  );
$$;

-- =========================================================
-- RLS: solo los miembros ven y editan los datos de su hogar
-- =========================================================
alter table public.households        enable row level security;
alter table public.household_members enable row level security;
alter table public.budgets           enable row level security;
alter table public.budget_categories enable row level security;
alter table public.monthly_incomes   enable row level security;
alter table public.expenses          enable row level security;

create policy "members read household" on public.households
  for select using (public.is_household_member(id));
create policy "members update household" on public.households
  for update using (public.is_household_member(id));

create policy "members read members" on public.household_members
  for select using (public.is_household_member(household_id));
create policy "update own member profile" on public.household_members
  for update using (user_id = auth.uid());

create policy "members manage budgets" on public.budgets
  for all using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));

create policy "members manage categories" on public.budget_categories
  for all using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));

create policy "members read incomes" on public.monthly_incomes
  for select using (public.is_household_member(household_id));
create policy "manage own incomes" on public.monthly_incomes
  for all using (user_id = auth.uid())
  with check (user_id = auth.uid() and public.is_household_member(household_id));

create policy "members read expenses" on public.expenses
  for select using (public.is_household_member(household_id));
create policy "insert own expenses" on public.expenses
  for insert with check (user_id = auth.uid() and public.is_household_member(household_id));
create policy "update own expenses" on public.expenses
  for update using (user_id = auth.uid());
create policy "delete own expenses" on public.expenses
  for delete using (user_id = auth.uid());

-- =========================================================
-- Vista: gastado por mes, departamento, concepto y persona
-- =========================================================
create view public.monthly_spending
with (security_invoker = true) as
select
  household_id,
  budget_id,
  category_id,
  user_id,
  date_trunc('month', spent_on)::date as month,
  sum(amount) as total
from public.expenses
group by household_id, budget_id, category_id, user_id, date_trunc('month', spent_on);

-- =========================================================
-- RPC: crear hogar (con tu presupuesto precargado)
-- =========================================================
create or replace function public.create_household(
  p_name text, p_display_name text, p_color text default '#3B82F6'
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
  values (v_household, 'Casa La Perla', '#F97316', 1) returning id into v_casa;
  insert into public.budgets (household_id, name, color, sort_order)
  values (v_household, 'Yo en Veracruz', '#14B8A6', 2) returning id into v_yo;
  insert into public.budgets (household_id, name, color, sort_order, is_savings)
  values (v_household, 'Ahorro', '#3B82F6', 3, true) returning id into v_ahorro;

  insert into public.budget_categories (budget_id, household_id, name, planned_amount, sort_order) values
    (v_casa, v_household, 'Renta', 4000, 1),
    (v_casa, v_household, 'Coche', 12000, 2),
    (v_casa, v_household, 'Colegiatura', 3000, 3),
    (v_casa, v_household, 'Despensa', 4000, 4),
    (v_casa, v_household, 'Gasolina', 4000, 5),
    (v_casa, v_household, 'Teléfonos', 1500, 6),
    (v_casa, v_household, 'Luz, agua y gas', 1500, 7),
    (v_casa, v_household, 'Gastos varios', 3000, 8),
    (v_yo, v_household, 'Cuarto', 2700, 1),
    (v_yo, v_household, 'Comida', 3000, 2),
    (v_yo, v_household, 'Camión urbano', 450, 3),
    (v_yo, v_household, 'Viajes a La Perla', 1400, 4),
    (v_yo, v_household, 'Básicos', 400, 5),
    (v_ahorro, v_household, 'Fondo de emergencia', 7000, 1);

  return v_household;
end;
$$;

-- =========================================================
-- RPC: unirse a un hogar con código
-- =========================================================
create or replace function public.join_household(
  p_code text, p_display_name text, p_color text default '#EC4899'
) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare v_household uuid;
begin
  select id into v_household from public.households
  where invite_code = upper(trim(p_code));

  if v_household is null then
    raise exception 'Código de invitación inválido';
  end if;

  insert into public.household_members (household_id, user_id, display_name, color)
  values (v_household, auth.uid(), p_display_name, p_color)
  on conflict (household_id, user_id) do nothing;

  return v_household;
end;
$$;

grant execute on function public.create_household(text, text, text) to authenticated;
grant execute on function public.join_household(text, text, text) to authenticated;
grant execute on function public.is_household_member(uuid) to authenticated;
