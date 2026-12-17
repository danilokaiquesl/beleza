-- Mimo: link público de agendamento da cliente (/agendar/<slug>).
--
-- A cliente não tem login. Ela nunca lê tabelas: só chama duas funções,
-- booking_page (o que mostrar no link) e request_booking (fazer o pedido).
-- As duas rodam com permissão da dona do banco, mas só devolvem o mínimo:
-- nome do espaço, serviços ativos, expediente e os intervalos ocupados da
-- agenda, sem nome, telefone ou serviço de outras clientes.

-- ------------------------------------------------------------ tabelas

-- Configuração do link (uma por negócio, criada sozinha com o negócio).
create table public.booking_links (
  business_id uuid primary key references public.businesses (id) on delete cascade,
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$'),
  enabled boolean not null default true,
  ask_deposit boolean not null default false, -- pede o sinal (% do negócio) no link
  home_service boolean not null default false, -- oferece "na minha casa"
  days_ahead int not null default 30 check (days_ahead between 1 and 90),
  min_notice_min int not null default 120 check (min_notice_min between 0 and 10080),
  timezone text not null default 'America/Sao_Paulo',
  address text, -- endereço do espaço mostrado no topo
  about text, -- frase curta embaixo do nome
  updated_at timestamptz not null default now()
);

-- Regiões atendidas a domicílio: tempo de ida (a volta conta igual) e taxa.
create table public.travel_zones (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  travel_min int not null check (travel_min between 0 and 240),
  fee_cents int not null default 0 check (fee_cents >= 0),
  position smallint not null default 0
);
create index travel_zones_business_idx on public.travel_zones (business_id);

-- De onde veio o atendimento/cadastro. O app não envia essas colunas, então
-- a sincronização não as apaga.
alter table public.appointments
  add column source text not null default 'app' check (source in ('app', 'link')),
  add column requested_at timestamptz;

-- Consentimentos da cliente (LGPD). Todos começam desligados; só ela liga.
alter table public.clients
  add column source text not null default 'app' check (source in ('app', 'link')),
  add column marketing_opt_in boolean not null default false, -- promoções pelo WhatsApp
  add column photo_opt_in boolean not null default false, -- fotos do resultado nas redes
  add column health_consent boolean not null default false, -- aceitou guardar alergias (dado sensível)
  add column consent_at timestamptz;

-- ------------------------------------------------------------ RLS (dona)

alter table public.booking_links enable row level security;
create policy "dona lê o link" on public.booking_links for select using (public.is_owner(business_id));
create policy "dona edita o link" on public.booking_links for update
  using (public.is_owner(business_id)) with check (public.is_owner(business_id));

alter table public.travel_zones enable row level security;
create policy "dona do negócio" on public.travel_zones for all
  using (public.is_owner(business_id)) with check (public.is_owner(business_id));

-- Visitantes sem login não tocam em tabela nenhuma (nem nestas novas).
revoke all on public.booking_links, public.travel_zones from anon;
grant select, update on public.booking_links to authenticated;
grant select, insert, update, delete on public.travel_zones to authenticated;

-- ------------------------------------------------------------ auxiliares

create or replace function public.mimo_slugify(t text) returns text
language sql immutable set search_path = public as $$
  select trim(both '-' from regexp_replace(
    lower(translate(coalesce(t, ''), 'ÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑáàâãäéèêëíìîïóòôõöúùûüçñ',
                                     'AAAAAEEEEIIIIOOOOOUUUUCNaaaaaeeeeiiiiooooouuuucn')),
    '[^a-z0-9]+', '-', 'g'));
$$;

-- Telefone só com dígitos e sem o 55 do Brasil, para achar a mesma cliente.
create or replace function public.mimo_phone_key(p text) returns text
language sql immutable set search_path = public as $$
  select case
    when length(d) >= 12 and left(d, 2) = '55' then substr(d, 3)
    else d
  end
  from (select regexp_replace(coalesce(p, ''), '\D', '', 'g') as d) x;
$$;

