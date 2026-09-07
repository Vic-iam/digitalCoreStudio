-- Impide que un cliente tenga dos turnos superpuestos en el mismo negocio.
-- Los turnos cancelados quedan excluidos y pueden volver a reservarse.
create extension if not exists btree_gist;

alter table public.appointments
  drop constraint if exists appointments_client_no_overlap;

alter table public.appointments
  add constraint appointments_client_no_overlap
  exclude using gist (
    business_id with =,
    client_id with =,
    tstzrange(starts_at, ends_at, '[)') with &&
  )
  where (status <> 'cancelled');
