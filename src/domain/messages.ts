import { hhmm, longDay } from './dates';
import { totalCents } from './booking';
import { brl } from './money';
import type { Appointment, Client, Service, Settings } from './types';

// Modelos das mensagens que ela manda pelo WhatsApp. Ficam nos Ajustes
// (tela Mensagens). Sem modelo próprio, vale o texto padrão abaixo.

export type MessageKind = 'confirm' | 'aftercare';

export const DEFAULT_MESSAGES: Record<MessageKind, string> = {
  confirm: 'Oi, {nome}! Seu horário de {servicos} é {data}, às {hora}. Posso confirmar?\n\nSe preferir, confirme ou troque por aqui: {link}',
  aftercare: 'Obrigada pela visita, {nome}! Cuidados:\n{cuidados}',
};

export const MESSAGE_FIELD: Record<MessageKind, 'msgConfirm' | 'msgAftercare'> = {
  confirm: 'msgConfirm',
  aftercare: 'msgAftercare',
};

/** Campos que ela pode pôr no texto, entre chaves. */
export const MESSAGE_VARS: { key: string; label: string; only?: MessageKind }[] = [
  { key: 'nome', label: 'Primeiro nome' },
  { key: 'data', label: 'Dia' },
  { key: 'hora', label: 'Hora' },
  { key: 'servicos', label: 'Serviços' },
  { key: 'valor', label: 'Valor' },
  { key: 'local', label: 'Local' },
  { key: 'espaco', label: 'Nome do espaço' },
  { key: 'link', label: 'Link para confirmar', only: 'confirm' },
  { key: 'cuidados', label: 'Cuidados pós', only: 'aftercare' },
];

/** O modelo em uso: o dela, ou o padrão se estiver vazio. */
export function messageTemplate(settings: Settings, kind: MessageKind): string {
  const own = settings[MESSAGE_FIELD[kind]];
  return own && own.trim() ? own : DEFAULT_MESSAGES[kind];
}

export function isCustom(settings: Settings, kind: MessageKind): boolean {
  const own = settings[MESSAGE_FIELD[kind]];
  return !!own && own.trim() !== '' && own !== DEFAULT_MESSAGES[kind];
}

const norm = (k: string) => k.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Troca {campo} pelo valor. Aceita acento e maiúscula ({Serviços}); campo desconhecido fica como está. */
export function fillTemplate(template: string, values: Record<string, string>): string {
  return template.replace(/\{([^{}\n]{1,30})\}/g, (whole, key: string) => {
    const v = values[norm(key.trim())];
    return v === undefined ? whole : v;
  });
}

export function usesVar(template: string, key: string): boolean {
  return [...template.matchAll(/\{([^{}\n]{1,30})\}/g)].some((m) => norm(m[1].trim()) === key);
}

export function aftercareTips(a: Appointment, services: Service[]): string {
  return services
    .filter((x) => a.serviceIds.includes(x.id) && x.aftercare)
    .map((x) => `• ${x.name}: ${x.aftercare}`)
    .join('\n');
}

export function messageValues(a: Appointment, client: Pick<Client, 'name'>, services: Service[], settings: Settings): Record<string, string> {
  const names = a.serviceIds.map((id) => services.find((s) => s.id === id)?.name ?? 'Serviço').join(' + ');
  return {
    nome: client.name.trim().split(/\s+/)[0] ?? '',
    data: longDay(a.date),
    hora: hhmm(a.startMin),
    servicos: names,
    valor: brl(totalCents(a)),
    local: a.place === 'domicilio' ? `a domicílio${a.address ? ` (${a.address})` : ''}` : `no ${settings.businessName}`,
    espaco: settings.businessName,
    cuidados: aftercareTips(a, services),
  };
}

export function buildMessage(
  kind: MessageKind,
  a: Appointment,
  client: Pick<Client, 'name'>,
  services: Service[],
  settings: Settings,
  /** página da cliente para este horário; sem ela, a linha do {link} sai do texto */
  link?: string,
): string {
  let template = messageTemplate(settings, kind);
  if (!link) template = template.split('\n').filter((l) => !usesVar(l, 'link')).join('\n');
  return fillTemplate(template, { ...messageValues(a, client, services, settings), link: link ?? '' }).trim();
}
