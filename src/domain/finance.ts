import { monthKey } from './dates';
import type { Cents, FixedCost, StockItem, Transaction } from './types';

export interface MonthSummary {
  inCents: Cents;
  outCents: Cents;
  profitCents: Cents;
  byCategory: { category: string; kind: Transaction['kind']; cents: Cents }[];
}

export function monthSummary(txs: Transaction[], month: string): MonthSummary {
  const list = txs.filter((t) => monthKey(t.date) === month);
  const cat = new Map<string, { category: string; kind: Transaction['kind']; cents: Cents }>();
  let inC = 0;
  let outC = 0;
  for (const t of list) {
    if (t.kind === 'entrada') inC += t.amountCents;
    else outC += t.amountCents;
    const key = `${t.kind}:${t.category}`;
    const cur = cat.get(key) ?? { category: t.category, kind: t.kind, cents: 0 };
    cur.cents += t.amountCents;
    cat.set(key, cur);
  }
  return {
    inCents: inC,
    outCents: outC,
    profitCents: inC - outC,
    byCategory: [...cat.values()].sort((a, b) => b.cents - a.cents),
  };
}

export function fixedCostsTotal(costs: FixedCost[]): Cents {
  return costs.reduce((s, c) => s + c.amountCents, 0);
}

/** Custo fixo deste mês que ainda não tem saída lançada com o mesmo nome. */
export function unpaidFixedCosts(costs: FixedCost[], txs: Transaction[], month: string): FixedCost[] {
  const paid = new Set(
    txs
      .filter((t) => t.kind === 'saida' && t.category === 'custo fixo' && monthKey(t.date) === month)
      .map((t) => t.description),
  );
  return costs.filter((c) => !paid.has(c.name));
}

/** Custo de material por uso: preço da embalagem ÷ quantidade × quanto usa. */
export function costPerUse(item: StockItem, qtyPerUse: number): Cents {
  if (item.packQty <= 0) return 0;
  return Math.round((item.packPriceCents / item.packQty) * qtyPerUse);
}
