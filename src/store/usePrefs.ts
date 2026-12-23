import AsyncStorage from '@react-native-async-storage/async-storage';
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
  set: (patch: Partial<Pick<Prefs, 'linkShared' | 'notify' | 'tourSeen'>>) => void;
}

export const usePrefs = create<Prefs>()(
  persist((set) => ({ linkShared: false, notify: false, tourSeen: false, set: (patch) => set(patch) }), {
    name: 'mimo-prefs',
    storage: createJSONStorage(() => AsyncStorage),
  }),
);
