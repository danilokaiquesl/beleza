import { Platform } from 'react-native';

import { feedUrl } from '@/domain/ical';

import { DEFAULT_SITE_URL, siteUrl } from './booking';
import { supabase } from './supabase';

// Link secreto da agenda para o Google Agenda (supabase/migrations/0005).
// O token é criado e trocado só pelo banco (calendar_feed_token); a dona só
// liga/desliga mostrar o nome das clientes.

export interface AgendaFeed {
  business_id: string;
  token: string;
  show_names: boolean;
}

function db() {
  if (!supabase) throw new Error('O app não está ligado ao Supabase.');
  return supabase;
}

function msg(e: unknown): string {
  if (e && typeof e === 'object' && 'message' in e) return String((e as { message: unknown }).message);
  return String(e);
}

/** O link desta conta (criado na primeira vez). reset = gera um novo e desliga o antigo. */
export async function loadAgendaFeed(reset = false): Promise<AgendaFeed | null> {
  const { data, error } = await db().rpc('calendar_feed_token', { p_reset: reset });
  if (error) throw new Error(msg(error));
  return (data as AgendaFeed | null) ?? null;
}

export async function setShowNames(businessId: string, show: boolean) {
  const { error } = await db().from('calendar_feeds').update({ show_names: show }).eq('business_id', businessId);
  if (error) throw new Error(msg(error));
}

/** O Google precisa de um endereço público: no computador de testes (localhost), usa o site publicado. */
export function agendaFeedUrl(token: string): string {
  let site = siteUrl();
  if (Platform.OS === 'web' && /\/\/(localhost|127\.0\.0\.1|\d+\.\d+\.\d+\.\d+)(:|$)/.test(site) && !process.env.EXPO_PUBLIC_SITE_URL) {
    site = DEFAULT_SITE_URL;
  }
  return feedUrl(site, token);
}
