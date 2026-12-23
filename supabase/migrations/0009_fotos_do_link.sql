-- Mimo: fotos dos trabalhos no link de agendamento.
--
-- As imagens ficam no Storage do Supabase, no bucket público "link-fotos", em
-- uma pasta por negócio. Qualquer pessoa com o endereço vê a foto (é a vitrine
-- do link); só a dona envia e apaga.

create table public.link_photos (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  path text not null unique check (path like business_id::text || '/%'),
  position smallint not null default 0,
  created_at timestamptz not null default now()
);
create index link_photos_business_idx on public.link_photos (business_id, position);

alter table public.link_photos enable row level security;
create policy "dona do negócio" on public.link_photos for all
  using (public.is_owner(business_id)) with check (public.is_owner(business_id));
revoke all on public.link_photos from anon;
grant select, insert, update, delete on public.link_photos to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('link-fotos', 'link-fotos', true, 2097152, array['image/jpeg'])
on conflict (id) do update set public = true, file_size_limit = 2097152, allowed_mime_types = array['image/jpeg'];

-- A primeira pasta do caminho é o id do negócio dela.
create policy "mimo: dona envia fotos do link" on storage.objects for insert to authenticated
  with check (bucket_id = 'link-fotos' and exists (
    select 1 from public.businesses b where b.owner_id = auth.uid() and b.id::text = split_part(objects.name, '/', 1)));
create policy "mimo: dona vê fotos do link" on storage.objects for select to authenticated
  using (bucket_id = 'link-fotos' and exists (
    select 1 from public.businesses b where b.owner_id = auth.uid() and b.id::text = split_part(objects.name, '/', 1)));
create policy "mimo: dona apaga fotos do link" on storage.objects for delete to authenticated
  using (bucket_id = 'link-fotos' and exists (
    select 1 from public.businesses b where b.owner_id = auth.uid() and b.id::text = split_part(objects.name, '/', 1)));

-- Caminhos das fotos para a página da cliente (até 12, na ordem da dona).
create or replace function public.booking_photos(p_slug text) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(p.path order by p.position, p.created_at), '[]'::jsonb)
    from (select f.path, f.position, f.created_at
            from link_photos f join booking_links l on l.business_id = f.business_id
           where l.slug = lower(trim(p_slug)) and l.enabled
           order by f.position, f.created_at limit 12) p;
$$;
revoke execute on function public.booking_photos(text) from public;
grant execute on function public.booking_photos(text) to anon, authenticated;
