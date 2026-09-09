-- Paleta configurable por negocio.
alter table public.businesses
  add column if not exists secondary_color text not null default '#285273',
  add column if not exists background_color text not null default '#f2f6fa',
  add column if not exists text_color text not null default '#17324d';
  
alter table public.businesses
  add column if not exists title_color text not null default '#102a43';

alter table public.businesses
  drop constraint if exists businesses_palette_colors_check;

alter table public.businesses
  add constraint businesses_palette_colors_check check (
    primary_color ~ '^#[0-9a-fA-F]{6}$' and
    secondary_color ~ '^#[0-9a-fA-F]{6}$' and
    background_color ~ '^#[0-9a-fA-F]{6}$' and
    text_color ~ '^#[0-9a-fA-F]{6}$' and
    title_color ~ '^#[0-9a-fA-F]{6}$'
  );
