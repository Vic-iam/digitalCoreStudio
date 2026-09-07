-- Agrega la marca de cliente frecuente a clientes existentes.
alter table public.clients
  add column if not exists is_frequent boolean not null default false;