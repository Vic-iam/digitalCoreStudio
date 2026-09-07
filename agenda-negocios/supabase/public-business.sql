-- Habilita la página pública de cada negocio.
-- La URL pública usa /publicidad/{business_id}.

create table if not exists public.availability_blocks (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  label text not null default 'Pausa',
  created_at timestamptz not null default now(),
  check (ends_at > starts_at)
);

create index if not exists availability_blocks_business_start_idx
  on public.availability_blocks(business_id, starts_at);

alter table public.businesses
  add column if not exists public_slug text;

update public.businesses
set public_slug = regexp_replace(
  regexp_replace(lower(translate(name, 'áéíóúüñ', 'aeiouun')), '[^a-z0-9]+', '-', 'g'),
  '(^-|-$)', '', 'g'
) || '-' || left(id::text, 6)
where public_slug is null;

create unique index if not exists businesses_public_slug_idx
  on public.businesses(public_slug);

drop policy if exists "Public can view business profile" on public.businesses;
create policy "Public can view business profile"
  on public.businesses for select to public
  using (id is not null);

drop policy if exists "Public can view active services" on public.services;
create policy "Public can view active services"
  on public.services for select to public
  using (active and kind = 'service');

drop policy if exists "Public can view active professionals" on public.professionals;
create policy "Public can view active professionals"
  on public.professionals for select to public
  using (active);

create or replace function public.request_public_appointment(
  p_business_id uuid,
  p_client_name text,
  p_client_phone text,
  p_client_email text,
  p_service_id uuid,
  p_professional_id uuid,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_price numeric,
  p_notes text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_client_id uuid;
  v_appointment_id uuid;
begin
  if nullif(trim(p_client_name), '') is null or nullif(trim(p_client_phone), '') is null then
    raise exception 'Completá tu nombre y teléfono.' using errcode = '22023';
  end if;

  if not exists (
    select 1 from services
    where id = p_service_id and business_id = p_business_id and active and kind = 'service'
  ) then
    raise exception 'El servicio seleccionado no está disponible.' using errcode = '22023';
  end if;

  if p_professional_id is not null and not exists (
    select 1 from professionals
    where id = p_professional_id and business_id = p_business_id and active
  ) then
    raise exception 'El profesional seleccionado no está disponible.' using errcode = '22023';
  end if;

  if exists (
    select 1 from appointments
    where business_id = p_business_id
      and status <> 'cancelled'
      and starts_at < p_ends_at and ends_at > p_starts_at
      and (p_professional_id is null or professional_id is null or professional_id = p_professional_id)
  ) or exists (
    select 1 from availability_blocks
    where business_id = p_business_id
      and starts_at < p_ends_at and ends_at > p_starts_at
  ) then
    raise exception 'Ese horario ya está reservado o bloqueado. Elegí otro momento.' using errcode = '23P01';
  end if;

  select id into v_client_id from clients
  where business_id = p_business_id
    and ((p_client_email is not null and email = p_client_email) or phone = p_client_phone)
  order by created_at
  limit 1;

  if v_client_id is null then
    insert into clients (business_id, name, phone, email, notes)
    values (p_business_id, trim(p_client_name), nullif(trim(p_client_phone), ''), nullif(trim(p_client_email), ''), null)
    returning id into v_client_id;
  end if;

  insert into appointments (business_id, client_id, service_id, professional_id, starts_at, ends_at, status, price, notes)
  values (p_business_id, v_client_id, p_service_id, p_professional_id, p_starts_at, p_ends_at, 'pending', p_price, p_notes)
  returning id into v_appointment_id;

  return v_appointment_id;
end;
$$;

revoke all on function public.request_public_appointment(uuid, text, text, text, uuid, uuid, timestamptz, timestamptz, numeric, text) from public;
grant execute on function public.request_public_appointment(uuid, text, text, text, uuid, uuid, timestamptz, timestamptz, numeric, text) to anon;
grant execute on function public.request_public_appointment(uuid, text, text, text, uuid, uuid, timestamptz, timestamptz, numeric, text) to authenticated;