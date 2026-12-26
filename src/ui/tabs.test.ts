import { describe, expect, it } from 'vitest';

import { currentTab, hasSidebar, parentTab } from './tabs';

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

describe('menu lateral do computador', () => {
  it('acende a aba aberta e a aba de onde a tela interna faz parte', () => {
    expect(currentTab('/')).toBe('index');
    expect(currentTab('/agenda')).toBe('agenda');
    expect(currentTab('/cliente/abc')).toBe('clientes');
    expect(currentTab('/ajustes')).toBeNull();
  });
  it('some no painel e nas páginas da cliente', () => {
    expect(['/painel', '/agendar/lia', '/meu-horario/1', '/vale/1', '/termos', '/privacidade'].map(hasSidebar)).toEqual([false, false, false, false, false, false]);
    expect(['/', '/painel-link', '/vales', '/vales/1'].map(hasSidebar)).toEqual([true, true, true, true]);
  });
});
