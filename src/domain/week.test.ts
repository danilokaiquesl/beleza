import { describe, expect, it } from 'vitest';

import { lanes } from './week';

describe('lanes', () => {
  it('horários seguidos usam a largura toda', () => {
    const m = lanes([{ id: 'a', start: 540, end: 600 }, { id: 'b', start: 600, end: 660 }]);
    expect(m.get('a')).toEqual({ lane: 0, of: 1 });
    expect(m.get('b')).toEqual({ lane: 0, of: 1 });
  });

  it('quem se cruza divide a largura, e a faixa vaga é reaproveitada', () => {
    const m = lanes([
      { id: 'c', start: 610, end: 660 },
      { id: 'a', start: 540, end: 630 },
      { id: 'b', start: 570, end: 600 },
      { id: 'd', start: 700, end: 730 },
    ]);
    expect(m.get('a')).toEqual({ lane: 0, of: 2 });
    expect(m.get('b')).toEqual({ lane: 1, of: 2 });
    expect(m.get('c')).toEqual({ lane: 1, of: 2 });
    expect(m.get('d')).toEqual({ lane: 0, of: 1 });
  });
});
