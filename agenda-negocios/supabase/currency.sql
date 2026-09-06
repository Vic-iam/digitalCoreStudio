-- Ejecutar una vez en Supabase para habilitar la moneda por negocio.
alter table public.businesses
  add column if not exists currency_code text not null default 'ARS';
