import { clientStats } from './clients';
import { addDays, daysBetween } from './dates';
import type { Appointment, Cents, Client, ISODate, Service } from './types';

// Retorno: quando cada cliente deve voltar, serviço por serviço, e quem chamar hoje.

/** Prazo sugerido por categoria. null = não chamar: depende de data, como festa. */
const SUGGESTED: Record<Service['category'], number | null> = {
  sobrancelha: 20,
  unhas: 20,
  cilios: 20,
  depilacao: 20,
  spa: 30,
  cabelo: 45,
  maquiagem: null,
  curso: null,
  outro: 30,
};

export const RETURN_OPTIONS = [15, 20, 30, 45, 60, 90];
export const MAX_RETURN_DAYS = 730;

/** Depois de chamada, a cliente fica fora do Hoje por estes dias. */
export const CALL_PAUSE_DAYS = 15;
/** Chamada tantas vezes sem voltar, fica só em Sumidas. */
export const MAX_CALLS = 2;
/** Quem acabou de vir por outro serviço não é chamada nestes dias. */
const JUST_CAME_DAYS = 7;
/** Duas visitas muito juntas não viram ritmo. */
const MIN_RHYTHM_DAYS = 7;

/** Em quantos dias chamar de volta: o que ela escolheu ou a sugestão da categoria. */
export function returnDays(s: Pick<Service, 'returnDays' | 'category'>): number | null {
  return s.returnDays === undefined ? SUGGESTED[s.category] : s.returnDays;
}

export interface Return {
  service: Service;
  last: ISODate;
  days: number;
  /** true = ritmo da cliente neste serviço; false = prazo do serviço */
  own: boolean;
  due: ISODate;
}

/** Quando a cliente deve voltar em cada serviço que já fez, do mais atrasado ao mais distante. */
export function clientReturns(clientId: string, appts: Appointment[], services: Service[]): Return[] {
  const done = appts.filter((a) => a.clientId === clientId && a.status === 'concluido');
  const lastOf = (match: (s: Service) => boolean): ISODate | undefined => {
    const ids = new Set(services.filter(match).map((s) => s.id));
    return done.filter((a) => a.serviceIds.some((id) => ids.has(id))).reduce<ISODate | undefined>((max, a) => (!max || a.date > max ? a.date : max), undefined);
  };
  const out: Return[] = [];
  for (const service of services) {
    const base = returnDays(service);
    if (!base) continue;
    const dates = [...new Set(done.filter((a) => a.serviceIds.includes(service.id)).map((a) => a.date))].sort();
    const last = dates.at(-1);
    if (!last) continue;
    // fez henna e depois só o design: a sobrancelha está em dia, vale o mais recente
    if (service.category !== 'outro' && lastOf((s) => s.category === service.category)! > last) continue;
    const own = dates.length > 1;
    const days = own ? Math.max(MIN_RHYTHM_DAYS, Math.round(daysBetween(dates[0], last) / (dates.length - 1))) : base;
    out.push({ service, last, days, own, due: addDays(last, days) });
  }
  return out.sort((a, b) => a.due.localeCompare(b.due));
}

/** A chamada que ainda vale: quando a cliente é atendida, a conta recomeça. */
export function openCall(client: Pick<Client, 'id' | 'called'>, appts: Appointment[]): Client['called'] {
  const c = client.called;
  if (!c) return undefined;
  return appts.some((a) => a.clientId === client.id && a.status === 'concluido' && a.date >= c.date) ? undefined : c;
}

/** A marca depois de chamar hoje. Tocar de novo no mesmo dia não conta duas vezes. */
export function nextCall(client: Pick<Client, 'id' | 'called'>, appts: Appointment[], day: ISODate): NonNullable<Client['called']> {
  const c = openCall(client, appts);
  if (!c) return { date: day, times: 1 };
  return { date: day, times: c.date === day ? c.times : c.times + 1 };
}

export interface LateClient {
  client: Client;
  /** serviços vencidos feitos no mesmo dia, o mais atrasado primeiro */
  items: Return[];
  daysSince: number;
  ltvCents: Cents;
  /** há quantos dias foi chamada, se ainda não voltou */
  calledAgo?: number;
  times: number;
}

/** Clientes ativas que passaram da hora de voltar e não têm horário marcado (o filtro Sumidas). */
export function lateClients(clients: Client[], appts: Appointment[], services: Service[], day: ISODate): LateClient[] {
  const byClient = new Map<string, Appointment[]>();
  for (const a of appts) {
    const list = byClient.get(a.clientId);
    if (list) list.push(a);
    else byClient.set(a.clientId, [a]);
  }
  const recent = addDays(day, -JUST_CAME_DAYS);
  const out: LateClient[] = [];
  for (const client of clients) {
    const mine = byClient.get(client.id);
    if (!client.active || !mine) continue;
    // marcada, na cadeira, ou veio há pouco e a dona ainda não disse como foi
    if (mine.some((a) => (a.status === 'agendado' || a.status === 'confirmado' || a.status === 'chegou') && a.date > recent)) continue;
    const late = clientReturns(client.id, mine, services).filter((r) => r.due <= day);
    if (!late.length) continue;
    const items = late.filter((r) => r.last === late[0].last);
    const stats = clientStats(client.id, mine, day);
    if (stats.lastVisit! > late[0].last && stats.lastVisit! > recent) continue;
    const call = openCall(client, mine);
    out.push({
      client,
      items,
      daysSince: daysBetween(late[0].last, day),
      ltvCents: stats.ltvCents,
      ...(call && { calledAgo: Math.max(0, daysBetween(call.date, day)) }),
      times: call?.times ?? 0,
    });
  }
  return out.sort((a, b) => b.ltvCents - a.ltvCents || b.daysSince - a.daysSince);
}

/**
 * "Quem chamar hoje", as que mais gastam primeiro. Quem foi chamada hoje continua
 * na lista, marcada; depois some por uns dias.
 */
export function whoToCall(clients: Client[], appts: Appointment[], services: Service[], day: ISODate, limit = 5): LateClient[] {
  // quem recusou promoções pelo link não é chamada (LGPD)
  return lateClients(clients.filter((c) => !c.consentAt || c.marketingOptIn), appts, services, day)
    .filter((c) => c.calledAgo === undefined || c.calledAgo === 0 || (c.calledAgo >= CALL_PAUSE_DAYS && c.times < MAX_CALLS))
    .slice(0, limit);
}

export function returnNames(items: Return[]): string {
  return items.map((r) => r.service.name).join(' + ');
}
