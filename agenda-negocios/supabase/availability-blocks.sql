-- Bloqueos de agenda para pausas, comida y horarios no disponibles.
create table if not exists public.availability_blocks (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  label text not null default 'Pausa',
  created_at timestamptz not null default now(),
  check (ends_at > starts_at)
);

create index if not exists availability_blocks_business_start_idx on public.availability_blocks(business_id, starts_at);
alter table public.availability_blocks enable row level security;

drop policy if exists "Members can view availability blocks" on public.availability_blocks;
create policy "Members can view availability blocks" on public.availability_blocks for select to authenticated using (public.is_business_member(business_id));
drop policy if exists "Members can create availability blocks" on public.availability_blocks;
create policy "Members can create availability blocks" on public.availability_blocks for insert to authenticated with check (public.has_business_role(business_id, array['owner','manager']));
drop policy if exists "Members can delete availability blocks" on public.availability_blocks;
create policy "Members can delete availability blocks" on public.availability_blocks for delete to authenticated using (public.has_business_role(business_id, array['owner','manager']));

create or replace function public.get_public_busy_ranges(p_business_id uuid, p_from timestamptz, p_to timestamptz, p_professional_id uuid default null)
returns table(starts_at timestamptz, ends_at timestamptz, kind text)
language sql security definer set search_path = public
as $$
  select a.starts_at, a.ends_at, 'appointment'::text from appointments a
  where a.business_id = p_business_id
    and a.status <> 'cancelled'
    and a.starts_at < p_to
    and a.ends_at > p_from
    and (p_professional_id is null or a.professional_id is null or a.professional_id = p_professional_id)
  union all
  select b.starts_at, b.ends_at, 'break'::text from availability_blocks b
  where b.business_id = p_business_id and b.starts_at < p_to and b.ends_at > p_from
  order by starts_at;
$$;
revoke all on function public.get_public_busy_ranges(uuid, timestamptz, timestamptz, uuid) from public;
grant execute on function public.get_public_busy_ranges(uuid, timestamptz, timestamptz, uuid) to anon, authenticated;