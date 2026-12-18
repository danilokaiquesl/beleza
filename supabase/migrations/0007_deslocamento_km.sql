-- Mimo: taxa de deslocamento por km no link de agendamento.
--
-- Além das regiões (0004), a dona pode cobrar o domicílio por km: ela marca o
-- espaço no mapa e diz quanto vale o km, a taxa mínima, se cobra ida e volta e
-- até quantos km vai. A cliente escreve o endereço completo e o link calcula a
-- distância de carro até a casa dela. O banco confere a conta: a distância
-- tem que caber entre a linha reta e 2,5× ela (sem rota, linha reta × 1,3).
-- As contas são as mesmas de src/domain/travel.ts.

-- ------------------------------------------------------------ colunas

alter table public.booking_links
  add column travel_mode text not null default 'regiao' check (travel_mode in ('regiao', 'km')),
  add column km_fee_cents int not null default 0 check (km_fee_cents between 0 and 100000),
  add column km_min_fee_cents int not null default 0 check (km_min_fee_cents between 0 and 1000000),
  add column km_round_trip boolean not null default true,
  add column km_max int not null default 30 check (km_max between 1 and 300),
  add column base_lat double precision check (base_lat between -90 and 90),
  add column base_lng double precision check (base_lng between -180 and 180),
  add column base_label text; -- endereço que o mapa achou para o espaço

-- ------------------------------------------------------------ contas

-- Linha reta entre dois pontos, em km (haversine).
create or replace function public.mimo_haversine_km(lat1 double precision, lng1 double precision,
                                                    lat2 double precision, lng2 double precision)
returns numeric language sql immutable set search_path = public as $$
  select (2 * 6371 * asin(least(1, sqrt(
    power(sin(radians(lat2 - lat1) / 2), 2)
    + cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lng2 - lng1) / 2), 2)))))::numeric;
$$;

-- Km da ida que vale para a taxa (uma casa decimal).
create or replace function public.mimo_billable_km(straight numeric, road numeric)
returns numeric language sql immutable set search_path = public as $$
  select case
    when road is null or road <= 0 then round(greatest(straight, 0) * 1.3, 1)
    else round(least(greatest(road, straight), straight * 2.5), 1)
  end;
$$;

-- Taxa: km (ida, ou ida e volta) × valor do km, para cima no real, nunca abaixo da mínima.
create or replace function public.mimo_km_fee(km numeric, per_km int, min_fee int, round_trip boolean)
returns int language sql immutable set search_path = public as $$
  select greatest(min_fee,
    (ceil((round(greatest(km, 0) * 10) * case when round_trip then 2 else 1 end * per_km) / 1000.0) * 100)::int);
$$;

-- Tempo de ida: 10 min + 2 min por km, de 5 em 5, no máximo 4h.
create or replace function public.mimo_km_travel_min(km numeric)
returns int language sql immutable set search_path = public as $$
  select least(240, (ceil((100 + round(greatest(km, 0) * 10) * 2) / 50.0) * 5)::int);
$$;

-- ------------------------------------------------------------ públicas (novas versões)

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
    'travel', jsonb_build_object(
      'mode', l.travel_mode,
      'per_km_cents', l.km_fee_cents,
      'min_fee_cents', l.km_min_fee_cents,
      'round_trip', l.km_round_trip,
      'max_km', l.km_max,
      'base', case when l.base_lat is null or l.base_lng is null then null
                   else jsonb_build_object('lat', l.base_lat, 'lng', l.base_lng) end),
    'zones', case when l.home_service and l.travel_mode = 'regiao' then coalesce((
      select jsonb_agg(jsonb_build_object('id', z.id, 'name', z.name, 'travel_min', z.travel_min, 'fee_cents', z.fee_cents)
                       order by z.position, z.name)
        from travel_zones z where z.business_id = b.id), '[]'::jsonb) else '[]'::jsonb end,
    'busy', coalesce((
      select jsonb_agg(jsonb_build_object('date', x.date, 'start_min', x.start_min, 'end_min', x.end_min)
                       order by x.date, x.start_min)
        from mimo_busy(b.id, e.today, e.today + l.days_ahead) x), '[]'::jsonb)
  );
end $$;


drop function public.request_booking(text, uuid[], date, int, text, uuid, text, text, text, boolean, boolean, text, text);

-- A cliente pede um horário. Confere tudo de novo no banco (serviços, preço,
-- expediente, almoço, outros atendimentos, deslocamento) e grava o pedido na
-- agenda da dona. Erros voltam como códigos curtos que o app traduz.
create function public.request_booking(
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
  p_notes text default null,
  p_lat double precision default null, -- ponto da casa da cliente (deslocamento por km)
  p_lng double precision default null,
  p_km numeric default null -- km de carro que o app achou (o banco confere)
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
  v_km numeric;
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
    v_address := trim(coalesce(p_address, ''));
    if char_length(v_address) < 5 or char_length(v_address) > 250 then raise exception 'endereco_invalido'; end if;
    if l.travel_mode = 'km' then
      -- por km: distância do espaço até a casa dela, conferida aqui
      if l.base_lat is null or l.base_lng is null then raise exception 'sem_domicilio'; end if;
      if p_lat is null or p_lng is null or p_lat not between -34 and 6 or p_lng not between -75 and -28 then
        raise exception 'endereco_sem_mapa';
      end if;
      v_km := mimo_billable_km(mimo_haversine_km(l.base_lat, l.base_lng, p_lat, p_lng), p_km);
      if v_km > l.km_max then raise exception 'fora_da_area'; end if;
      v_fee := mimo_km_fee(v_km, l.km_fee_cents, l.km_min_fee_cents, l.km_round_trip);
      v_travel := mimo_km_travel_min(v_km);
      v_address := v_address || ' · ' || replace(to_char(v_km, 'FM9990.0'), '.', ',') || ' km';
    else
      select * into z from travel_zones where id = p_zone_id and business_id = b.id;
      if not found then raise exception 'regiao_invalida'; end if;
      v_address := v_address || ' · ' || z.name;
      v_travel := z.travel_min;
      v_fee := z.fee_cents;
    end if;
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


revoke execute on function public.mimo_haversine_km(double precision, double precision, double precision, double precision),
  public.mimo_billable_km(numeric, numeric), public.mimo_km_fee(numeric, int, int, boolean),
  public.mimo_km_travel_min(numeric)
  from public, anon, authenticated;
revoke execute on function public.booking_page(text) from public;
revoke execute on function public.request_booking(text, uuid[], date, int, text, uuid, text, text, text, boolean, boolean, text, text, double precision, double precision, numeric) from public;
grant execute on function public.booking_page(text) to anon, authenticated;
grant execute on function public.request_booking(text, uuid[], date, int, text, uuid, text, text, text, boolean, boolean, text, text, double precision, double precision, numeric) to anon, authenticated;
