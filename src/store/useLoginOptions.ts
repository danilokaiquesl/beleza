import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { readSettings, type LoginOptions } from '@/domain/login';
import { deviceHasBiometrics } from '@/lib/passkey';
import { fetchAuthSettings, supabaseConfigured } from '@/lib/supabase';

// O que oferecer na tela de entrar: só o que está ligado no Supabase, e digital ou
// rosto só onde o aparelho tem. Ligar a Apple no painel já faz o botão aparecer,
// sem publicar de novo. A última resposta fica guardada para a tela não pular.

export const useLoginOptions = create<LoginOptions & { load: () => Promise<void> }>()(
  persist(
    (set) => ({
      google: true, // já fazia parte da tela; some se estiver desligado no Supabase
      apple: false,
      passkey: false,
      load: async () => {
        if (!supabaseConfigured) return;
        try {
          const [body, biometrics] = await Promise.all([fetchAuthSettings(), deviceHasBiometrics()]);
          const on = readSettings(body);
          // o app da Play Store não oferece Apple; no navegador do Android, sim
          if (on) set({ google: on.google, apple: on.apple && Platform.OS !== 'android', passkey: on.passkey && biometrics });
        } catch {
          // sem internet: fica com a última resposta
        }
      },
    }),
    { name: 'mimo-login', storage: createJSONStorage(() => AsyncStorage), partialize: ({ google, apple, passkey }) => ({ google, apple, passkey }) },
  ),
);

/** Lê as opções e atualiza com o Supabase ao abrir a tela. */
export function useFreshLoginOptions(): LoginOptions {
  const o = useLoginOptions();
  const load = o.load;
  useEffect(() => {
    load();
  }, [load]);
  return o;
}
