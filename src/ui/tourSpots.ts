import type { ComponentRef } from 'react';
import type { View } from 'react-native';

import type { Rect, TourTarget } from '@/domain/tour';

// Onde está, na tela, cada coisa que o tour destaca. Quem desenha o botão põe
// ref={spot('...')}; o tour mede na hora de mostrar.

type Node = ComponentRef<typeof View>;

const nodes = new Map<TourTarget, Node>();
const refs = new Map<TourTarget, (node: Node | null) => void>();

/** Ref estável de um ponto do tour. */
export function spot(target: TourTarget) {
  let ref = refs.get(target);
  if (!ref) {
    ref = (node) => {
      if (node) nodes.set(target, node);
      else nodes.delete(target);
    };
    refs.set(target, ref);
  }
  return ref;
}

/** Posição na janela, ou null se ainda não está na tela. */
export function measureSpot(target: TourTarget): Promise<Rect | null> {
  return new Promise((resolve) => {
    const node = nodes.get(target);
    if (!node) return resolve(null);
    node.measureInWindow((x, y, width, height) => resolve(width > 0 && height > 0 ? { x, y, width, height } : null));
  });
}
