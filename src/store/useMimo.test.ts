import { randomUUID } from 'node:crypto';

import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('expo-crypto', () => ({ randomUUID }));
vi.mock('@react-native-async-storage/async-storage', () => {
  const m = new Map<string, string>();
  return {
    default: {
      getItem: async (k: string) => m.get(k) ?? null,
      setItem: async (k: string, v: string) => void m.set(k, v),
      removeItem: async (k: string) => void m.delete(k),
    },
  };
});

const { useMimo } = await import('./useMimo');

function bookHenna() {
  const s = useMimo.getState();
  const svc = s.services.find((x) => x.name === 'Design + henna')!;
  s.saveClient({ id: randomUUID(), name: 'Ana', phone: '1', createdAt: '2026-12-01', active: true });
  const client = useMimo.getState().clients[0];
  return s.book({
    clientId: client.id, serviceIds: [svc.id], date: '2026-12-17', startMin: 600, durationMin: 45, place: 'salao',
    travelMin: 0, servicesCents: 4500, travelFeeCents: 0, discountCents: 0, depositCents: 0, depositStatus: 'sem_sinal',
  });
}
const henna = () => useMimo.getState().stock.find((i) => i.name.startsWith('Henna'))!;

describe('estoque no app', () => {
  beforeEach(() => useMimo.getState().resetDemo());

  it('finalizar dá baixa e registra o movimento', () => {
    const a = bookHenna();
    useMimo.getState().finish(a.id, 'pix');
    expect(henna().qty).toBe(1.9);
    expect(useMimo.getState().stockMoves).toEqual([
      expect.objectContaining({ kind: 'baixa', itemId: henna().id, qty: -0.1, appointmentId: a.id }),
    ]);
  });

  it('com a baixa automática desligada não mexe no estoque', () => {
    useMimo.getState().updateSettings({ autoStock: false });
    const a = bookHenna();
    useMimo.getState().finish(a.id, 'pix');
    expect(henna().qty).toBe(2);
    expect(useMimo.getState().stockMoves).toEqual([]);
  });

  it('compra soma, troca o preço e lança no Financeiro; ajuste guarda o motivo', () => {
    const id = henna().id;
    useMimo.getState().buyStock({ itemId: id, qty: 4, cents: 8000, toFinance: true });
    expect(henna()).toMatchObject({ qty: 6, packQty: 4, packPriceCents: 8000 });
    expect(useMimo.getState().transactions[0]).toMatchObject({ kind: 'saida', category: 'material', amountCents: 8000 });

    useMimo.getState().adjustStock(id, -10, 'Vencido');
    expect(henna().qty).toBe(0);
    expect(useMimo.getState().stockMoves.at(-1)).toMatchObject({ kind: 'ajuste', qty: -6, reason: 'Vencido' });
  });

  it('excluir material inativa e tira dos serviços', () => {
    const id = henna().id;
    useMimo.getState().archiveStockItem(id);
    expect(henna().active).toBe(false);
    expect(useMimo.getState().services.some((s) => s.materials.some((m) => m.itemId === id))).toBe(false);
  });
});
