import { Platform } from 'react-native';

import type { BookingResult, PublicPage } from '@/domain/publicBooking';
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
  const { data, error } = await db().rpc('booking_page', { p_slug: slug });
  if (error) throw new Error(errorText(error));
  return (data as PublicPage | null) ?? null;
}

export interface BookingRequest {
  slug: string;
  serviceIds: string[];
  date: ISODate;
  startMin: number;
  place: 'salao' | 'domicilio';
  zoneId?: string;
  address?: string;
  name: string;
  phone: string;
  marketing: boolean;
  photos: boolean;
  health?: string;
  notes?: string;
}

/** Faz o pedido. Em erro, a mensagem é o código do banco (ver bookingError). */
export async function requestBooking(r: BookingRequest): Promise<BookingResult> {
  const { data, error } = await db().rpc('request_booking', {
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
  });
  if (error) throw new Error(errorText(error));
  return data as BookingResult;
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
}

export interface Zone {
  id?: string;
  name: string;
  travel_min: number;
  fee_cents: Cents;
}

/** O link desta conta (null se o negócio ainda não chegou na nuvem). */
export async function loadLink(): Promise<{ link: LinkSettings; zones: Zone[] } | null> {
  const { data, error } = await db()
    .from('booking_links')
    .select('business_id, slug, enabled, ask_deposit, home_service, days_ahead, min_notice_min, address, about')
    .limit(1);
  if (error) throw new Error(errorText(error));
  const link = data?.[0] as LinkSettings | undefined;
  if (!link) return null;
  const z = await db()
    .from('travel_zones')
    .select('id, name, travel_min, fee_cents')
    .eq('business_id', link.business_id)
    .order('position')
    .order('name');
  if (z.error) throw new Error(errorText(z.error));
  return { link, zones: (z.data ?? []) as Zone[] };
}

/** Salva o link e troca a lista de regiões pela nova. */
export async function saveLink(link: LinkSettings, zones: Zone[]) {
  const { business_id, ...rest } = link;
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
