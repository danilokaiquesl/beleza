-- Me Mimei: a página do link vira o site da profissional.
--
-- Só cria coisas novas: nenhuma tabela, coluna ou função antiga muda. O app
-- funciona sem esta migração (a página da cliente fica como era).
--
-- As imagens (capa e foto de perfil) ficam no bucket público "link-fotos", da
-- migração 0009, na mesma pasta do negócio: as regras de lá já valem para elas.

create table public.link_sites (
  business_id uuid primary key references public.businesses (id) on delete cascade,
  color text check (color ~ '^#[0-9A-F]{6}$'), -- null = cores do Me Mimei
  font text not null default 'moderna' check (font in ('moderna', 'classica', 'assinatura')),
  bio text check (char_length(bio) <= 600),
  cover_path text check (cover_path ~ '^[0-9a-f-]{36}/[A-Za-z0-9_-]+\.jpg$' and cover_path like business_id::text || '/%'),
  avatar_path text check (avatar_path ~ '^[0-9a-f-]{36}/[A-Za-z0-9_-]+\.jpg$' and avatar_path like business_id::text || '/%'),
  -- só o nome do perfil; quem monta o endereço da rede é o app
  instagram text check (instagram ~ '^[A-Za-z0-9._]{1,30}$'),
  tiktok text check (tiktok ~ '^[A-Za-z0-9._]{2,24}$'),
  facebook text check (facebook ~ '^([A-Za-z0-9.-]{2,60}|profile\.php\?id=[0-9]{5,20})$'),
  youtube text check (youtube ~ '^(@[A-Za-z0-9._-]{3,30}|channel/[A-Za-z0-9_-]{10,40}|c/[A-Za-z0-9._-]{1,60})$'),
  website text check (website ~ '^https?://[^[:space:]"<>]+$' and char_length(website) <= 200),
  show_whatsapp boolean not null default false,
  show_hours boolean not null default true,
  updated_at timestamptz not null default now()
);

alter table public.link_sites enable row level security;
create policy "dona do negócio" on public.link_sites for all
  using (public.is_owner(business_id)) with check (public.is_owner(business_id));
revoke all on public.link_sites from anon;
grant select, insert, update, delete on public.link_sites to authenticated;

-- O que a página mostra. null = link não existe, está fechado ou sem mini site.
-- O WhatsApp só sai daqui se a dona ligou.
create or replace function public.booking_site(p_slug text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'name', b.name,
    'about', l.about,
    'color', s.color,
    'font', s.font,
    'bio', s.bio,
    'cover_path', s.cover_path,
    'avatar_path', s.avatar_path,
    'instagram', s.instagram,
    'tiktok', s.tiktok,
    'facebook', s.facebook,
    'youtube', s.youtube,
    'website', s.website,
    'whatsapp', case when s.show_whatsapp then x.whatsapp end,
    'show_hours', s.show_hours)
    from booking_links l
    join businesses b on b.id = l.business_id
    join link_sites s on s.business_id = l.business_id
    left join business_extras x on x.business_id = l.business_id
   where l.slug = lower(trim(p_slug)) and l.enabled;
$$;
revoke execute on function public.booking_site(text) from public;
grant execute on function public.booking_site(text) to anon, authenticated;
