drop policy if exists "Members can delete products" on public.products;

create policy "Members can delete products"
  on public.products for delete
  using (exists (
    select 1 from public.business_members
    where business_members.business_id = products.business_id
      and business_members.user_id = auth.uid()
  ));
