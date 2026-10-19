-- Ejecutar después de 001-saas-schema.sql y cash-register-item-type.sql.

create table if not exists public.cash_register_entry_products (
  id uuid primary key default gen_random_uuid(),
  cash_register_entry_id uuid not null
    references public.cash_register_entries(id) on delete cascade,
  business_id uuid not null
    references public.businesses(id) on delete cascade,
  product_id uuid not null
    references public.products(id) on delete restrict,
  product_name text not null,
  unit text not null,
  quantity numeric(12, 2) not null check (quantity > 0 and quantity = trunc(quantity)),
  unit_price numeric(12, 2) not null check (unit_price >= 0)
);

create index if not exists cash_register_entry_products_entry_idx
  on public.cash_register_entry_products(cash_register_entry_id);

create index if not exists cash_register_entry_products_product_idx
  on public.cash_register_entry_products(product_id);

alter table public.cash_register_entry_products enable row level security;
revoke all on public.cash_register_entry_products from public, anon, authenticated;
revoke delete on public.cash_register_entries from public, anon, authenticated;

create or replace function public.register_cash_sale(
  p_business_id uuid,
  p_entry_date date,
  p_description text,
  p_amount numeric,
  p_payment_method text,
  p_item_type text,
  p_client_name text,
  p_client_email text,
  p_notes text,
  p_product_items jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_entry public.cash_register_entries;
  v_line jsonb;
  v_product_id uuid;
  v_quantity numeric;
  v_unit_price numeric;
  v_stock numeric;
  v_product_name text;
  v_unit text;
  v_products jsonb;
begin
  if not public.is_business_member(p_business_id, auth.uid()) then
    raise exception 'No tenés permiso para registrar ventas en este negocio.'
      using errcode = '42501';
  end if;

  if jsonb_typeof(p_product_items) is distinct from 'array' then
    raise exception 'Los productos de la venta no tienen un formato válido.';
  end if;

  insert into public.cash_register_entries (
    business_id,
    entry_date,
    description,
    amount,
    payment_method,
    item_type,
    client_name,
    client_email,
    notes
  ) values (
    p_business_id,
    p_entry_date,
    p_description,
    p_amount,
    p_payment_method,
    p_item_type,
    p_client_name,
    p_client_email,
    p_notes
  )
  returning * into v_entry;

  for v_line in select value from jsonb_array_elements(p_product_items)
  loop
    v_product_id := nullif(v_line->>'productId', '')::uuid;
    v_quantity := nullif(v_line->>'quantity', '')::numeric;
    v_unit_price := nullif(v_line->>'unitPrice', '')::numeric;

    if v_product_id is null
      or v_quantity is null
      or v_quantity <= 0
      or v_quantity <> trunc(v_quantity)
      or v_unit_price is null
      or v_unit_price < 0
    then
      raise exception 'Hay un producto con datos inválidos en la venta.';
    end if;

    select product.stock, product.name, product.unit
      into v_stock, v_product_name, v_unit
      from public.products as product
      where product.id = v_product_id
        and product.business_id = p_business_id
      for update;

    if not found then
      raise exception 'No se encontró el producto seleccionado en el inventario.';
    end if;

    if v_stock < v_quantity then
      raise exception 'Stock insuficiente de %: disponibles %, solicitados % %.',
        v_product_name, v_stock, v_quantity, v_unit;
    end if;

    update public.products
      set stock = stock - v_quantity
      where id = v_product_id
        and business_id = p_business_id;

    insert into public.cash_register_entry_products (
      cash_register_entry_id,
      business_id,
      product_id,
      product_name,
      unit,
      quantity,
      unit_price
    ) values (
      v_entry.id,
      p_business_id,
      v_product_id,
      v_product_name,
      v_unit,
      v_quantity,
      v_unit_price
    );
  end loop;

  select coalesce(jsonb_agg(to_jsonb(product)), '[]'::jsonb)
    into v_products
    from public.products as product
    where product.id in (
      select sold.product_id
        from public.cash_register_entry_products as sold
        where sold.cash_register_entry_id = v_entry.id
    );

  return jsonb_build_object(
    'entry', to_jsonb(v_entry),
    'products', v_products
  );
end;
$$;

create or replace function public.delete_cash_register_entry(p_entry_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_business_id uuid;
  v_products jsonb;
begin
  select entry.business_id
    into v_business_id
    from public.cash_register_entries as entry
    where entry.id = p_entry_id
    for update;

  if not found then
    raise exception 'No se encontró la venta que querés eliminar.';
  end if;

  if not public.has_business_role(v_business_id, array['owner', 'manager'], auth.uid()) then
    raise exception 'Solo el propietario o un administrador puede eliminar esta venta.'
      using errcode = '42501';
  end if;

  update public.products as product
    set stock = product.stock + sold.quantity
    from (
      select item.product_id, sum(item.quantity) as quantity
        from public.cash_register_entry_products as item
        where item.cash_register_entry_id = p_entry_id
        group by item.product_id
    ) as sold
    where product.id = sold.product_id
      and product.business_id = v_business_id;

  select coalesce(jsonb_agg(to_jsonb(product)), '[]'::jsonb)
    into v_products
    from public.products as product
    where product.id in (
      select item.product_id
        from public.cash_register_entry_products as item
        where item.cash_register_entry_id = p_entry_id
    );

  delete from public.cash_register_entries
    where id = p_entry_id;

  return v_products;
end;
$$;

revoke all on function public.register_cash_sale(
  uuid, date, text, numeric, text, text, text, text, text, jsonb
) from public, anon;
grant execute on function public.register_cash_sale(
  uuid, date, text, numeric, text, text, text, text, text, jsonb
) to authenticated;

revoke all on function public.delete_cash_register_entry(uuid) from public, anon;
grant execute on function public.delete_cash_register_entry(uuid) to authenticated;
