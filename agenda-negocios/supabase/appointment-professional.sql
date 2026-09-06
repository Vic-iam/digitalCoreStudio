-- Ejecutar una vez en Supabase para asociar cada turno con un profesional del negocio.
alter table public.appointments
  add column if not exists professional_id uuid references public.professionals(id) on delete set null;

create index if not exists appointments_professional_idx
  on public.appointments(professional_id);

alter table public.appointments enable row level security;

drop policy if exists "Members can create appointments" on public.appointments;
create policy "Members can create appointments"
  on public.appointments for insert to authenticated
  with check (
    public.is_business_member(business_id)
    and exists (
      select 1 from public.clients c
      where c.id = client_id and c.business_id = appointments.business_id
    )
    and exists (
      select 1 from public.services s
      where s.id = service_id and s.business_id = appointments.business_id
    )
    and (
      professional_id is null
      or exists (
        select 1 from public.professionals p
        where p.id = professional_id
          and p.business_id = appointments.business_id
          and p.active
      )
    )
  );

drop policy if exists "Members can update appointments" on public.appointments;
create policy "Members can update appointments"
  on public.appointments for update to authenticated
  using (public.is_business_member(business_id))
  with check (
    public.is_business_member(business_id)
    and exists (
      select 1 from public.clients c
      where c.id = client_id and c.business_id = appointments.business_id
    )
    and exists (
      select 1 from public.services s
      where s.id = service_id and s.business_id = appointments.business_id
    )
    and (
      professional_id is null
      or exists (
        select 1 from public.professionals p
        where p.id = professional_id
          and p.business_id = appointments.business_id
          and p.active
      )
    )
  );