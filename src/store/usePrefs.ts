import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

/** Tela de boas-vindas aberta: segura o app nela até a pessoa tocar em continuar. */
export const useWelcome = create<{ open: boolean; setOpen: (open: boolean) => void }>()((set) => ({
  open: false,
  setOpen: (open) => set({ open }),
}));

/** Tour pelas funções: em que parada está, ou null quando não está rodando. */
export const useTour = create<{ step: number | null; go: (step: number | null) => void }>()((set) => ({
  step: null,
  go: (step) => set({ step }),
}));

/** Preferências só deste aparelho. */
interface Prefs {
  /** já mandou o link para alguém (primeiros passos) */
  linkShared: boolean;
  /** mostrar os avisos também como notificação do celular */
  notify: boolean;
  /** já fez, pulou ou dispensou o tour */
  tourSeen: boolean;
  /** digital ou rosto ativado neste aparelho: vira o primeiro botão da tela de entrar */
  passkeyHere: boolean;
  /** dispensou o convite para ativar a digital ou o rosto */
  passkeyInviteSeen: boolean;
  /** dispensou o convite para instalar na tela inicial */
  installSeen: boolean;
  /** ligou ou dispensou o convite para os avisos com o app fechado */
  pushInviteSeen: boolean;
  /** painel de atendimento: botões de começar e finalizar (desligado = só exibição, para TV) */
  panelButtons: boolean;
  /** painel de atendimento: mostra o nome do serviço */
  panelServices: boolean;
  set: (patch: Partial<Omit<Prefs, 'set'>>) => void;
}

export const usePrefs = create<Prefs>()(
  persist((set) => ({ linkShared: false, notify: false, tourSeen: false, passkeyHere: false, passkeyInviteSeen: false, installSeen: false, pushInviteSeen: false, panelButtons: true, panelServices: true, set: (patch) => set(patch) }), {
    name: 'mimo-prefs',
    storage: createJSONStorage(() => AsyncStorage),
  }),
);

/** As preferências já foram lidas do aparelho? Antes disso, "não viu" ainda não quer dizer nada. */
export function usePrefsRead(): boolean {
  const [read, setRead] = useState(() => usePrefs.persist.hasHydrated());
  useEffect(() => usePrefs.persist.onFinishHydration(() => setRead(true)), []);
  return read;
}
