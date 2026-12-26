import { dayMonth, hhmm, longDay } from './dates';
import type { ISODate } from './types';

// Avisos do que a cliente fez sozinha: na lista, no toque dentro do app e na
// notificação do celular (que o site monta em src/server/push.ts).

export type NoticeKind = 'pedido' | 'confirmou' | 'remarcou' | 'desmarcou' | 'especial' | 'pagou';

export interface NoticeInfo {
  id: string;
  appointment_id: string | null;
  kind: NoticeKind;
  /** pedido de horário especial (migração 0010) */
  special_request_id?: string | null;
  client_name: string;
  date: ISODate;
  start_min: number;
  old_date: ISODate | null;
  old_start_min: number | null;
}

export function noticeTitle(n: NoticeInfo): string {
  const who = n.client_name.split(' ')[0] || 'Cliente';
  return {
    pedido: `${who} pediu um horário`,
    confirmou: `${who} confirmou`,
    remarcou: `${who} trocou o horário`,
    desmarcou: `${who} desmarcou`,
    especial: `${who} sugeriu um horário especial`,
    pagou: `${who} avisou que pagou o sinal`,
  }[n.kind];
}

export function noticeText(n: NoticeInfo): string {
  const when = `${dayMonth(n.date)} às ${hhmm(n.start_min)}`;
  if (n.kind === 'remarcou' && n.old_date && n.old_start_min != null) {
    return `Era ${dayMonth(n.old_date)} às ${hhmm(n.old_start_min)}, agora é ${when}`;
  }
  return when;
}

/** Tela que o aviso abre. */
export function noticePath(n: NoticeInfo): `/${string}` | null {
  if (n.appointment_id) return `/atendimento/${n.appointment_id}`;
  return n.special_request_id ? `/pedido/${n.special_request_id}` : null;
}

export interface PushText {
  title: string;
  body: string;
  url: string;
  tag: string;
}

/** O que aparece na tela bloqueada: só primeiro nome, dia e hora, porque outra pessoa pode ver. */
export function pushText(n: NoticeInfo): PushText {
  const day = longDay(n.date);
  const body =
    n.kind === 'pagou'
      ? 'Confira o Pix no seu banco'
      : n.kind === 'remarcou'
        ? noticeText(n)
        : `${day[0].toUpperCase()}${day.slice(1)}, às ${hhmm(n.start_min)}`;
  return { title: noticeTitle(n), body, url: noticePath(n) ?? '/avisos', tag: n.id };
}
