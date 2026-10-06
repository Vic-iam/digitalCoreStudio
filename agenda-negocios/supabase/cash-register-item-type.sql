alter table public.cash_register_entries
  add column if not exists item_type text;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'cash_register_entries_item_type_check'
      and conrelid = 'public.cash_register_entries'::regclass
  ) then
    alter table public.cash_register_entries
      add constraint cash_register_entries_item_type_check
      check (item_type is null or item_type in ('service', 'product', 'mixed'));
  end if;
end;
$$;
