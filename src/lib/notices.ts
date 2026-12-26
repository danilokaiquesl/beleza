import { create } from 'zustand';

import type { NoticeInfo } from '@/domain/notices';

import { supabase } from './supabase';

// Avisos do que a cliente fez sozinha (tabela client_notices, migração 0008).
// O banco escreve; aqui só lê e marca como visto. Sem a migração, fica vazio.

export interface Notice extends NoticeInfo {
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
