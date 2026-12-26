import { daysBetween } from './dates';
import { percentOf } from './money';
import type { Appointment, Cents, ISODate, Service, Settings } from './types';

export function sumServices(services: Service[]): { priceCents: Cents; durationMin: number } {
  return services.reduce(
    (acc, s) => ({ priceCents: acc.priceCents + s.priceCents, durationMin: acc.durationMin + s.durationMin }),
    { priceCents: 0, durationMin: 0 },
  );
}

export function totalCents(a: Pick<Appointment, 'servicesCents' | 'travelFeeCents' | 'discountCents'>): Cents {
  return Math.max(0, a.servicesCents + a.travelFeeCents - a.discountCents);
}

/** Sinal sugerido: % do total (o sinal é opcional e descontado no final). */
export function suggestedDeposit(total: Cents, settings: Pick<Settings, 'depositPercent'>): Cents {
  return percentOf(total, settings.depositPercent);
}

/** Quanto falta a cliente pagar no fim do atendimento. */
export function amountDue(a: Appointment): Cents {
  const paidDeposit = a.depositStatus === 'pago' ? a.depositCents : 0;
  return Math.max(0, totalCents(a) - paidDeposit);
}

/** Quem desmarcou: a profissional ou a cliente. */
export type CancelledBy = 'dona' | 'cliente';

/**
 * Ao desmarcar: se foi a profissional, o sinal pago sempre volta. Se foi a
 * cliente e ela avisou com a antecedência combinada (48h), o sinal pago é
 * devolvido; senão fica retido.
 */
export function depositOnCancel(
  a: Appointment,
  cancelDate: ISODate,
  cancelMin: number,
  settings: Pick<Settings, 'refundNoticeHours'>,
  by: CancelledBy = 'cliente',
): 'devolvido' | 'retido' | null {
  if (a.depositStatus !== 'pago') return null;
  if (by === 'dona') return 'devolvido';
  const hoursBefore = (daysBetween(cancelDate, a.date) * 1440 + a.startMin - cancelMin) / 60;
  return hoursBefore >= settings.refundNoticeHours ? 'devolvido' : 'retido';
}

/** Atraso de chegada em minutos (0 se chegou no horário ou antes). */
export function lateness(a: Appointment): number {
  if (a.arrivedAtMin == null) return 0;
  return Math.max(0, a.arrivedAtMin - a.startMin);
}

/** Limites do que ela pode combinar em Ajustes > Sinal e cancelamento. */
export const depositPercentOk = (n: number) => Number.isInteger(n) && n >= 1 && n <= 100;
/** 0 = devolve sempre que desmarcar antes do horário; no máximo, 7 dias. */
export const refundNoticeOk = (n: number) => Number.isInteger(n) && n >= 0 && n <= 168;

/** O prazo no meio de uma frase: "Desmarcando com 48h de antecedência, …". */
export function noticeText(hours: number): string {
  return hours > 0 ? `com ${hours}h de antecedência` : 'até a hora marcada';
}
