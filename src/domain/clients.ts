import { daysBetween } from './dates';
import { totalCents } from './booking';
import type { Appointment, Cents, Client, ISODate } from './types';

export interface ClientStats {
  visits: number;
  ltvCents: Cents; // quanto a cliente já gastou (atendimentos concluídos)
  ticketCents: Cents;
  firstVisit?: ISODate;
  lastVisit?: ISODate;
  avgIntervalDays?: number; // intervalo médio entre visitas
  noShows: number;
  next?: Appointment;
}

export function clientStats(clientId: string, appts: Appointment[], todayISO: ISODate): ClientStats {
  const mine = appts.filter((a) => a.clientId === clientId);
  const done = mine
    .filter((a) => a.status === 'concluido')
    .sort((a, b) => (a.date + a.startMin).localeCompare(b.date + b.startMin));
  const ltv = done.reduce((s, a) => s + totalCents(a), 0);
  let avg: number | undefined;
  if (done.length >= 2) {
    avg = daysBetween(done[0].date, done[done.length - 1].date) / (done.length - 1);
  }
  const next = mine
    .filter((a) => (a.status === 'agendado' || a.status === 'confirmado') && a.date >= todayISO)
    .sort((a, b) => a.date.localeCompare(b.date) || a.startMin - b.startMin)[0];
  return {
    visits: done.length,
    ltvCents: ltv,
    ticketCents: done.length ? Math.round(ltv / done.length) : 0,
    firstVisit: done[0]?.date,
    lastVisit: done[done.length - 1]?.date,
    avgIntervalDays: avg,
    noShows: mine.filter((a) => a.status === 'faltou').length,
    next,
  };
}

export interface CallSuggestion {
  client: Client;
  stats: ClientStats;
  daysSince: number;
  reason: string;
}

/** Retorno padrão quando a cliente só veio uma vez (sobrancelha ~ a cada 3-4 semanas). */
export const DEFAULT_RETURN_DAYS = 30;

/**
 * "Quem chamar hoje": clientes ativas, sem horário marcado, que já passaram do
 * seu ritmo normal de volta. Ordena por valor (LTV) para priorizar as melhores.
 */
export function whoToCall(clients: Client[], appts: Appointment[], todayISO: ISODate, limit = 5): CallSuggestion[] {
  const out: CallSuggestion[] = [];
  for (const c of clients) {
    if (!c.active) continue;
    const st = clientStats(c.id, appts, todayISO);
    if (!st.lastVisit || st.next) continue;
    const since = daysBetween(st.lastVisit, todayISO);
    const rhythm = st.avgIntervalDays ? Math.max(14, Math.round(st.avgIntervalDays)) : DEFAULT_RETURN_DAYS;
    if (since < rhythm) continue;
    out.push({
      client: c,
      stats: st,
      daysSince: since,
      reason: st.avgIntervalDays
        ? `costuma voltar a cada ${rhythm} dias, já faz ${since}`
        : `veio uma vez, há ${since} dias`,
    });
  }
  return out.sort((a, b) => b.stats.ltvCents - a.stats.ltvCents || b.daysSince - a.daysSince).slice(0, limit);
}

/** Mensagem de reconquista pronta para ela tocar e enviar no WhatsApp. */
export function winBackMessage(client: Client, businessName: string, offer?: { code: string; label: string }): string {
  const first = client.name.split(' ')[0];
  const coupon = offer ? ` Pra te ver de novo, separei o cupom ${offer.code}, com ${offer.label}, pra você 💕` : '';
  return `Oi, ${first}! Aqui é do ${businessName}. Tô com saudade de te ver por aqui!${coupon} Quer que eu veja um horário pra você essa semana?`;
}

/** Sem telefone: abre o WhatsApp para ela escolher a conversa. */
export function whatsappShare(text: string): string {
  return `https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`;
}

export function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** Número com o país na frente. Sem o +, até 11 dígitos é do Brasil. */
export function whatsappDigits(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  return digits.length <= 11 && !phone.trim().startsWith('+') ? `55${digits}` : digits;
}

export function whatsappLink(phone: string, text: string): string {
  const withCountry = whatsappDigits(phone);
  // o wa.me redireciona e estraga os emojis no caminho; este endereço abre direto
  return `https://api.whatsapp.com/send?phone=${withCountry}&text=${encodeURIComponent(text)}`;
}
