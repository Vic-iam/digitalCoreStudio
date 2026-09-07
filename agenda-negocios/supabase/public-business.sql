-- Habilita la página pública de cada negocio.
-- La URL pública usa /publicidad/{business_id}.

drop policy if exists "Public can view business profile" on public.businesses;
create policy "Public can view business profile"
  on public.businesses for select to anon
  using (id is not null);

drop policy if exists "Public can view active services" on public.services;
create policy "Public can view active services"
  on public.services for select to anon
  using (active and kind = 'service');

drop policy if exists "Public can view active professionals" on public.professionals;
create policy "Public can view active professionals"
  on public.professionals for select to anon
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