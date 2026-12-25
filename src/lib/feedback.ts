import { Platform } from 'react-native';
import { create } from 'zustand';

import { deviceName, type Feedback, type FeedbackKind } from '@/domain/feedback';
import { isMissing } from '@/sync/remote';

import { supabase } from './supabase';

// Feedback das profissionais (migração 0013). Fica só na nuvem. Todo mundo
// envia; a lista só volta para as contas de app_admins.

interface FeedbackState {
  /** falso quando o banco ainda não tem a migração: a opção some de Ajustes */
  available: boolean;
  /** null = esta conta só envia, não lê */
  items: Feedback[] | null;
  status: 'idle' | 'loading' | 'ready' | 'error';
  load: () => Promise<void>;
  /** false = não chegou na nuvem (e a tela volta atrás) */
  setResolved: (id: string, resolved: boolean) => Promise<boolean>;
  clear: () => void;
}

export const useFeedback = create<FeedbackState>()((set, get) => ({
  available: !!supabase,
  items: null,
  status: 'idle',
  load: async () => {
    if (!supabase) return;
    const user = (await supabase.auth.getSession()).data.session?.user.id;
    if (!user) return;
    set({ status: 'loading' });
    const { data, error, status } = await supabase.rpc('feedback_inbox');
    // saiu ou trocou de conta enquanto buscava: esta resposta não é dela
    if ((await supabase.auth.getSession()).data.session?.user.id !== user) return;
    if (error) return set({ status: 'error', available: !isMissing(error, status) });
    set({ items: (data as Feedback[] | null) ?? null, available: true, status: 'ready' });
  },
  setResolved: async (id, resolved) => {
    if (!supabase || !get().items) return false;
    const put = (v: boolean) => set((s) => ({ items: s.items?.map((f) => (f.id === id ? { ...f, resolved: v } : f)) ?? null }));
    put(resolved);
    const { data, error } = await supabase.rpc('resolve_feedback', { p_id: id, p_resolved: resolved });
    if (!error && data === true) return true;
    put(!resolved);
    return false;
  },
  clear: () => set({ available: !!supabase, items: null, status: 'idle' }),
}));

/** Envia. Volta o erro do banco, ou null se chegou. O mesmo id não entra duas vezes. */
export async function sendFeedback(f: { id: string; kind: FeedbackKind; message: string; contact: string | null }): Promise<{ message: string } | null> {
  if (!supabase) return { message: 'sem_login' };
  const device = Platform.OS === 'web' ? deviceName(navigator.userAgent, navigator.maxTouchPoints) : `App · ${Platform.OS}`;
  const { error } = await supabase.rpc('send_feedback', { p_id: f.id, p_kind: f.kind, p_message: f.message, p_contact: f.contact, p_device: device });
  return error ? { message: error.message } : null;
}
