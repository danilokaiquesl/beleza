import { totalCents } from './booking';
import { formatDateBR, monthKey } from './dates';
import { brl, percentOf } from './money';
import type { Appointment, Cents, Coupon, CouponUse, ISODate } from './types';

// Cupom de desconto. O desconto vale para os serviços (nunca para o
// deslocamento) e entra no discountCents do atendimento; o CouponUse guarda de
// qual cupom ele veio. As mesmas contas estão no banco (migração 0015), que é
// quem decide quando a cliente usa o código pelo link.

/** Como o código é guardado e comparado: "volta-10" vira "VOLTA10". */
export function normalizeCoupon(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 20);
}

export const isValidCouponCode = (code: string) => /^[A-Z0-9]{3,20}$/.test(code);

/** Quanto o cupom tira deste valor de serviços. */
export function couponDiscount(c: Pick<Coupon, 'kind' | 'percent' | 'amountCents'>, servicesCents: Cents): Cents {
  const off = c.kind === 'percentual' ? percentOf(servicesCents, c.percent ?? 0) : (c.amountCents ?? 0);
  return Math.max(0, Math.min(servicesCents, off));
}

/** "10% de desconto" ou "R$ 15,00 de desconto". */
export function couponLabel(c: Pick<Coupon, 'kind' | 'percent' | 'amountCents'>): string {
  return `${c.kind === 'percentual' ? `${c.percent}%` : brl(c.amountCents ?? 0)} de desconto`;
}

/** Usos que valem: horário desmarcado ou falta devolve o cupom. */
export function countedUses(couponId: string, uses: CouponUse[], appts: Appointment[]): { use: CouponUse; appt: Appointment }[] {
  return uses
    .filter((u) => u.couponId === couponId)
    .flatMap((use) => {
      const appt = appts.find((a) => a.id === use.appointmentId);
      return appt && appt.status !== 'desmarcado' && appt.status !== 'faltou' ? [{ use, appt }] : [];
    });
}

export type CouponState = 'ativo' | 'pausado' | 'vencido' | 'esgotado';

export function couponState(c: Coupon, uses: CouponUse[], appts: Appointment[], today: ISODate): CouponState {
  if (!c.active) return 'pausado';
  if (c.expiresAt && c.expiresAt < today) return 'vencido';
  if (c.maxUses != null && countedUses(c.id, uses, appts).length >= c.maxUses) return 'esgotado';
  return 'ativo';
}

/** Por que o cupom não valeria para esta cliente, ou null. Quem decide é a dona. */
export function couponProblem(c: Coupon, clientId: string, uses: CouponUse[], appts: Appointment[], today: ISODate, exceptAppt?: string): string | null {
  const state = couponState(c, uses, appts, today);
  if (state === 'pausado') return 'Esse cupom está pausado.';
  if (state === 'vencido') return 'A validade desse cupom já passou.';
  if (state === 'esgotado') return 'Esse cupom já chegou no limite de usos.';
  if (c.oncePerClient && countedUses(c.id, uses, appts).some((x) => x.appt.clientId === clientId)) return 'Ela já usou esse cupom.';
  const visited = appts.some((a) => a.clientId === clientId && a.id !== exceptAppt && a.status !== 'desmarcado' && a.status !== 'faltou');
  if (c.firstVisit && visited) return 'Esse cupom é só para a primeira visita.';
  return null;
}

/** As condições em uma linha, para ela e para a cliente. */
export function couponRules(c: Pick<Coupon, 'expiresAt' | 'firstVisit' | 'oncePerClient'>): string {
  const parts = [
    c.firstVisit ? 'só na primeira visita' : c.oncePerClient ? 'uma vez por cliente' : '',
    c.expiresAt ? `até ${formatDateBR(c.expiresAt)}` : '',
  ].filter(Boolean);
  const text = parts.join(', ');
  return text ? text[0].toUpperCase() + text.slice(1) : 'Sem validade';
}

/** Mensagem para divulgar. Com o link, a cliente já chega com o cupom aplicado. */
export function couponMessage(c: Coupon, businessName: string, url?: string): string {
  const rules = couponRules(c);
  const cond = rules === 'Sem validade' ? '' : ` (${rules[0].toLowerCase()}${rules.slice(1)})`;
  const how = url ? `Marque por aqui, que o desconto já entra: ${url}` : 'É só me falar o código na hora de marcar.';
  return `Oi! Tem cupom no ${businessName}: ${c.code}, com ${couponLabel(c)}${cond}. ${how}`;
}

/** O cupom que vai na mensagem de "quem chamar hoje", se valer para esta cliente. */
export function winBackCoupon(clientId: string, coupons: Coupon[], uses: CouponUse[], appts: Appointment[], today: ISODate): Coupon | undefined {
  return coupons.find((c) => c.winBack && !couponProblem(c, clientId, uses, appts, today));
}

export interface CouponResult {
  /** horários marcados com o cupom, já atendidos ou não */
  uses: number;
  /** só dos concluídos */
  done: number;
  discountCents: Cents;
  /** quanto valeram os atendimentos concluídos, já com o desconto */
  broughtCents: Cents;
}

export function couponResult(couponId: string, uses: CouponUse[], appts: Appointment[]): CouponResult {
  const all = countedUses(couponId, uses, appts);
  const done = all.filter((x) => x.appt.status === 'concluido');
  return {
    uses: all.length,
    done: done.length,
    discountCents: done.reduce((s, x) => s + x.use.amountCents, 0),
    broughtCents: done.reduce((s, x) => s + totalCents(x.appt), 0),
  };
}

/** Descontos de cupom nos atendimentos concluídos do mês. */
export function couponMonth(month: string, coupons: Coupon[], uses: CouponUse[], appts: Appointment[]): { done: number; discountCents: Cents } {
  const list = coupons
    .flatMap((c) => countedUses(c.id, uses, appts))
    .filter((x) => x.appt.status === 'concluido' && monthKey(x.appt.date) === month);
  return { done: list.length, discountCents: list.reduce((s, x) => s + x.use.amountCents, 0) };
}

/** Já existe outro cupom valendo com esse código? */
export function codeTaken(code: string, coupons: Coupon[], exceptId?: string): boolean {
  return coupons.some((c) => c.code === code && c.active && c.id !== exceptId);
}
