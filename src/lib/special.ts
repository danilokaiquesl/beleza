import { create } from 'zustand';

import type { SpecialRequest } from '@/domain/special';

import { supabase } from './supabase';

// Pedidos de horário especial que chegaram pelo link (tabela special_requests,
// migração 0010). Ficam só na nuvem; sem a migração, a lista fica vazia.

interface SpecialsState {
  items: SpecialRequest[];
  loaded: boolean;
  load: () => Promise<void>;
  /** Muda a situação. false = não chegou na nuvem (e a tela volta atrás). */
  setStatus: (id: string, status: SpecialRequest['status']) => Promise<boolean>;
  clear: () => void;
}

const COLS = 'id, client_name, phone, service_ids, date, start_min, place, address, notes, status, created_at';

export const useSpecials = create<SpecialsState>()((set, get) => ({
  items: [],
  loaded: false,
  load: async () => {
    if (!supabase) return;
    const { data, error } = await supabase.from('special_requests').select(COLS).order('created_at', { ascending: false }).limit(100);
    if (error || !data) return set({ loaded: true }); // sem internet ou sem a migração: tenta na próxima
    set({ items: data as SpecialRequest[], loaded: true });
  },
  setStatus: async (id, status) => {
    const before = get().items.find((r) => r.id === id)?.status;
    if (!supabase || !before) return false;
    const put = (v: SpecialRequest['status']) => set((s) => ({ items: s.items.map((r) => (r.id === id ? { ...r, status: v } : r)) }));
    put(status);
    const { data, error } = await supabase.from('special_requests').update({ status }).eq('id', id).select('id');
    if (!error && data?.length) return true;
    put(before);
    return false;
  },
  clear: () => set({ items: [], loaded: false }),
}));
