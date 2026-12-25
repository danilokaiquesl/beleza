import { describe, expect, it } from 'vitest';

import { allTags, applyTag, cleanTag, dropTag, matchTag, toggleTag } from './tags';
import type { Client } from './types';

const cl = (id: string, ...tags: string[]): Client => ({ id, name: id, phone: '', createdAt: '2026-12-01', active: true, ...(tags.length && { tags }) });
const tagsOf = (list: Client[]) => Object.fromEntries(list.map((c) => [c.id, c.tags]));

describe('etiquetas', () => {
  it('arruma o nome e reaproveita a que já existe', () => {
    expect(cleanTag('  noiva   de  maio ')).toBe('noiva de maio');
    expect(matchTag('nóiva ', ['Noiva', 'VIP'])).toBe('Noiva');
    expect(matchTag('Madrinha', ['Noiva'])).toBe('Madrinha');
  });

  it('lista sem repetir, em ordem', () => {
    expect(allTags([cl('a', 'VIP'), cl('b', 'Noiva', 'VIP'), cl('c')])).toEqual(['Noiva', 'VIP']);
  });

  it('liga e desliga', () => {
    expect(toggleTag(undefined, 'VIP')).toEqual(['VIP']);
    expect(toggleTag(['Noiva', 'VIP'], 'VIP')).toEqual(['Noiva']);
  });

  it('cria em várias de uma vez sem mexer nas outras', () => {
    const list = [cl('a', 'VIP'), cl('b'), cl('c')];
    const out = applyTag(list, undefined, 'noiva', ['a', 'b']);
    expect(tagsOf(out)).toEqual({ a: ['noiva', 'VIP'], b: ['noiva'], c: undefined });
    expect(out[2]).toBe(list[2]);
  });

  it('criar com o nome de uma que existe não tira de quem já tinha', () => {
    expect(tagsOf(applyTag([cl('a', 'Noiva'), cl('b')], undefined, 'NOIVA', ['b']))).toEqual({ a: ['Noiva'], b: ['Noiva'] });
  });

  it('renomeia, troca quem tem e aceita mudar só a letra maiúscula', () => {
    const list = [cl('a', 'noiva'), cl('b', 'noiva'), cl('c')];
    expect(tagsOf(applyTag(list, 'noiva', 'Noiva', ['a', 'c']))).toEqual({ a: ['Noiva'], b: undefined, c: ['Noiva'] });
  });

  it('renomear para uma que existe junta as duas', () => {
    expect(tagsOf(applyTag([cl('a', 'Noivas'), cl('b', 'Noiva'), cl('c', 'Noiva', 'Noivas')], 'Noivas', 'noiva', ['a', 'c']))).toEqual({
      a: ['Noiva'], b: ['Noiva'], c: ['Noiva'],
    });
  });

  it('apaga só a etiqueta', () => {
    expect(tagsOf(dropTag([cl('a', 'Noiva', 'VIP'), cl('b', 'VIP')], 'VIP'))).toEqual({ a: ['Noiva'], b: undefined });
  });
});
