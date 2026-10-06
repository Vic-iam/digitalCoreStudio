drop policy if exists "Members can update cash register entries" on public.cash_register_entries;

create policy "Members can update cash register entries"
  on public.cash_register_entries for update
  using (exists (
    select 1 from public.business_members
    where business_members.business_id = cash_register_entries.business_id
      and business_members.user_id = auth.uid()
  ))
  with check (exists (
    select 1 from public.business_members
    where business_members.business_id = cash_register_entries.business_id
      and business_members.user_id = auth.uid()
  ));
