import { Platform } from 'react-native';

import { normalizeCoupon } from '@/domain/coupons';
import type { BookingResult, GiftPage, MyBooking, PublicCoupon, PublicPage, PublicService } from '@/domain/publicBooking';
import { isMissing } from '@/sync/remote';
import { EMPTY_SITE, type PublicSite, type SiteFields } from '@/domain/site';
import type { Cents, ISODate } from '@/domain/types';

import { supabase } from './supabase';

// Conversa com o banco sobre o link de agendamento (supabase/migrations/0004).
// A cliente não tem login: ela só chama booking_page e request_booking.
// A dona edita o próprio link direto nas tabelas (a RLS só deixa ela).

function db() {
  if (!supabase) throw new Error('O app não está ligado ao Supabase.');
  return supabase;
}

function errorText(e: unknown): string {
  if (e && typeof e === 'object' && 'message' in e) return String((e as { message: unknown }).message);
  return String(e);
}

export async function fetchBookingPage(slug: string): Promise<PublicPage | null> {
  const [{ data, error }, more] = await Promise.all([
    db().rpc('booking_page', { p_slug: slug }),
    db().rpc('booking_details', { p_slug: slug }),
  ]);
  if (error) throw new Error(errorText(error));
  // sem a migração 0021 não há detalhes; outra falha não pode esconder o "a partir de"
  if (more.error && !isMissing(more.error, more.status)) throw new Error(errorText(more.error));
  const page = (data as PublicPage | null) ?? null;
  const details = (more.error ? [] : more.data) as Pick<PublicService, 'id' | 'price_from' | 'about'>[];
  return page && { ...page, services: page.services.map((s) => ({ ...s, ...details.find((d) => d.id === s.id) })) };
}

export interface BookingRequest {
  slug: string;
  serviceIds: string[];
  date: ISODate;
  startMin: number;
  place: 'salao' | 'domicilio';
  zoneId?: string;
  address?: string;
  /** Ponto da casa e km de carro, quando cobra por km. */
  lat?: number;
  lng?: number;
  km?: number | null;
  name: string;
  phone: string;
  marketing: boolean;
  photos: boolean;
  health?: string;
  notes?: string;
  /** cupom já conferido (coupon_check); o banco confere de novo */
  coupon?: string;
}

/** Faz o pedido. Em erro, a mensagem é o código do banco (ver bookingError). */
export async function requestBooking(r: BookingRequest): Promise<BookingResult> {
  const booking = {
    p_slug: r.slug,
    p_service_ids: r.serviceIds,
    p_date: r.date,
    p_start_min: r.startMin,
    p_place: r.place,
    p_zone_id: r.zoneId ?? null,
    p_address: r.address ?? null,
    p_name: r.name,
    p_phone: r.phone,
    p_marketing: r.marketing,
    p_photos: r.photos,
    p_health: r.health ?? null,
    p_notes: r.notes ?? null,
    // só manda quando tem: assim o pedido no espaço funciona até sem a migração 0007
    ...(r.lat != null && r.lng != null && { p_lat: r.lat, p_lng: r.lng, p_km: r.km ?? null }),
  };
  const { data, error } = r.coupon
    ? await db().rpc('request_booking_coupon', { p_coupon: normalizeCoupon(r.coupon), p_booking: booking })
    : await db().rpc('request_booking', booking);
  if (error) throw new Error(errorText(error));
  return data as BookingResult;
}

// ------------------------------------------------ cupom de desconto (0015)

/** Há algum cupom valendo? Sem a migração, não: o campo nem aparece. */
export async function fetchCouponOpen(slug: string): Promise<boolean> {
  const { data, error } = await db().rpc('coupon_open', { p_slug: slug });
  return !error && data === true;
}

/** Confere o código. Em erro, a mensagem é o código do banco (ver bookingError). */
export async function checkCoupon(slug: string, code: string): Promise<PublicCoupon> {
  const { data, error } = await db().rpc('coupon_check', { p_slug: slug, p_code: normalizeCoupon(code) });
  if (error) throw new Error(errorText(error));
  return data as PublicCoupon;
}

// ------------------------------------------------ horário especial (0010)

/** A dona deixou a cliente sugerir outro horário? Sem a migração, não. */
export async function fetchSpecialOpen(slug: string): Promise<boolean> {
  const { data, error } = await db().rpc('special_open', { p_slug: slug });
  return !error && data === true;
}

export type SpecialSuggestion = Pick<BookingRequest, 'slug' | 'serviceIds' | 'date' | 'startMin' | 'place' | 'address' | 'name' | 'phone' | 'notes'>;

