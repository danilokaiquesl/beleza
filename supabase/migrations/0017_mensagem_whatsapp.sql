-- Me Mimei: a mensagem do botão de WhatsApp da página da cliente.
--
-- Precisa da 0014. Só acrescenta uma coluna e a devolve em booking_site; o app
-- funciona sem esta migração (o botão usa a mensagem padrão).

alter table public.link_sites
  add column if not exists whatsapp_text text check (char_length(whatsapp_text) <= 300); -- null = mensagem padrão

-- Igual à da 0014, com a mensagem. Como o número, ela só sai se a dona ligou.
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
    'whatsapp_text', case when s.show_whatsapp then s.whatsapp_text end,
    'show_hours', s.show_hours)
    from booking_links l
    join businesses b on b.id = l.business_id
    join link_sites s on s.business_id = l.business_id
    left join business_extras x on x.business_id = l.business_id
   where l.slug = lower(trim(p_slug)) and l.enabled;
$$;

-- a API do Supabase enxerga a coluna nova na hora
notify pgrst, 'reload schema';
