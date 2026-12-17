-- Mimo: atendimentos no Google Agenda (ou na Agenda do iPhone/Outlook).
--
-- Cada negócio pode ter um link secreto de agenda (/agenda/<token>.ics) que o
-- Google Agenda "assina". O site publicado (netlify/functions/agenda.mts)
-- chama a função calendar_feed com o token e monta o arquivo .ics.
--
-- O que vai para a agenda é o mínimo: horário, serviços, primeiro nome da
-- cliente (dá para trocar por "Cliente") e o endereço só no domicílio. Nunca
-- telefone, alergias, observações nem valores. Gerar um link novo desliga o
-- antigo na hora.

create table public.calendar_feeds (
  business_id uuid primary key references public.businesses (id) on delete cascade,
  token text not null unique check (token ~ '^[a-f0-9]{64}$'),
  show_names boolean not null default true, -- false: aparece só "Cliente"
  created_at timestamptz not null default now()
);

alter table public.calendar_feeds enable row level security;
create policy "dona lê a agenda" on public.calendar_feeds for select using (public.is_owner(business_id));
create policy "dona ajusta a agenda" on public.calendar_feeds for update
  using (public.is_owner(business_id)) with check (public.is_owner(business_id));

revoke all on public.calendar_feeds from anon;
-- a dona só troca show_names direto; o token só muda pela função abaixo
revoke all on public.calendar_feeds from authenticated;
grant select on public.calendar_feeds to authenticated;
grant update (show_names) on public.calendar_feeds to authenticated;

-- 64 letras aleatórias (dois uuid v4 juntos, ~244 bits): impossível de adivinhar.
create or replace function public.mimo_new_feed_token() returns text
language sql volatile set search_path = public as $$
  select replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
$$;

-- Para a dona: devolve o link da agenda do negócio dela, criando na primeira
-- vez. Com p_reset = true, troca o token (o link antigo para de funcionar).
create or replace function public.calendar_feed_token(p_reset boolean default false)
returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  b uuid;
  f calendar_feeds;
begin
  if auth.uid() is null then raise exception 'precisa_login'; end if;
  select id into b from businesses where owner_id = auth.uid() order by created_at limit 1;
  if b is null then return null; end if;

  insert into calendar_feeds (business_id, token) values (b, mimo_new_feed_token())
  on conflict (business_id) do nothing;
  if p_reset then
    update calendar_feeds set token = mimo_new_feed_token(), created_at = now() where business_id = b;
  end if;

  select * into f from calendar_feeds where business_id = b;
  return jsonb_build_object('business_id', f.business_id, 'token', f.token, 'show_names', f.show_names);
end $$;

-- Pública (sem login): os atendimentos para o arquivo .ics. null = token
-- inválido. Janela: 60 dias para trás até 1 ano para frente.
create or replace function public.calendar_feed(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  f calendar_feeds;
  b businesses;
  tz text;
  salon_address text;
  today date;
begin
  if p_token is null or p_token !~ '^[a-f0-9]{64}$' then return null; end if;
  select * into f from calendar_feeds where token = p_token;
  if not found then return null; end if;
  select * into b from businesses where id = f.business_id;
  select coalesce(l.timezone, 'America/Sao_Paulo'), l.address into tz, salon_address
    from booking_links l where l.business_id = b.id;
  tz := coalesce(tz, 'America/Sao_Paulo');
  today := (now() at time zone tz)::date;

  return jsonb_build_object(
    'name', b.name,
    'timezone', tz,
    'events', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', a.id,
               'start', ((a.date + make_interval(mins => a.start_min)) at time zone tz),
               'end', ((a.date + make_interval(mins => a.start_min + a.duration_min)) at time zone tz),
               'status', a.status,
               'place', a.place,
               'travel_min', case when a.place = 'domicilio' then a.travel_min else 0 end,
               'location', case when a.place = 'domicilio' then a.address else salon_address end,
               'client', case when f.show_names then nullif(split_part(trim(c.name), ' ', 1), '') end,
               'services', (select string_agg(s.name, ' + ' order by x.position)
                              from appointment_services x join services s on s.id = x.service_id
                             where x.appointment_id = a.id)
             ) order by a.date, a.start_min)
        from appointments a
        join clients c on c.id = a.client_id
       where a.business_id = b.id
         and a.date between today - 60 and today + 365
         and a.status in ('agendado', 'confirmado', 'chegou', 'concluido')), '[]'::jsonb)
  );
end $$;

revoke execute on function public.mimo_new_feed_token() from public, anon, authenticated;
revoke execute on function public.calendar_feed_token(boolean) from public, anon;
grant execute on function public.calendar_feed_token(boolean) to authenticated;
revoke execute on function public.calendar_feed(text) from public;
grant execute on function public.calendar_feed(text) to anon, authenticated;