/** Manda a sugestão (não ocupa a agenda). Em erro, a mensagem é o código do banco. */
export async function requestSpecial(r: SpecialSuggestion): Promise<{ whatsapp: string | null }> {
  const { data, error } = await db().rpc('request_special', {
    p_slug: r.slug,
    p_service_ids: r.serviceIds,
    p_date: r.date,
    p_start_min: r.startMin,
    p_place: r.place,
    p_address: r.address ?? null,
    p_name: r.name,
    p_phone: r.phone,
    p_notes: r.notes ?? null,
  });
  if (error) throw new Error(errorText(error));
  return data as { whatsapp: string | null };
}

// ------------------------------------------------ páginas da cliente (0008 e 0009)

/** O horário da cliente (null = não existe). O id do atendimento é a chave do link. */
export async function fetchMyBooking(id: string): Promise<MyBooking | null> {
  const [{ data, error }, price] = await Promise.all([db().rpc('my_booking', { p_id: id }), db().rpc('booking_price_state', { p_id: id })]);
  if (error) throw new Error(errorText(error));
  // sem a migração 0021 o total fica como antes; outra falha não pode esconder o "a partir de"
  if (price.error && !isMissing(price.error, price.status)) throw new Error(errorText(price.error));
  return data ? { ...(data as MyBooking), price_state: price.error ? null : (price.data as MyBooking['price_state']) } : null;
}

export async function confirmMyBooking(id: string): Promise<MyBooking> {
  const { data, error } = await db().rpc('confirm_my_booking', { p_id: id });
  if (error) throw new Error(errorText(error));
  return data as MyBooking;
}

export async function cancelMyBooking(id: string): Promise<MyBooking> {
  const { data, error } = await db().rpc('cancel_my_booking', { p_id: id });
  if (error) throw new Error(errorText(error));
  return data as MyBooking;
}

export async function moveMyBooking(id: string, date: ISODate, startMin: number): Promise<MyBooking> {
  const { data, error } = await db().rpc('move_my_booking', { p_id: id, p_date: date, p_start_min: startMin });
  if (error) throw new Error(errorText(error));
  return data as MyBooking;
}

/** A cliente avisou que pagou o sinal? undefined = o banco ainda não tem a migração 0019. */
export async function fetchDepositClaim(id: string): Promise<string | null | undefined> {
  const { data, error } = await db().rpc('deposit_claim', { p_id: id });
  if (error || !data) return undefined;
  return (data as { claimed_at: string | null }).claimed_at;
}

/** "Já paguei o sinal", ou desfazer. */
export async function claimDeposit(id: string, paid: boolean): Promise<string | null> {
  const { data, error } = await db().rpc('deposit_claim', { p_id: id, p_paid: paid });
  if (error) throw new Error(errorText(error));
  return (data as { claimed_at: string | null } | null)?.claimed_at ?? null;
}

export async function fetchGift(id: string): Promise<GiftPage | null> {
  const { data, error } = await db().rpc('gift_page', { p_id: id });
  if (error) throw new Error(errorText(error));
  return (data as GiftPage | null) ?? null;
}

const BUCKET = 'link-fotos';
export const MAX_PHOTOS = 12;

export function photoUrl(path: string): string {
  return db().storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
}

/** Fotos do trabalho dela para a página da cliente. Sem a migração, nenhuma. */
export async function fetchBookingPhotos(slug: string): Promise<string[]> {
  const { data, error } = await db().rpc('booking_photos', { p_slug: slug });
  if (error) return [];
  return ((data as string[] | null) ?? []).map(photoUrl);
}

export interface LinkPhoto {
  id: string;
  path: string;
  url: string;
}

/** null = o banco ainda não tem a migração 0009. */
export async function loadPhotos(): Promise<LinkPhoto[] | null> {
  const { data, error } = await db().from('link_photos').select('id, path').order('position').order('created_at');
  if (error && isMissing(error)) return null;
  if (error) throw new Error(errorText(error));
  return (data as { id: string; path: string }[]).map((p) => ({ ...p, url: photoUrl(p.path) }));
}

export async function addPhoto(businessId: string, name: string, jpeg: Blob, position: number) {
  const path = `${businessId}/${name}.jpg`;
  const up = await db().storage.from(BUCKET).upload(path, jpeg, { contentType: 'image/jpeg', cacheControl: '31536000' });
  if (up.error) throw new Error(up.error.message);
  const { error } = await db().from('link_photos').insert({ business_id: businessId, path, position });
  if (error) {
    await db().storage.from(BUCKET).remove([path]);
    throw new Error(errorText(error));
  }
}

export async function removePhoto(p: LinkPhoto) {
  const { error } = await db().from('link_photos').delete().eq('id', p.id);
  if (error) throw new Error(errorText(error));
  await db().storage.from(BUCKET).remove([p.path]);
}

