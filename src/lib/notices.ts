import { create } from 'zustand';

import { dayMonth, hhmm } from '@/domain/dates';
import type { ISODate } from '@/domain/types';

import { supabase } from './supabase';

// Avisos do que a cliente fez sozinha (tabela client_notices, migração 0008).
// O banco escreve; aqui só lê e marca como visto. Sem a migração, fica vazio.

export interface Notice {
  id: string;
  appointment_id: string | null;
  kind: 'pedido' | 'confirmou' | 'remarcou' | 'desmarcou' | 'especial';
  /** pedido de horário especial (migração 0010) */
  special_request_id?: string | null;
  client_name: string;
  date: ISODate;
  start_min: number;
  old_date: ISODate | null;
  old_start_min: number | null;
  created_at: string;
  read_at: string | null;
}

interface NoticesState {
  items: Notice[];
  /** chegaram desde a última conferida: a tela mostra e depois limpa */
  fresh: Notice[];
  loaded: boolean;
  load: () => Promise<void>;
  markAllRead: () => Promise<void>;
  clearFresh: () => void;
  clear: () => void;
}

export const useNotices = create<NoticesState>()((set, get) => ({
  items: [],
  fresh: [],
  loaded: false,
  load: async () => {
    if (!supabase) return;
    const { data, error } = await supabase.from('client_notices').select('*').order('created_at', { ascending: false }).limit(60);
    if (error || !data) return; // sem internet ou sem a migração: tenta na próxima
    const items = data as Notice[];
    const { loaded, items: before } = get();
    const known = new Set(before.map((n) => n.id));
    set({ items, loaded: true, fresh: loaded ? items.filter((n) => !n.read_at && !known.has(n.id)) : [] });
  },
  markAllRead: async () => {
    const now = new Date().toISOString();
    const ids = get().items.filter((n) => !n.read_at).map((n) => n.id);
    if (!ids.length || !supabase) return;
    set((s) => ({ items: s.items.map((n) => (n.read_at ? n : { ...n, read_at: now })) }));
    await supabase.from('client_notices').update({ read_at: now }).in('id', ids);
  },
  clearFresh: () => set({ fresh: [] }),
  clear: () => set({ items: [], fresh: [], loaded: false }),
}));

export function noticeTitle(n: Notice): string {
  const who = n.client_name.split(' ')[0] || 'Cliente';
  return {
    pedido: `${who} pediu um horário`,
    confirmou: `${who} confirmou`,
    remarcou: `${who} trocou o horário`,
    desmarcou: `${who} desmarcou`,
    especial: `${who} sugeriu um horário especial`,
  }[n.kind];
}

export function noticeText(n: Notice): string {
  const when = `${dayMonth(n.date)} às ${hhmm(n.start_min)}`;
  if (n.kind === 'remarcou' && n.old_date && n.old_start_min != null) {
    return `Era ${dayMonth(n.old_date)} às ${hhmm(n.old_start_min)}, agora é ${when}`;
  }
  return when;
}
