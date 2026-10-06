-- Permite horarios simultáneos entre profesionales distintos, pero no solapamientos del mismo profesional.
create extension if not exists btree_gist;

alter table public.appointments
  drop constraint if exists appointments_professional_no_overlap;

alter table public.appointments
  add constraint appointments_professional_no_overlap
  exclude using gist (
    business_id with =,
    professional_id with =,
    tstzrange(starts_at, ends_at, '[)') with &&
  )
  where (status <> 'cancelled' and professional_id is not null);
