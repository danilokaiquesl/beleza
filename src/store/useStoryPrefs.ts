import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

// Textos dos stories que ela escreve uma vez e reaproveita (contato, endereço,
// assinatura). Ficam só no aparelho: não são dados do negócio.

interface StoryPrefs {
  subtitle: string;
  contact: string;
  address: string;
  homeNote: string;
  hoursFooter: string;
  signature: string;
  set: (patch: Partial<Omit<StoryPrefs, 'set'>>) => void;
}

export const useStoryPrefs = create<StoryPrefs>()(
  persist(
    (set) => ({
      subtitle: '',
      contact: '',
      address: '',
      homeNote: 'taxa a consultar, conforme o bairro',
      hoursFooter: 'Agende pelo link na bio 💕',
      signature: '',
      set: (patch) => set(patch),
    }),
    { name: 'mimo-stories', storage: createJSONStorage(() => AsyncStorage) },
  ),
);
