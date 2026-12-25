import { createContext, useContext, useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

// Versão para computador. Troca sozinha: janela larga E mouse ou touchpad como
// jeito principal de apontar. Celular e tablet, mesmo deitados, continuam com o
// visual de celular; janela estreita no computador também.

const QUERY = '(min-width: 1000px) and (hover: hover) and (pointer: fine)';

const media = Platform.OS === 'web' && typeof window !== 'undefined' ? window.matchMedia?.(QUERY) : undefined;

function subscribe(onChange: () => void) {
  media?.addEventListener?.('change', onChange);
  return () => media?.removeEventListener?.('change', onChange);
}

export const isDesktop = () => !!media?.matches;

/** A tela está no visual de computador? Muda na hora se a janela mudar. */
export function useDesktop(): boolean {
  return useSyncExternalStore(subscribe, isDesktop, () => false);
}

/**
 * Tamanhos de computador (botão, campo e linha menores): valem no app da
 * profissional. Login, primeiros passos e páginas da cliente ficam no tamanho
 * grande. Quem liga é o _layout.
 */
export const Dense = createContext(false);
export const useDense = () => useContext(Dense);
