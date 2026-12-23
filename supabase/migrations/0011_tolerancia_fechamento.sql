-- Me Mimei: tolerância no fim do dia.
--
-- Quantos minutos o último atendimento pode passar do fechamento. Com 15, um
-- serviço de 45 min ainda cabe quando faltam 30 para fechar. Vale só para o
-- fechamento: almoço, bloqueios e outros atendimentos continuam intocáveis, e
-- ninguém começa depois de fechar. Começa em 0 (sem tolerância).
--
-- As quatro funções abaixo são as mesmas das migrações 0007 e 0008; só mudou a
-- conta do fechamento (e o overtime_min que as páginas recebem). O app funciona
-- sem esta migração (a opção não aparece).

alter table public.businesses
  add column overtime_min int not null default 0 check (overtime_min between 0 and 180);

-- ------------------------------------------------------------ link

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
    'overtime_min', b.overtime_min,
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
     or p_start_min >= h.close_min
     or p_start_min + v_dur > h.close_min + b.overtime_min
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

-- ------------------------------------------------------------ meu horário

create or replace function public.my_booking(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  a appointments;
  b businesses;
  l booking_links;
  c clients;
  x business_extras;
  e record;
  v_can boolean;
begin
  select * into a from appointments where id = p_id;
  if not found then return null; end if;
  select * into b from businesses where id = a.business_id;
  select * into l from booking_links where business_id = b.id;
  if not found then return null; end if;
  select * into c from clients where id = a.client_id;
  select * into x from business_extras where business_id = b.id;
  select * into e from mimo_earliest(l);
  v_can := mimo_can_change(a, l);

  return jsonb_build_object(
    'id', a.id,
    'business', b.name,
    'owner_name', b.owner_name,
    'whatsapp', x.whatsapp,
    'slug', case when l.enabled then l.slug end,
    'timezone', l.timezone,
    'client', mimo_first_name(c.name),
    'date', a.date,
    'start_min', a.start_min,
    'duration_min', a.duration_min,
    'place', a.place,
    'travel_min', a.travel_min,
    -- o endereço da casa dela não aparece: quem tiver o link não precisa saber
    'address', case when a.place = 'salao' then l.address end,
    'services', coalesce((
      select jsonb_agg(s.name order by k.position)
        from appointment_services k join services s on s.id = k.service_id
       where k.appointment_id = a.id), '[]'::jsonb),
    'total_cents', greatest(0, a.services_cents + a.travel_fee_cents - a.discount_cents),
    'deposit_cents', a.deposit_cents,
    'deposit_status', a.deposit_status,
    'pix_key', case when a.deposit_status = 'aguardando' then b.pix_key end,
    'refund_notice_hours', b.refund_notice_hours,
    'status', a.status,
    'can_change', v_can,
    'awaits_owner', mimo_awaits_owner(a),
    'late_notice', mimo_late_notice(a, l, b),
    -- para trocar: os mesmos dados do link, sem contar o próprio horário como ocupado
    'today', e.today,
    'earliest_date', e.earliest_date,
    'earliest_min', e.earliest_min,
    'last_date', e.today + l.days_ahead,
    'slot_step_min', b.slot_step_min,
    'overtime_min', b.overtime_min,
    'hours', case when v_can then coalesce((
      select jsonb_agg(jsonb_build_object('weekday', h.weekday, 'open_min', h.open_min, 'close_min', h.close_min,
                                          'lunch_start_min', h.lunch_start_min, 'lunch_end_min', h.lunch_end_min))
        from business_hours h where h.business_id = b.id), '[]'::jsonb) else '[]'::jsonb end,
    'busy', case when v_can then coalesce((
      select jsonb_agg(jsonb_build_object('date', y.date, 'start_min', y.start_min, 'end_min', y.end_min))
        from mimo_busy_except(b.id, a.id, e.today, e.today + l.days_ahead) y), '[]'::jsonb) else '[]'::jsonb end
  );
end $$;

create or replace function public.move_my_booking(p_id uuid, p_date date, p_start_min int) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  a appointments;
  b businesses;
  l booking_links;
  h business_hours;
  e record;
  v_travel int;
begin
  select * into a from appointments where id = p_id;
  if not found then raise exception 'horario_nao_encontrado'; end if;
  -- mesma trava do request_booking: um pedido por vez em cada agenda
  select * into l from booking_links where business_id = a.business_id for update;
  select * into a from appointments where id = p_id for update;
  select * into b from businesses where id = a.business_id;
  if not mimo_can_change(a, l) then raise exception 'horario_fechado'; end if;
  if a.deposit_status = 'pago' and mimo_late_notice(a, l, b) then raise exception 'fora_do_prazo'; end if;
  select * into e from mimo_earliest(l);
  v_travel := case when a.place = 'domicilio' then a.travel_min else 0 end;

  if p_date is null or p_start_min is null or p_date < e.earliest_date or p_date > e.today + l.days_ahead
     or (p_date = e.earliest_date and p_start_min < e.earliest_min) then
    raise exception 'horario_indisponivel';
  end if;
  if p_date = a.date and p_start_min = a.start_min then return my_booking(p_id); end if;
  select * into h from business_hours where business_id = b.id and weekday = extract(dow from p_date);
  if not found or p_start_min < h.open_min or p_start_min >= h.close_min
     or p_start_min + a.duration_min > h.close_min + b.overtime_min
     or (p_start_min - h.open_min) % greatest(5, b.slot_step_min) <> 0 then
    raise exception 'horario_indisponivel';
  end if;
  if h.lunch_start_min is not null and h.lunch_end_min is not null
     and p_start_min - v_travel < h.lunch_end_min and h.lunch_start_min < p_start_min + a.duration_min + v_travel then
    raise exception 'horario_ocupado';
  end if;
  if exists (select 1 from mimo_busy_except(b.id, a.id, p_date, p_date) x
              where p_start_min - v_travel < x.end_min and x.start_min < p_start_min + a.duration_min + v_travel) then
    raise exception 'horario_ocupado';
  end if;
  -- contra abuso: no máximo 5 trocas do mesmo horário por dia
  if (select count(*) from client_notices
       where appointment_id = a.id and kind = 'remarcou' and created_at > now() - interval '1 day') >= 5 then
    raise exception 'muitas_trocas';
  end if;

  update appointments set date = p_date, start_min = p_start_min, status = 'agendado' where id = a.id;
  insert into client_notices (business_id, appointment_id, kind, client_name, date, start_min, old_date, old_start_min)
  select a.business_id, a.id, 'remarcou', c.name, p_date, p_start_min, a.date, a.start_min
    from clients c where c.id = a.client_id;
  return my_booking(p_id);
end $$;
