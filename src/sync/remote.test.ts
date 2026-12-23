import { describe, expect, it } from 'vitest';

import { pushChanges } from './remote';

// Banco ainda sem a migração 0008: gravar em uma tabela nova responde 404 com o
// corpo vazio. O que é do banco antigo precisa continuar sendo salvo.
function fakeDb(missing: string[]) {
  const saved: string[] = [];
  const answer = (table: string) =>
    missing.includes(table) ? { error: {}, status: 404 } : (saved.push(table), { error: null, status: 201 });
  return {
    saved,
    from: (table: string) => ({ upsert: async () => answer(table), delete: () => ({ in: async () => answer(table) }) }),
  };
}

describe('pushChanges sem a migração 0008', () => {
  const next = { clients: { c1: { id: 'c1' } }, gift_vouchers: { v1: { id: 'v1' } }, blocks: { b1: { id: 'b1' } } };

  it('pula a tabela que falta e salva o resto', async () => {
    const db = fakeDb(['gift_vouchers']);
    const missing = await pushChanges(db as never, {}, next as never);
    expect([...missing]).toEqual(['gift_vouchers']);
    expect(db.saved.sort()).toEqual(['blocks', 'clients']);
  });

  it('apagar também tolera a falta', async () => {
    const db = fakeDb(['gift_vouchers']);
    const missing = await pushChanges(db as never, next as never, {});
    expect([...missing]).toEqual(['gift_vouchers']);
  });

  it('tabela antiga sumida continua sendo erro', async () => {
    await expect(pushChanges(fakeDb(['clients']) as never, {}, next as never)).rejects.toBeDefined();
  });
});
