import { hhmm, longDay } from './dates';
import { totalCents } from './booking';
import { brl } from './money';
import type { Appointment, Client, ReplyKind, Service, Settings } from './types';

// Modelos das mensagens que ela manda pelo WhatsApp. Ficam nos Ajustes
// (tela Mensagens). Sem modelo próprio, vale o texto padrão abaixo.

export type MessageKind = ReplyKind | 'confirm' | 'aftercare';

export const DEFAULT_MESSAGES: Record<MessageKind, string> = {
  accepted: 'Oi, {nome}! Seu horário está confirmado: {servicos}, {data}, às {hora}. Te espero!\n\nPara ver, trocar ou desmarcar: {link}',
  declined: 'Oi, {nome}! Vi seu pedido para {data}, às {hora}, mas não consigo atender nesse horário. O sinal de {sinal} vai ser devolvido.\n\nQuer escolher outro? {agendar}',
  cancelled: 'Oi, {nome}! Precisei desmarcar seu horário de {data}, às {hora}. Desculpa pelo transtorno! O sinal de {sinal} vai ser devolvido.\n\nVamos achar outro dia? {agendar}',
  moved: 'Oi, {nome}! Seu horário mudou: agora é {data}, às {hora}.\n\nSe não der para você, troque por aqui: {link}',
  reminder: 'Oi, {nome}! Passando para lembrar do seu horário: {servicos}, {data}, às {hora}. Até lá!\n\nSe precisar trocar: {link}',
  confirm: 'Oi, {nome}! Seu horário de {servicos} é {data}, às {hora}. Posso confirmar?\n\nSe preferir, confirme ou troque por aqui: {link}',
  aftercare: 'Obrigada pela visita, {nome}! Cuidados:\n{cuidados}',
};

/** O texto que ela salvou para esta mensagem, se houver. */
function ownTemplate(settings: Settings, kind: MessageKind): string | undefined {
  if (kind === 'confirm') return settings.msgConfirm;
  if (kind === 'aftercare') return settings.msgAftercare;
  return settings.messages?.[kind];
}

/** O que muda nos Ajustes ao salvar um texto. O padrão não é guardado. */
export function saveTemplate(settings: Settings, kind: MessageKind, text: string): Partial<Settings> {
  const own = text === DEFAULT_MESSAGES[kind] ? undefined : text;
  if (kind === 'confirm') return { msgConfirm: own };
  if (kind === 'aftercare') return { msgAftercare: own };
  const { [kind]: _, ...rest } = settings.messages ?? {};
  const messages = own?.trim() ? { ...rest, [kind]: own } : rest;
  return { messages: Object.keys(messages).length ? messages : undefined };
}

/** Campos que ela pode pôr no texto, entre chaves. */
export const MESSAGE_VARS: { key: string; label: string; only?: MessageKind[] }[] = [
  { key: 'nome', label: 'Primeiro nome' },
  { key: 'data', label: 'Dia' },
  { key: 'hora', label: 'Hora' },
  { key: 'servicos', label: 'Serviços' },
  { key: 'valor', label: 'Valor' },
  { key: 'local', label: 'Local' },
  { key: 'espaco', label: 'Nome do espaço' },
  { key: 'link', label: 'Link do horário', only: ['accepted', 'moved', 'reminder', 'confirm'] },
  { key: 'sinal', label: 'Valor do sinal', only: ['declined', 'cancelled'] },
  { key: 'agendar', label: 'Link para marcar', only: ['declined', 'cancelled'] },
  { key: 'cuidados', label: 'Cuidados pós', only: ['aftercare'] },
];

/** O modelo em uso: o dela, ou o padrão se estiver vazio. */
export function messageTemplate(settings: Settings, kind: MessageKind): string {
  const own = ownTemplate(settings, kind);
  return own && own.trim() ? own : DEFAULT_MESSAGES[kind];
}

export function isCustom(settings: Settings, kind: MessageKind): boolean {
  const own = ownTemplate(settings, kind);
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
    sinal: brl(a.depositCents),
  };
}

export interface MessageLinks {
  /** página da cliente para este horário; sem ela, a linha do {link} sai do texto */
  link?: string;
  /** link de agendamento; sem ele, a linha do {agendar} sai do texto */
  agendar?: string;
}

/** Tira as frases que usam o campo, sem mexer no resto da linha. */
function dropSentences(text: string, key: string): string {
  return text
    .split('\n')
    .map((l) => (usesVar(l, key) ? (l.match(/.*?(?:[.!?]+(?=\s|$)\s*|$)/g) ?? []).filter((f) => !usesVar(f, key)).join('').trimEnd() : l))
    .join('\n');
}

export function buildMessage(
  kind: MessageKind,
  a: Appointment,
  client: Pick<Client, 'name'>,
  services: Service[],
  settings: Settings,
  { link, agendar }: MessageLinks = {},
): string {
  let template = messageTemplate(settings, kind);
  const dropLines = (key: string) => template.split('\n').filter((l) => !usesVar(l, key)).join('\n');
  if (!link) template = dropLines('link');
  if (!agendar) template = dropLines('agendar');
  // só fala do sinal quando ela pagou
  if (a.depositStatus !== 'pago') template = dropSentences(template, 'sinal');
  return fillTemplate(template, { ...messageValues(a, client, services, settings), link: link ?? '', agendar: agendar ?? '' }).trim();
}
