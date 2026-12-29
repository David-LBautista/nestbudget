-- Keep the department colors in sync with the app's editable palette.
update public.budgets
set color = case name
  when 'Casa La Perla' then '#EA580C'
  when 'Yo en Veracruz' then '#0D9488'
  when 'Ahorro' then '#7C3AED'
  else color
end
where name in ('Casa La Perla', 'Yo en Veracruz', 'Ahorro');

update public.household_members
set color = case upper(color)
  when '#3B82F6' then '#2563EB'
  when '#EC4899' then '#DB2777'
  else color
end
where upper(color) in ('#3B82F6', '#EC4899');

-- New households should start with the same palette as the dashboard.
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
