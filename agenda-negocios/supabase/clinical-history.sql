create unique index if not exists clients_business_id_id_key
  on public.clients (business_id, id);

create table if not exists public.clinical_patients (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  client_id uuid not null,
  name text not null check (char_length(trim(name)) > 0),
  species text null,
  breed text null,
  sex text null,
  birth_date date null,
  allergies text null,
  created_at timestamptz not null default now(),
  constraint clinical_patients_client_business_fk
    foreign key (business_id, client_id)
    references public.clients (business_id, id) on delete cascade,
  constraint clinical_patients_business_id_id_key unique (business_id, id)
);

create index if not exists clinical_patients_business_name_idx
  on public.clinical_patients (business_id, name);

create table if not exists public.clinical_records (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  patient_id uuid not null,
  visited_at timestamptz not null default now(),
  reason text not null check (char_length(trim(reason)) > 0),
  diagnosis text null,
  treatment text null,
  medication text null,
  notes text null,
  created_at timestamptz not null default now(),
  constraint clinical_records_patient_business_fk
    foreign key (business_id, patient_id)
    references public.clinical_patients (business_id, id) on delete cascade
);

create index if not exists clinical_records_patient_visited_idx
  on public.clinical_records (business_id, patient_id, visited_at desc);

alter table public.clinical_patients enable row level security;
alter table public.clinical_records enable row level security;

drop policy if exists "Los miembros del negocio pueden ver pacientes clínicos" on public.clinical_patients;
drop policy if exists "Los miembros del negocio pueden crear pacientes clínicos" on public.clinical_patients;
drop policy if exists "Los miembros del negocio pueden actualizar pacientes clínicos" on public.clinical_patients;
drop policy if exists "Los miembros del negocio pueden borrar pacientes clínicos" on public.clinical_patients;
drop policy if exists "Los miembros del negocio pueden ver historias clínicas" on public.clinical_records;
drop policy if exists "Los miembros del negocio pueden agregar consultas clínicas" on public.clinical_records;

create policy "Los miembros del negocio pueden ver pacientes clínicos"
  on public.clinical_patients for select
  using (
    exists (
      select 1 from public.business_members
      where business_members.business_id = clinical_patients.business_id
        and business_members.user_id = auth.uid()
    )
  );

create policy "Los miembros del negocio pueden crear pacientes clínicos"
  on public.clinical_patients for insert
  with check (
    exists (
      select 1 from public.business_members
      where business_members.business_id = clinical_patients.business_id
        and business_members.user_id = auth.uid()
    )
  );

create policy "Los miembros del negocio pueden actualizar pacientes clínicos"
  on public.clinical_patients for update
  using (
    exists (
      select 1 from public.business_members
      where business_members.business_id = clinical_patients.business_id
        and business_members.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.business_members
      where business_members.business_id = clinical_patients.business_id
        and business_members.user_id = auth.uid()
    )
  );

create policy "Los miembros del negocio pueden borrar pacientes clínicos"
  on public.clinical_patients for delete
  using (
    exists (
      select 1 from public.business_members
      where business_members.business_id = clinical_patients.business_id
        and business_members.user_id = auth.uid()
    )
  );

create policy "Los miembros del negocio pueden ver historias clínicas"
  on public.clinical_records for select
  using (
    exists (
      select 1 from public.business_members
      where business_members.business_id = clinical_records.business_id
        and business_members.user_id = auth.uid()
    )
  );

create policy "Los miembros del negocio pueden agregar consultas clínicas"
  on public.clinical_records for insert
  with check (
    exists (
      select 1 from public.business_members
      where business_members.business_id = clinical_records.business_id
        and business_members.user_id = auth.uid()
    )
  );