import { useSyncExternalStore, type ReactNode } from 'react';

// Botões da tela que, no computador, ficam no cabeçalho em vez da barra de
// baixo. A tela publica aqui e o cabeçalho, que é da pilha, mostra.

const nodes = new Map<string, ReactNode>();
const listeners = new Set<() => void>();

export function setHeadAction(id: string, node: ReactNode) {
  if (node) nodes.set(id, node);
  else if (!nodes.delete(id)) return;
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};

export function useHeadAction(id?: string): ReactNode {
  return useSyncExternalStore(subscribe, () => (id ? nodes.get(id) : undefined), () => undefined);
}
