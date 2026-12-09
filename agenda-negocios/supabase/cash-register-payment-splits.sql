create table if not exists public.cash_register_entry_payment_splits (
  cash_register_entry_id uuid not null
    references public.cash_register_entries(id) on delete cascade,
  business_id uuid not null
    references public.businesses(id) on delete cascade,
  payment_method text not null
    check (payment_method in ('cash', 'transfer', 'card')),
  amount numeric(12, 2) not null
    check (amount > 0),
  primary key (cash_register_entry_id, payment_method)
);

alter table public.cash_register_entry_payment_splits enable row level security;

drop policy if exists "Members can view cash register payment splits"
  on public.cash_register_entry_payment_splits;
create policy "Members can view cash register payment splits"
  on public.cash_register_entry_payment_splits for select to authenticated
  using (public.is_business_member(business_id));

revoke all on public.cash_register_entry_payment_splits from public, anon, authenticated;
grant select on public.cash_register_entry_payment_splits to authenticated;

create or replace function public.save_cash_register_entry_payment_splits(
  p_entry_id uuid,
  p_payments jsonb
)
returns setof public.cash_register_entry_payment_splits
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_business_id uuid;
  v_entry_amount numeric(12, 2);
  v_payment_count integer;
  v_payment_total numeric(12, 2);
begin
  select entry.business_id, entry.amount
    into v_business_id, v_entry_amount
    from public.cash_register_entries as entry
    where entry.id = p_entry_id
    for update;

  if not found then
    raise exception 'No se encontró el ingreso que querés editar.';
  end if;

  if not public.is_business_member(v_business_id, auth.uid()) then
    raise exception 'No tenés permiso para editar este ingreso.'
      using errcode = '42501';
  end if;

  if jsonb_typeof(p_payments) is distinct from 'array' then
    raise exception 'La distribución de pagos no tiene un formato válido.';
  end if;

  if jsonb_array_length(p_payments) = 0 then
    raise exception 'Indicá al menos un medio de pago.';
  end if;

  if exists (
    select 1
      from jsonb_to_recordset(p_payments)
        as payment(payment_method text, amount numeric)
      where payment.payment_method is null
        or payment.payment_method not in ('cash', 'transfer', 'card')
        or payment.amount is null
        or payment.amount <= 0
        or payment.amount <> round(payment.amount, 2)
  ) then
    raise exception 'Los medios de pago o sus importes no son válidos.';
  end if;

  select count(*), coalesce(sum(payment.amount), 0)
    into v_payment_count, v_payment_total
    from jsonb_to_recordset(p_payments)
      as payment(payment_method text, amount numeric);

  if v_payment_count <> (
    select count(distinct payment.payment_method)
      from jsonb_to_recordset(p_payments)
        as payment(payment_method text, amount numeric)
  ) then
    raise exception 'No repitas un medio de pago.';
  end if;

  if v_payment_total <> v_entry_amount then
    raise exception 'La suma de los medios de pago debe ser exactamente igual al ingreso original (%).',
      v_entry_amount;
  end if;

  delete from public.cash_register_entry_payment_splits
    where cash_register_entry_id = p_entry_id;

  insert into public.cash_register_entry_payment_splits (
    cash_register_entry_id,
    business_id,
    payment_method,
    amount
  )
  select
    p_entry_id,
    v_business_id,
    payment.payment_method,
    payment.amount
    from jsonb_to_recordset(p_payments)
      as payment(payment_method text, amount numeric);

  return query
    select split.*
      from public.cash_register_entry_payment_splits as split
      where split.cash_register_entry_id = p_entry_id
      order by split.payment_method;
end;
$$;

create or replace function public.update_cash_register_entry_and_clear_payment_splits(
  p_entry_id uuid,
  p_description text,
  p_amount numeric,
  p_payment_method text,
  p_item_type text
)
returns public.cash_register_entries
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_entry public.cash_register_entries;
begin
  if nullif(btrim(p_description), '') is null
    or p_amount is null
    or p_amount <= 0
    or p_payment_method is null
    or p_payment_method not in ('cash', 'transfer', 'card')
    or (
      p_item_type is not null
      and p_item_type not in ('service', 'product', 'mixed')
    )
  then
    raise exception 'Los datos del ingreso no son válidos.';
  end if;

  update public.cash_register_entries as entry
    set description = p_description,
        amount = p_amount,
        payment_method = p_payment_method,
        item_type = p_item_type
    where entry.id = p_entry_id
      and public.is_business_member(entry.business_id, auth.uid())
    returning entry.* into v_entry;

  if not found then
    raise exception 'No se encontró el ingreso o no tenés permiso para editarlo.';
  end if;

  delete from public.cash_register_entry_payment_splits
    where cash_register_entry_id = p_entry_id;

  return v_entry;
end;
$$;

revoke all on function public.save_cash_register_entry_payment_splits(uuid, jsonb)
  from public, anon;
grant execute on function public.save_cash_register_entry_payment_splits(uuid, jsonb)
  to authenticated;

revoke all on function public.update_cash_register_entry_and_clear_payment_splits(
  uuid, text, numeric, text, text
) from public, anon;
grant execute on function public.update_cash_register_entry_and_clear_payment_splits(
  uuid, text, numeric, text, text
) to authenticated;
