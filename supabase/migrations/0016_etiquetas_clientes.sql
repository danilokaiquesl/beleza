-- Me Mimei: etiquetas de clientes (Noiva, VIP...), criadas pela dona.
--
-- Só cria uma tabela nova; nada do que existe muda. Pode rodar antes ou depois
-- de publicar o app: sem ela, as etiquetas ficam só no aparelho e sobem sozinhas
-- quando a tabela existir. A cliente não vê: nenhuma função pública lê daqui.

create table public.client_tags (
  business_id uuid not null references public.businesses (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  tag text not null check (char_length(tag) between 1 and 24),
  primary key (client_id, tag)
);
create index client_tags_business_idx on public.client_tags (business_id);

alter table public.client_tags enable row level security;
create policy "dona do negócio" on public.client_tags for all
  using (public.is_owner(business_id))
  with check (
    public.is_owner(business_id)
    and exists (select 1 from public.clients c where c.id = client_id and c.business_id = client_tags.business_id)
  );
revoke all on public.client_tags from anon;
grant select, insert, update, delete on public.client_tags to authenticated;
