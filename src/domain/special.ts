import { hhmm, longDay, parseDateBR, weekday } from './dates';
import { DAY_NAMES, parseTime } from './hours';
import { occupied } from './slots';
import type { Appointment, Block, ISODate, Place, Service, Settings } from './types';

// Pedido de horário especial: a cliente sugere pelo link um dia e uma hora que
// a agenda não oferece. Não ocupa horário; a dona combina pelo WhatsApp e só
// então marca (tabela special_requests, migração 0010).

export interface SpecialRequest {
  id: string;
  client_name: string;
  phone: string;
  service_ids: string[];
  date: ISODate;
  start_min: number;
  place: Place;
  address: string | null;
  notes: string | null;
  status: 'aberto' | 'marcado' | 'recusado';
  created_at: string;
}

/** Dia digitado para a frente. Sem ano, vale o próximo que ainda vem. */
export function readFutureDay(text: string, today: ISODate): ISODate | undefined {
  const t = text.trim().replace(/^(\d{1,2}[/.-]\d{1,2}[/.-])(\d{2})$/, '$120$2');
  const year = Number(today.slice(0, 4));
  const d = parseDateBR(t, year);
  return d && d < today && /^\d{1,2}[/.-]\d{1,2}$/.test(t) ? parseDateBR(t, year + 1) : d;
}

/** Hora de início digitada (00:00 a 23:59). */
export function readStart(text: string): number | null {
  const m = parseTime(text);
  return m == null || m >= 1440 ? null : m;
}

export function isPast(date: ISODate, startMin: number, today: ISODate, now: number): boolean {
  return date < today || (date === today && startMin <= now);
}

/** O que esse horário atropela na agenda dela. Vazio = está livre no expediente. */
export function slotWarnings(q: {
  date: ISODate;
  startMin: number;
  durationMin: number;
  place: Place;
  travelMin: number;
  settings: Pick<Settings, 'hours' | 'overtimeMin'>;
  appointments: Appointment[];
  blocks: Block[];
  name: (clientId: string) => string;
}): string[] {
  const out: string[] = [];
  const need = occupied(q);
  const hits = (start: number, end: number) => need.start < end && start < need.end;
  const h = q.settings.hours[weekday(q.date)];
  if (!h) out.push(`Dia fechado na sua agenda (${DAY_NAMES[weekday(q.date)].toLowerCase()}).`);
  else {
    const lastEnd = h.closeMin + (q.settings.overtimeMin ?? 0);
    if (q.startMin < h.openMin || q.startMin >= h.closeMin || q.startMin + q.durationMin > lastEnd) {
      out.push(`Fora do seu expediente, que é das ${hhmm(h.openMin)} às ${hhmm(h.closeMin)}.`);
    }
    if (h.lunchStartMin != null && h.lunchEndMin != null && hits(h.lunchStartMin, h.lunchEndMin)) {
      out.push(`Pega o seu almoço, das ${hhmm(h.lunchStartMin)} às ${hhmm(h.lunchEndMin)}.`);
    }
  }
  for (const a of q.appointments) {
    if (a.date !== q.date || a.status === 'desmarcado' || a.status === 'faltou') continue;
    const o = occupied(a);
    if (hits(o.start, o.end)) out.push(`Bate com ${q.name(a.clientId)}, às ${hhmm(a.startMin)}.`);
  }
  for (const b of q.blocks) {
    if (b.date === q.date && hits(b.startMin, b.endMin)) {
      out.push(`Você bloqueou das ${hhmm(b.startMin)} às ${hhmm(b.endMin)}${b.reason ? ` (${b.reason})` : ''}.`);
    }
  }
  return out;
}

const firstName = (n: string) => n.trim().split(/\s+/)[0] ?? '';

export function requestServices(r: Pick<SpecialRequest, 'service_ids'>, services: Pick<Service, 'id' | 'name'>[]): string {
  return r.service_ids.map((id) => services.find((s) => s.id === id)?.name ?? 'Serviço').join(' + ');
}

type When = Pick<SpecialRequest, 'date' | 'start_min'>;
const when = (r: When) => `${longDay(r.date)}, às ${hhmm(r.start_min)}`;

/** A dona abre a conversa para combinar. */
export function talkMessage(r: SpecialRequest, services: Service[], s: Pick<Settings, 'ownerName' | 'businessName'>): string {
  const who = s.ownerName ? `Aqui é ${firstName(s.ownerName)}, do ${s.businessName}` : `Aqui é do ${s.businessName}`;
  return `Oi, ${firstName(r.client_name)}! ${who}. Recebi seu pedido de ${requestServices(r, services)} para ${when(r)}. Vamos combinar?`;
}

/** A dona avisa que não consegue. */
export function declineMessage(r: SpecialRequest): string {
  return `Oi, ${firstName(r.client_name)}! Sobre o seu pedido para ${when(r)}: infelizmente não consigo atender nesse horário. Quer ver outro dia?`;
}

/** A cliente chama a dona logo depois de pedir. */
export function clientMessage(owner: string, serviceNames: string, r: When): string {
  return `Oi, ${firstName(owner)}! Pedi pelo seu link um horário especial: ${serviceNames}, ${when(r)}. Podemos combinar?`;
}
