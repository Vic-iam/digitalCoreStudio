-- Agrega horarios de atención a negocios existentes.
alter table public.businesses
  add column if not exists working_hours jsonb not null default '{}'::jsonb;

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