-- Cria o link do negócio com um endereço livre (nome do espaço, -2, -3...).
create or replace function public.mimo_ensure_booking_link(b uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  base text;
  candidate text;
  n int := 1;
begin
  if exists (select 1 from booking_links where business_id = b) then return; end if;
  select left(mimo_slugify(name), 30) into base from businesses where id = b;
  base := trim(both '-' from coalesce(base, ''));
  if length(base) < 3 then base := 'agenda'; end if;
  candidate := base;
  while exists (select 1 from booking_links where slug = candidate) loop
    n := n + 1;
    candidate := base || '-' || n;
  end loop;
  insert into booking_links (business_id, slug) values (b, candidate);
end $$;

create or replace function public.mimo_business_created() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform mimo_ensure_booking_link(new.id);
  return new;
end $$;

create trigger businesses_booking_link after insert on public.businesses
  for each row execute function public.mimo_business_created();

-- negócios que já existem ganham o link agora
select public.mimo_ensure_booking_link(id) from public.businesses;

-- Data e minuto "agora" no fuso do negócio, e o primeiro horário que a
-- cliente pode pedir (agora + antecedência mínima).
create or replace function public.mimo_earliest(l public.booking_links)
returns table (today date, earliest_date date, earliest_min int)
language sql stable set search_path = public as $$
  select (now() at time zone l.timezone)::date,
         (now() at time zone l.timezone + make_interval(mins => l.min_notice_min))::date,
         (extract(hour from now() at time zone l.timezone + make_interval(mins => l.min_notice_min)) * 60
          + extract(minute from now() at time zone l.timezone + make_interval(mins => l.min_notice_min)))::int;
$$;

-- Intervalos ocupados de um negócio entre duas datas: atendimentos ativos
-- (com ida e volta no domicílio) e bloqueios. Sem dados de quem é.
create or replace function public.mimo_busy(b uuid, d1 date, d2 date)
returns table (date date, start_min int, end_min int)
language sql stable set search_path = public as $$
  select a.date,
         a.start_min - case when a.place = 'domicilio' then a.travel_min else 0 end,
         a.start_min + a.duration_min + case when a.place = 'domicilio' then a.travel_min else 0 end
    from appointments a
   where a.business_id = b and a.date between d1 and d2
     and a.status in ('agendado', 'confirmado', 'chegou', 'concluido')
  union all
  select k.date, k.start_min, k.end_min
    from blocks k
   where k.business_id = b and k.date between d1 and d2;
$$;

-- ------------------------------------------------------------ públicas

-- Tudo o que o link precisa mostrar. null = link não existe ou está desligado.
create or replace function public.booking_page(p_slug text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  l booking_links;
  b businesses;
  e record;
begin
  select * into l from booking_links where slug = lower(trim(p_slug));
  if not found or not l.enabled then return null; end if;
  select * into b from businesses where id = l.business_id;
  select * into e from mimo_earliest(l);

  return jsonb_build_object(
    'name', b.name,
    'owner_name', b.owner_name,
    'address', l.address,
    'about', l.about,
    'today', e.today,
    'earliest_date', e.earliest_date,
    'earliest_min', e.earliest_min,
    'last_date', e.today + l.days_ahead,
    'slot_step_min', b.slot_step_min,
    'deposit_percent', case when l.ask_deposit then b.deposit_percent else 0 end,
    'refund_notice_hours', b.refund_notice_hours,
    'home_service', l.home_service,
    'services', coalesce((
      select jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'category', s.category,
                                          'price_cents', s.price_cents, 'duration_min', s.duration_min)
                       order by s.category, s.name)
        from services s where s.business_id = b.id and s.active), '[]'::jsonb),
    'hours', coalesce((
      select jsonb_agg(jsonb_build_object('weekday', h.weekday, 'open_min', h.open_min, 'close_min', h.close_min,
                                          'lunch_start_min', h.lunch_start_min, 'lunch_end_min', h.lunch_end_min))
        from business_hours h where h.business_id = b.id), '[]'::jsonb),
    'zones', case when l.home_service then coalesce((
      select jsonb_agg(jsonb_build_object('id', z.id, 'name', z.name, 'travel_min', z.travel_min, 'fee_cents', z.fee_cents)
                       order by z.position, z.name)
        from travel_zones z where z.business_id = b.id), '[]'::jsonb) else '[]'::jsonb end,
    'busy', coalesce((
      select jsonb_agg(jsonb_build_object('date', x.date, 'start_min', x.start_min, 'end_min', x.end_min)
                       order by x.date, x.start_min)
        from mimo_busy(b.id, e.today, e.today + l.days_ahead) x), '[]'::jsonb)
  );
