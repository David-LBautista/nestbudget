alter table public.budgets
  add column goal_amount numeric(12,2) check (goal_amount >= 0);

update public.budgets
set goal_amount = 90000
where is_savings = true;
