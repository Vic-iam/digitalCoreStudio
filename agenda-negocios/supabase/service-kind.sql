-- Ejecutar una vez en Supabase para habilitar servicios y productos listos para entregar.
alter table public.services
  add column if not exists kind text not null default 'service';

alter table public.services
  drop constraint if exists services_kind_check;

alter table public.services
  add constraint services_kind_check
  check (kind in ('service', 'product'));

alter table public.services
  drop constraint if exists services_duration_minutes_check;

alter table public.services
  add constraint services_duration_minutes_check
  check (duration_minutes >= 0);
