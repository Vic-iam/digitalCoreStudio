alter table public.appointments
  add column if not exists notification_dismissed_at timestamptz;
