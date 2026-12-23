import { describe, expect, it } from 'vitest';

import { parentTab } from './tabs';

describe('parentTab', () => {
  it('acende a aba de onde a tela interna faz parte', () => {
    expect(parentTab('/cliente/abc')).toBe('clientes');
    expect(parentTab('/atendimento/abc')).toBe('agenda');
    expect(parentTab('/criar/precos')).toBe('criar');
    expect(parentTab('/custos')).toBe('financeiro');
  });
  it('não acende nenhuma em Ajustes e nas telas dele', () => {
    expect(parentTab('/ajustes')).toBeNull();
    expect(parentTab('/servicos/1')).toBeNull();
  });
});