// ------------------------------------------------------- mini site (0014)

/** O site dela para a página da cliente. null = sem site (ou banco sem a migração). */
export async function fetchBookingSite(slug: string): Promise<PublicSite | null> {
  const { data, error } = await db().rpc('booking_site', { p_slug: slug });
  if (error) return null;
  return (data as PublicSite | null) ?? null;
}

const SITE_COLS = 'color, font, bio, cover_path, avatar_path, instagram, tiktok, facebook, youtube, website, show_whatsapp, show_hours';

/** O site que ela edita; null = o banco ainda não tem a migração 0014. */
export async function loadSite(): Promise<SiteFields | null> {
  let res: { data: unknown[] | null; error: { code?: string; message: string } | null } = await db().from('link_sites').select(`${SITE_COLS}, whatsapp_text`).limit(1);
  // sem a 0017 a leitura da mensagem falha: lê o resto e a tela não mostra o campo
  const noText = !!res.error && /whatsapp_text/.test(res.error.message);
  if (noText) res = await db().from('link_sites').select(SITE_COLS).limit(1);
  const { data, error } = res;
  if (error && isMissing(error)) return null;
  if (error) throw new Error(errorText(error));
  return { ...EMPTY_SITE, ...(noText ? {} : { whatsapp_text: null }), ...(data?.[0] as Partial<SiteFields> | undefined) };
}

/** Envia a capa ou a foto de perfil e devolve o caminho dela. */
export async function uploadSiteImage(businessId: string, name: string, jpeg: Blob): Promise<string> {
  const path = `${businessId}/${name}.jpg`;
  const { error } = await db().storage.from(BUCKET).upload(path, jpeg, { contentType: 'image/jpeg', cacheControl: '31536000' });
  if (error) throw new Error(error.message);
  return path;
}

export async function removeSiteImages(paths: string[]) {
  if (paths.length) await db().storage.from(BUCKET).remove(paths);
}

/** Salva o site e a frase embaixo do nome (que mora no link). */
export async function saveSite(businessId: string, site: SiteFields, about: string | null) {
  const updated_at = new Date().toISOString();
  const { error } = await db().from('link_sites').upsert({ ...site, business_id: businessId, updated_at });
  if (error) throw new Error(errorText(error));
  const l = await db().from('booking_links').update({ about, updated_at }).eq('business_id', businessId);
  if (l.error) throw new Error(errorText(l.error));
}

// ------------------------------------------------------------ dona

export interface LinkSettings {
  business_id: string;
  slug: string;
  enabled: boolean;
  ask_deposit: boolean;
  home_service: boolean;
  days_ahead: number;
  min_notice_min: number;
  address: string | null;
  about: string | null;
  // deslocamento por km (migração 0007)
  travel_mode: 'regiao' | 'km';
  km_fee_cents: Cents;
  km_min_fee_cents: Cents;
  km_round_trip: boolean;
  km_max: number;
  base_lat: number | null;
  base_lng: number | null;
  base_label: string | null;
  /** cliente pode sugerir outro horário; null = banco sem a migração 0010 */
  accept_special: boolean | null;
}

const LINK_COLS = 'business_id, slug, enabled, ask_deposit, home_service, days_ahead, min_notice_min, address, about';
const KM_COLS = 'travel_mode, km_fee_cents, km_min_fee_cents, km_round_trip, km_max, base_lat, base_lng, base_label';
const KM_DEFAULTS = {
  travel_mode: 'regiao',
  km_fee_cents: 0,
  km_min_fee_cents: 0,
  km_round_trip: true,
  km_max: 30,
  base_lat: null,
  base_lng: null,
  base_label: null,
} as const;

/** Banco ainda sem a migração 0007 (as colunas de km não existem). */
let noKmColumns = false;
export function kmAvailable() {
  return !noKmColumns;
}

export interface Zone {
  id?: string;
  name: string;
  travel_min: number;
  fee_cents: Cents;
}

