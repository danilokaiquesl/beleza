import type { Cents, Service, StockItem, StockMove } from './types';

// Estoque: cada material tem quanto veio na embalagem e quanto custou. Daí sai
// o custo por uso, e os serviços dizem quanto de cada material gastam.

/** Unidades sugeridas (ela pode escrever outra). */
export const UNIT_SUGGESTIONS = ['doses', 'usos', 'folhas', 'pares', 'un', 'ml', 'g'];

/** Motivos sugeridos para o ajuste manual. */
export const ADJUST_REASONS = ['Perda ou quebra', 'Vencido', 'Contagem', 'Uso pessoal'];

const round3 = (n: number) => Math.round(n * 1000) / 1000;

/** Custo de 1 unidade do material, em centavos (com fração). */
export function unitCost(item: Pick<StockItem, 'packQty' | 'packPriceCents'>): number {
  return item.packQty > 0 ? item.packPriceCents / item.packQty : 0;
}

/** Quanto de cada material os serviços gastam juntos. */
export function materialsFor(services: Service[], serviceIds: string[]): Map<string, number> {
  const uses = new Map<string, number>();
  for (const sid of serviceIds) {
    const svc = services.find((x) => x.id === sid);
    for (const m of svc?.materials ?? []) uses.set(m.itemId, round3((uses.get(m.itemId) ?? 0) + m.qtyPerUse));
  }
  return uses;
}

/** Custo de material de um serviço (ou de vários somados). */
export function materialCost(services: Service[], serviceIds: string[], stock: StockItem[]): Cents {
  let c = 0;
  for (const [itemId, qty] of materialsFor(services, serviceIds)) {
    const it = stock.find((x) => x.id === itemId);
    if (it) c += unitCost(it) * qty;
  }
  return Math.round(c);
}

/** Soma uma quantidade ao item (negativa tira), sem ficar abaixo de zero. */
export function addQty(item: StockItem, delta: number): StockItem {
  return { ...item, qty: Math.max(0, round3(item.qty + delta)) };
}

export function isLow(item: StockItem): boolean {
  return item.qty <= item.minQty;
}

/** Quanto vale o que está na prateleira (pelo preço da última compra). */
export function stockValue(items: StockItem[]): Cents {
  return Math.round(items.reduce((s, i) => s + unitCost(i) * i.qty, 0));
}

/** Número legível: 0,5 · 12 · 1,25 */
export function fmtQty(n: number): string {
  return String(round3(n)).replace('.', ',');
}

/** "−1 dose" / "+20 doses": só para a lista de movimentos. */
export function fmtDelta(m: Pick<StockMove, 'qty'>, unit: string): string {
  return `${m.qty > 0 ? '+' : '−'}${fmtQty(Math.abs(m.qty))} ${unit}`;
}

/** Lê "2", "0,5", "1.5". Devolve null se não for número. */
export function parseQty(text: string): number | null {
  const t = text.trim().replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(t)) return null;
  return Number(t);
}