end $$;

-- A cliente pede um horário. Confere tudo de novo no banco (serviços, preço,
-- expediente, almoço, outros atendimentos, deslocamento) e grava o pedido na
-- agenda da dona. Erros voltam como códigos curtos que o app traduz.
create or replace function public.request_booking(
  p_slug text,
  p_service_ids uuid[],
  p_date date,
  p_start_min int,
  p_place text,
  p_zone_id uuid,
  p_address text,
  p_name text,
  p_phone text,
  p_marketing boolean default false,
  p_photos boolean default false,
  p_health text default null,
  p_notes text default null
) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  l booking_links;
  b businesses;
  e record;
  h business_hours;
  z travel_zones;
  v_name text := trim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
  v_phone text := trim(coalesce(p_phone, ''));
  v_key text := mimo_phone_key(p_phone);
  v_health text := nullif(trim(coalesce(p_health, '')), '');
  v_notes text := nullif(trim(coalesce(p_notes, '')), '');
  v_ids uuid[];
  v_price int;
  v_dur int;
  v_travel int := 0;
  v_fee int := 0;
  v_total int;
  v_deposit int := 0;
  v_address text;
  v_client uuid;
  v_appt uuid := gen_random_uuid();
begin
  select * into l from booking_links where slug = lower(trim(p_slug)) for update; -- um pedido por vez
  if not found or not l.enabled then raise exception 'link_indisponivel'; end if;
  select * into b from businesses where id = l.business_id;
  select * into e from mimo_earliest(l);

  -- dados da cliente
  if char_length(v_name) < 2 or char_length(v_name) > 80 then raise exception 'nome_invalido'; end if;
  if length(v_key) not in (10, 11) then raise exception 'telefone_invalido'; end if;
  if char_length(coalesce(v_notes, '')) > 500 or char_length(coalesce(v_health, '')) > 300 then
    raise exception 'texto_longo';
  end if;

  -- serviços (ativos e deste negócio); preço e tempo vêm do banco, não do app
  select array_agg(distinct x) into v_ids from unnest(p_service_ids) x;
  if v_ids is null or cardinality(v_ids) = 0 or cardinality(v_ids) > 10 then raise exception 'servico_invalido'; end if;
  if (select count(*) from services where id = any (v_ids) and business_id = b.id and active) <> cardinality(v_ids) then
    raise exception 'servico_invalido';
  end if;
  select sum(price_cents), sum(duration_min) into v_price, v_dur
    from services where id = any (v_ids) and business_id = b.id;

  -- onde
  if p_place = 'domicilio' then
    if not l.home_service then raise exception 'sem_domicilio'; end if;
    select * into z from travel_zones where id = p_zone_id and business_id = b.id;
    if not found then raise exception 'regiao_invalida'; end if;
    v_address := trim(coalesce(p_address, ''));
    if char_length(v_address) < 5 or char_length(v_address) > 200 then raise exception 'endereco_invalido'; end if;
    v_address := v_address || ' · ' || z.name;
    v_travel := z.travel_min;
    v_fee := z.fee_cents;
  elsif p_place is distinct from 'salao' then
    raise exception 'local_invalido';
  end if;

  -- quando: dentro da janela, do expediente, no passo da agenda e livre
  if p_date is null or p_start_min is null or p_date < e.earliest_date or p_date > e.today + l.days_ahead then
    raise exception 'horario_indisponivel';
  end if;
  if p_date = e.earliest_date and p_start_min < e.earliest_min then raise exception 'horario_indisponivel'; end if;
  select * into h from business_hours where business_id = b.id and weekday = extract(dow from p_date);
  if not found
     or p_start_min < h.open_min
     or p_start_min + v_dur > h.close_min
     or (p_start_min - h.open_min) % greatest(5, b.slot_step_min) <> 0 then
    raise exception 'horario_indisponivel';
  end if;
  if h.lunch_start_min is not null and h.lunch_end_min is not null
     and p_start_min - v_travel < h.lunch_end_min and h.lunch_start_min < p_start_min + v_dur + v_travel then
    raise exception 'horario_ocupado';
  end if;
  if exists (select 1 from mimo_busy(b.id, p_date, p_date) x
              where p_start_min - v_travel < x.end_min and x.start_min < p_start_min + v_dur + v_travel) then
    raise exception 'horario_ocupado';
  end if;

  -- contra abuso: muitos pedidos pelo link na última hora, ou a mesma pessoa
  -- com vários pedidos em aberto
  if (select count(*) from appointments
       where business_id = b.id and source = 'link' and requested_at > now() - interval '1 hour') >= 20 then
    raise exception 'muitos_pedidos';
  end if;

  -- cliente: a mesma do telefone, ou uma nova. Nunca apaga nem troca o nome.
  select id into v_client from clients
   where business_id = b.id and mimo_phone_key(phone) = v_key
   order by active desc, created_at limit 1;
  if v_client is not null then
    if (select count(*) from appointments
         where client_id = v_client and source = 'link' and date >= e.today
           and status in ('agendado', 'confirmado')) >= 3 then
      raise exception 'muitos_pedidos';
    end if;
    update clients set
      marketing_opt_in = coalesce(p_marketing, false),
      photo_opt_in = coalesce(p_photos, false),
      health_consent = health_consent or v_health is not null,
      allergies = case when v_health is null then allergies
                       when allergies is null or allergies = '' then v_health
                       else allergies || ' · ' || v_health end,
      consent_at = now()
     where id = v_client;
  else
    v_client := gen_random_uuid();
    insert into clients (id, business_id, name, phone, allergies, source,
                         marketing_opt_in, photo_opt_in, health_consent, consent_at, created_at)
    values (v_client, b.id, v_name, v_phone, v_health, 'link',
            coalesce(p_marketing, false), coalesce(p_photos, false), v_health is not null, now(), e.today);
  end if;

  v_total := v_price + v_fee;
  if l.ask_deposit and b.deposit_percent > 0 then
    v_deposit := round(v_total * b.deposit_percent / 100.0);
  end if;

  insert into appointments (id, business_id, client_id, date, start_min, duration_min, place, address,
                            travel_min, services_cents, travel_fee_cents, discount_cents, deposit_cents,
                            deposit_status, status, notes, created_at, source, requested_at)
  values (v_appt, b.id, v_client, p_date, p_start_min, v_dur, coalesce(p_place, 'salao'), v_address,
          v_travel, v_price, v_fee, 0, v_deposit,
          case when v_deposit > 0 then 'aguardando' else 'sem_sinal' end, 'agendado',
          case when v_notes is null then null else 'Pelo link: ' || v_notes end,
          e.today, 'link', now());

  insert into appointment_services (appointment_id, service_id, position)
  select v_appt, s.id, (row_number() over (order by array_position(p_service_ids, s.id)) - 1)::smallint
    from services s where s.id = any (v_ids);

  return jsonb_build_object(
    'id', v_appt,
    'date', p_date,
    'start_min', p_start_min,
    'duration_min', v_dur,
    'total_cents', v_total,
    'deposit_cents', v_deposit,
    'pix_key', case when v_deposit > 0 then b.pix_key end,
    'refund_notice_hours', b.refund_notice_hours,
    'owner_name', b.owner_name
  );
end $$;

-- Só as duas funções públicas podem ser chamadas sem login.
revoke execute on function public.mimo_slugify(text), public.mimo_phone_key(text),
  public.mimo_ensure_booking_link(uuid), public.mimo_business_created(),
  public.mimo_earliest(public.booking_links), public.mimo_busy(uuid, date, date)
  from public, anon, authenticated;
revoke execute on function public.booking_page(text) from public;
revoke execute on function public.request_booking(text, uuid[], date, int, text, uuid, text, text, text, boolean, boolean, text, text) from public;
grant execute on function public.booking_page(text) to anon, authenticated;
grant execute on function public.request_booking(text, uuid[], date, int, text, uuid, text, text, text, boolean, boolean, text, text) to anon, authenticated;
