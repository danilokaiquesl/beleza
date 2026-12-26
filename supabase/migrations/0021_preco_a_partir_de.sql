-- Me Mimei: preço "a partir de", o que está incluso no serviço e o valor final
-- combinado em cada atendimento.
--
-- Só cria coisas novas; nada do que existe muda. Pode rodar antes ou depois de
-- publicar o app: sem ela, tudo fica só no aparelho e o link mostra o preço como
-- antes. O total e o sinal do pedido continuam sobre o preço cadastrado (o mínimo).

-- Só os serviços em que ela usou um dos dois campos.
create table public.service_details (
  service_id uuid primary key references public.services (id) on delete cascade,
  business_id uuid not null references public.businesses (id) on delete cascade,
  price_from boolean not null default false,
  about text check (char_length(about) between 1 and 160)
);
create index service_details_business_idx on public.service_details (business_id);

-- Os serviços "a partir de" de cada atendimento, com o mínimo do dia em que foi
-- marcado. final_cents nulo = ainda não combinaram o valor final.
create table public.appointment_prices (
  appointment_id uuid not null references public.appointments (id) on delete cascade,
  service_id uuid not null references public.services (id) on delete cascade,
  business_id uuid not null references public.businesses (id) on delete cascade,
  min_cents int not null check (min_cents >= 0),
  final_cents int check (final_cents >= 0),
  primary key (appointment_id, service_id)
);
create index appointment_prices_business_idx on public.appointment_prices (business_id);
create index appointment_prices_service_idx on public.appointment_prices (service_id);

alter table public.service_details enable row level security;
create policy "dona do negócio" on public.service_details for all
  using (public.is_owner(business_id))
  with check (
    public.is_owner(business_id)
    and exists (select 1 from public.services s where s.id = service_id and s.business_id = service_details.business_id)
  );

alter table public.appointment_prices enable row level security;
create policy "dona do negócio" on public.appointment_prices for all
  using (public.is_owner(business_id))
  with check (
    public.is_owner(business_id)
    and exists (select 1 from public.appointments a where a.id = appointment_id and a.business_id = appointment_prices.business_id)
    and exists (select 1 from public.services s where s.id = service_id and s.business_id = appointment_prices.business_id)
  );

revoke all on public.service_details, public.appointment_prices from anon;
grant select, insert, update, delete on public.service_details, public.appointment_prices to authenticated;

-- Pedido pelo link: guarda o mínimo dos serviços "a partir de". Os horários que ela
-- marca no app já chegam com os seus.
create function public.mimo_link_prices() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into appointment_prices (appointment_id, service_id, business_id, min_cents)
  select a.id, s.id, a.business_id, s.price_cents
    from appointments a, services s, service_details d
   where a.id = new.appointment_id and a.source = 'link'
     and s.id = new.service_id and d.service_id = s.id and d.price_from
  on conflict do nothing;
  return new;
end $$;
create trigger appointment_services_prices after insert on public.appointment_services
  for each row execute function public.mimo_link_prices();

-- O que o link mostra a mais em cada serviço.
create function public.booking_details(p_slug text) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'price_from', d.price_from, 'about', d.about)), '[]'::jsonb)
    from booking_links l
    join services s on s.business_id = l.business_id and s.active
    join service_details d on d.service_id = s.id
   where l.slug = lower(trim(p_slug)) and l.enabled;
$$;

-- Na página do horário: 'aberto' = o valor final ainda não foi combinado,
-- 'combinado' = já foi, null = todos os serviços têm preço fechado.
create function public.booking_price_state(p_id uuid) returns text
language sql stable security definer set search_path = public as $$
  select case
      when count(*) = 0 then null
      when bool_or(p.final_cents is null) then case when a.status in ('agendado', 'confirmado', 'chegou') then 'aberto' end
      else 'combinado' end
    from appointments a join appointment_prices p on p.appointment_id = a.id
   where a.id = p_id
   group by a.status;
$$;

revoke execute on function public.mimo_link_prices() from public, anon, authenticated;
revoke execute on function public.booking_details(text), public.booking_price_state(uuid) from public;
grant execute on function public.booking_details(text), public.booking_price_state(uuid) to anon, authenticated;
