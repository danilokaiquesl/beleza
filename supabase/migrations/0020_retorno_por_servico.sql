-- Me Mimei: prazo de volta de cada serviço, quem já foi chamada e o texto da
-- mensagem de retorno.
--
-- Só cria três tabelas novas; nada do que existe muda. Pode rodar antes ou depois
-- de publicar o app: sem elas, tudo fica só no aparelho e sobe sozinho quando as
-- tabelas existirem. A cliente não vê: nenhuma função pública lê daqui.

-- Só os serviços em que ela escolheu o prazo. days nulo = não chamar de volta.
-- Sem linha, vale a sugestão do app para a categoria.
create table public.service_returns (
  service_id uuid primary key references public.services (id) on delete cascade,
  business_id uuid not null references public.businesses (id) on delete cascade,
  days int check (days between 1 and 730)
);
create index service_returns_business_idx on public.service_returns (business_id);

-- A última vez que ela chamou a cliente, e quantas vezes seguidas sem a cliente voltar.
create table public.client_calls (
  client_id uuid primary key references public.clients (id) on delete cascade,
  business_id uuid not null references public.businesses (id) on delete cascade,
  called_on date not null,
  times int not null default 1 check (times > 0)
);
create index client_calls_business_idx on public.client_calls (business_id);

create table public.return_messages (
  business_id uuid primary key references public.businesses (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 2000)
);

alter table public.service_returns enable row level security;
create policy "dona do negócio" on public.service_returns for all
  using (public.is_owner(business_id))
  with check (
    public.is_owner(business_id)
    and exists (select 1 from public.services s where s.id = service_id and s.business_id = service_returns.business_id)
  );

alter table public.client_calls enable row level security;
create policy "dona do negócio" on public.client_calls for all
  using (public.is_owner(business_id))
  with check (
    public.is_owner(business_id)
    and exists (select 1 from public.clients c where c.id = client_id and c.business_id = client_calls.business_id)
  );

alter table public.return_messages enable row level security;
create policy "dona do negócio" on public.return_messages for all
  using (public.is_owner(business_id))
  with check (public.is_owner(business_id));

revoke all on public.service_returns, public.client_calls, public.return_messages from anon;
grant select, insert, update, delete on public.service_returns, public.client_calls, public.return_messages to authenticated;