/** O link desta conta (null se o negócio ainda não chegou na nuvem). */
export async function loadLink(): Promise<{ link: LinkSettings; zones: Zone[] } | null> {
  let res: { data: unknown[] | null; error: { message: string } | null } = await db()
    .from('booking_links')
    .select(`${LINK_COLS}, ${KM_COLS}`)
    .limit(1);
  // sem a 0007 a leitura das colunas novas falha: lê só as antigas
  if (res.error && /travel_mode|km_|base_l/.test(res.error.message)) {
    noKmColumns = true;
    res = await db().from('booking_links').select(LINK_COLS).limit(1);
  } else if (!res.error) {
    noKmColumns = false;
  }
  const { data, error } = res;
  if (error) throw new Error(errorText(error));
  const row = data?.[0] as Partial<LinkSettings> | undefined;
  if (!row) return null;
  // à parte: sem a 0010 a coluna não existe e só esta leitura falha
  const sp = await db().from('booking_links').select('accept_special').limit(1);
  if (sp.error && sp.error.code !== '42703') throw new Error(errorText(sp.error));
  const accept_special = (sp.data?.[0]?.accept_special as boolean | undefined) ?? null;
  const link = { ...KM_DEFAULTS, ...row, accept_special } as LinkSettings;
  const z = await db()
    .from('travel_zones')
    .select('id, name, travel_min, fee_cents')
    .eq('business_id', link.business_id)
    .order('position')
    .order('name');
  if (z.error) throw new Error(errorText(z.error));
  return { link, zones: (z.data ?? []) as Zone[] };
}

/** Salva o link e troca a lista de regiões pela nova. Sem `about`, a frase fica como está. */
export async function saveLink(link: Omit<LinkSettings, 'about'> & { about?: string | null }, zones: Zone[]) {
  const { business_id, ...all } = link;
  const rest: Partial<LinkSettings> = { ...all };
  if (rest.accept_special === null) delete rest.accept_special;
  if (noKmColumns) for (const k of Object.keys(KM_DEFAULTS)) delete rest[k as keyof typeof KM_DEFAULTS];
  const { error } = await db()
    .from('booking_links')
    .update({ ...rest, updated_at: new Date().toISOString() })
    .eq('business_id', business_id);
  if (error) {
    if (error.code === '23505') throw new Error('Esse endereço já é de outra pessoa. Escolha outro.');
    if (error.code === '23514') throw new Error('O endereço só pode ter letras minúsculas, números e hífen (3 a 40).');
    throw new Error(errorText(error));
  }
  const keep = zones.filter((z) => z.id).map((z) => z.id as string);
  let del = db().from('travel_zones').delete().eq('business_id', business_id);
  if (keep.length) del = del.not('id', 'in', `(${keep.join(',')})`);
  const d = await del;
  if (d.error) throw new Error(errorText(d.error));
  if (zones.length) {
    const rows = zones.map((z, i) => ({
      ...(z.id && { id: z.id }),
      business_id,
      name: z.name.trim(),
      travel_min: z.travel_min,
      fee_cents: z.fee_cents,
      position: i,
    }));
    const u = await db().from('travel_zones').upsert(rows, { defaultToNull: false });
    if (u.error) throw new Error(errorText(u.error));
  }
}

/** Só o "pede sinal" do link, para Ajustes > Sinal e cancelamento. */
export async function saveAskDeposit(businessId: string, ask_deposit: boolean) {
  const { error } = await db().from('booking_links').update({ ask_deposit, updated_at: new Date().toISOString() }).eq('business_id', businessId);
  if (error) throw new Error(errorText(error));
}

/** Site publicado no Cloudflare Pages (docs/publicar-web.md). */
export const DEFAULT_SITE_URL = 'https://mimo-beleza.pages.dev';

/** Endereço do site: na web, o próprio site; no celular, o site publicado. */
export function siteUrl(): string {
  const site =
    process.env.EXPO_PUBLIC_SITE_URL ||
    (Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.origin : DEFAULT_SITE_URL);
  return site.replace(/\/$/, '');
}

/** Endereço público do link de agendamento. */
export function publicLinkUrl(slug: string): string {
  return `${siteUrl()}/agendar/${slug}`;
}

/** Link de agendamento que já abre com o cupom aplicado. */
export function couponUrl(slug: string, code: string): string {
  return `${publicLinkUrl(slug)}?cupom=${code}`;
}

/** Painel de atendimento da dona, para a TV ou o tablet (pede o login dela). */
export function panelUrl(): string {
  return `${siteUrl()}/painel`;
}

/** O link de agendamento desta conta, se estiver ligado. */
export async function loadBookingUrl(): Promise<string | undefined> {
  const { data, error } = await db().from('booking_links').select('slug, enabled').limit(1);
  if (error) throw new Error(errorText(error));
  const row = data?.[0];
  return row?.enabled ? publicLinkUrl(String(row.slug)) : undefined;
}

/** Página em que a cliente confirma, troca ou desmarca o próprio horário. */
export function myBookingUrl(appointmentId: string): string {
  return `${siteUrl()}/meu-horario/${appointmentId}`;
}

/** Página do presente, para quem recebeu o Vale-mimo. */
export function giftUrl(voucherId: string): string {
  return `${siteUrl()}/vale/${voucherId}`;
}
