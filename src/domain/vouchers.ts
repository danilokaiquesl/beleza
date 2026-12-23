import { totalCents } from './booking';
import { fromISODate, toISODate } from './dates';
import { dueNow } from './outcome';
import type { Appointment, Cents, ISODate, Service, Transaction, Voucher, VoucherUse } from './types';

// Vale-mimo: o dinheiro entra no caixa no dia da venda, mas o serviço ainda é
// devido. Por isso o saldo dos vales aparece separado, como "vendido e a atender".

export const DEFAULT_VOUCHER_MONTHS = 6;

/** Sem 0/O, 1/I/L: o código é falado e digitado. */
const LETTERS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

export function newVoucherCode(taken: string[], random: () => number = Math.random): string {
  for (;;) {
    let c = 'MIMO-';
    for (let i = 0; i < 4; i++) c += LETTERS[Math.floor(random() * LETTERS.length)];
    if (!taken.includes(c)) return c;
  }
}

/** Aceita "7k2f", "mimo 7k2f" ou "MIMO-7K2F". */
export function normalizeCode(text: string): string {
  const s = text.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const tail = s.length > 4 && s.startsWith('MIMO') ? s.slice(4) : s;
  return `MIMO-${tail}`;
}

/** Mesmo dia, n meses depois (31/08 + 6 meses cai em 28 ou 29/02). */
export function plusMonths(date: ISODate, months: number): ISODate {
  const d = fromISODate(date);
  const day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + months);
  d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
  return toISODate(d);
}

export function voucherBalance(v: Voucher, uses: VoucherUse[]): Cents {
  if (v.status === 'cancelado') return 0;
  const used = uses.filter((u) => u.voucherId === v.id).reduce((s, u) => s + u.amountCents, 0);
  return Math.max(0, v.amountCents - used);
}

export type VoucherState = 'ativo' | 'usado' | 'vencido' | 'cancelado';

export function voucherState(v: Voucher, uses: VoucherUse[], today: ISODate): VoucherState {
  if (v.status === 'cancelado') return 'cancelado';
  if (voucherBalance(v, uses) === 0) return 'usado';
  return v.expiresAt < today ? 'vencido' : 'ativo';
}

/** O que ela já recebeu e ainda precisa atender (vales vencidos ficam de fora). */
export function vouchersToServe(vouchers: Voucher[], uses: VoucherUse[], today: ISODate): Cents {
  return vouchers.filter((v) => voucherState(v, uses, today) === 'ativo').reduce((s, v) => s + voucherBalance(v, uses), 0);
}

/**
 * Quanto o vale paga neste atendimento. Vale de serviço cobre o serviço mesmo
 * que o preço tenha subido depois da venda.
 */
export function voucherCover(v: Voucher, a: Appointment, services: Service[], txs: Transaction[], uses: VoucherUse[]): Cents {
  const due = dueNow(a, txs, uses);
  const balance = voucherBalance(v, uses);
  if (balance === 0) return 0;
  const untouched = balance === v.amountCents;
  const price = v.kind === 'servico' && untouched && v.serviceId && a.serviceIds.includes(v.serviceId)
    ? (services.find((s) => s.id === v.serviceId)?.priceCents ?? 0)
    : 0;
  return Math.min(due, Math.max(balance, Math.min(price, totalCents(a))));
}

export function voucherTitle(v: Pick<Voucher, 'kind' | 'serviceName'>): string {
  return v.kind === 'servico' ? (v.serviceName ?? 'Serviço') : 'Valor para gastar como quiser';
}

/** Código de vale escrito na observação do pedido (a página do presente preenche). */
export function codeInNotes(notes: string | undefined): string | undefined {
  return notes?.toUpperCase().match(/MIMO-[A-Z0-9]{4}/)?.[0];
}
