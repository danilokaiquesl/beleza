import { describe, expect, it } from 'vitest';

import { placeCard, TOUR } from './tour';

const phone = { width: 390, height: 844 };

describe('tour do primeiro acesso', () => {
  it('passa uma vez por cada função e termina nos ajustes, com o Hoje atrás', () => {
    const targets = TOUR.map((s) => s.target);
    expect(new Set(targets).size).toBe(targets.length);
    expect(TOUR[0].route).toBe('/');
    expect(TOUR.at(-1)).toMatchObject({ target: 'avatar', route: '/' });
  });

  it('destaque no menu de baixo: cartão em cima, sem sair pela esquerda', () => {
    expect(placeCard({ x: 4, y: 786, width: 76, height: 52 }, phone)).toEqual({ left: 16, width: 358, maxHeight: 756, bottom: 72 });
  });

  it('destaque no topo: cartão embaixo', () => {
    const p = placeCard({ x: 332, y: 13, width: 38, height: 38 }, phone);
    expect(p.top).toBe(65);
    expect(p.bottom).toBeUndefined();
  });

  it('na tela larga o cartão acompanha o destaque e não passa da direita', () => {
    const wide = { width: 1200, height: 800 };
    expect(placeCard({ x: 550, y: 740, width: 100, height: 52 }, wide).left).toBe(400);
    expect(placeCard({ x: 1150, y: 740, width: 40, height: 40 }, wide).left).toBe(784);
  });
});
