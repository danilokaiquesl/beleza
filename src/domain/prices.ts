import { couponDiscount } from './coupons';
import { brl } from './money';
import type { Appointment, AppointmentPrice, Cents, Coupon, CouponUse, ID, Service } from './types';

// Preço "a partir de": o serviço guarda o mínimo, e cada atendimento guarda o
// valor final que ela combinou. Acima do mínimo é preço do serviço; abaixo, a
// diferença entra como desconto. O sinal é sempre sobre o mínimo.

export const MAX_ABOUT = 160;

/** Valor final de cada serviço "a partir de", pelo id do serviço. */
export type Finals = Record<ID, Cents>;

/** "R$ 140,00" ou "a partir de R$ 140,00". */
export function fromBrl(cents: Cents, from?: boolean): string {
  return from ? `a partir de ${brl(cents)}` : brl(cents);
}

export const someFrom = (services: Pick<Service, 'priceFrom'>[]) => services.some((s) => s.priceFrom);

/** Os serviços "a partir de" que entram num horário novo. */
export function pricesOf(services: Service[]): AppointmentPrice[] {
  return services
    .filter((s) => s.priceFrom)
    .map((s) => ({ serviceId: s.id, minCents: s.priceCents }));
}

/** Horário em aberto em que falta combinar algum valor final. */
export function awaitsPrice(a: Pick<Appointment, 'prices' | 'status'>): boolean {
  return (a.status === 'agendado' || a.status === 'confirmado' || a.status === 'chegou') && !!a.prices?.some((p) => p.finalCents == null);
}

/** O preço do serviço neste atendimento (abaixo do mínimo, a diferença é desconto). */
export function priceIn(a: Pick<Appointment, 'prices'>, s: Pick<Service, 'id' | 'priceCents'>): Cents {
  const p = a.prices?.find((x) => x.serviceId === s.id);
  return p ? Math.max(p.minCents, p.finalCents ?? 0) : s.priceCents;
}

/** Quanto do desconto vem de valor final abaixo do mínimo. */
export function belowMin(a: Pick<Appointment, 'prices'>): Cents {
  return (a.prices ?? []).reduce((n, p) => n + Math.max(0, p.minCents - (p.finalCents ?? p.minCents)), 0);
}

const aboveMin = (prices: AppointmentPrice[]) => prices.reduce((n, p) => n + Math.max(0, (p.finalCents ?? p.minCents) - p.minCents), 0);

/** Preço e desconto de um horário novo. `servicesCents` é a soma da tabela, com os mínimos. */
export function priceWith(servicesCents: Cents, list: AppointmentPrice[], finals: Finals): Pick<Appointment, 'servicesCents' | 'discountCents' | 'prices'> {
  const prices = list.map((p) => (finals[p.serviceId] === undefined ? p : { ...p, finalCents: finals[p.serviceId] }));
  return { servicesCents: servicesCents + aboveMin(prices), discountCents: belowMin({ prices }), ...(prices.length && { prices }) };
}

/** O mínimo de quem ainda não tem valor final: terminar sem mexer cobra isso. */
export function missingFinals(a: Pick<Appointment, 'prices'>): Finals {
  return Object.fromEntries((a.prices ?? []).filter((p) => p.finalCents == null).map((p) => [p.serviceId, p.minCents]));
}

/**
 * O atendimento com estes valores finais. O cupom em porcentagem acompanha o valor
 * novo; `couponCents` é o desconto dele depois da conta.
 */
export function withFinals(a: Appointment, finals: Finals, use?: Pick<CouponUse, 'amountCents'>, coupon?: Coupon): { appt: Appointment; couponCents: Cents } {
  const before = use?.amountCents ?? 0;
  if (!a.prices?.length) return { appt: a, couponCents: before };
  const prices = a.prices.map((p) => (finals[p.serviceId] === undefined ? p : { ...p, finalCents: finals[p.serviceId] }));
  const servicesCents = a.servicesCents + aboveMin(prices) - aboveMin(a.prices);
  const charged = servicesCents - belowMin({ prices });
  const changed = charged !== a.servicesCents - belowMin(a);
  const couponCents = use && coupon && changed ? couponDiscount(coupon, charged) : before;
  const discountCents = a.discountCents - belowMin(a) + belowMin({ prices }) + couponCents - before;
  return { appt: { ...a, prices, servicesCents, discountCents }, couponCents };
}
