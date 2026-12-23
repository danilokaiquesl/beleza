// Monta o arquivo .ics (iCalendar, RFC 5545) que o Google Agenda assina.
// Puro, sem React Native: roda no app, nos testes e na função do site (Cloudflare).

export interface FeedEvent {
  id: string;
  /** ISO com fuso, vindo do banco */
  start: string;
  end: string;
  status: 'agendado' | 'confirmado' | 'chegou' | 'concluido';
  place: 'salao' | 'domicilio';
  travel_min: number;
  location: string | null;
  /** primeiro nome, ou null quando a dona escolheu esconder */
  client: string | null;
  services: string | null;
}

export interface FeedData {
  name: string;
  timezone: string;
  events: FeedEvent[];
}

/** Token do link: 64 letras/números hexadecimais. */
export function isFeedToken(t: string): boolean {
  return /^[a-f0-9]{64}$/.test(t);
}

/** Link que o Google Agenda assina. */
export function feedUrl(site: string, token: string): string {
  return `${site.replace(/\/$/, '')}/agenda/${token}.ics`;
}

/** Abre o Google Agenda já com a tela de "adicionar esta agenda". */
export function googleSubscribeUrl(feed: string): string {
  return `https://calendar.google.com/calendar/render?cid=${encodeURIComponent(feed.replace(/^https?:/, 'webcal:'))}`;
}

/** webcal:// abre a Agenda do iPhone/Mac (e o Outlook) para assinar. */
export function webcalUrl(feed: string): string {
  return feed.replace(/^https?:/, 'webcal:');
}

function escapeText(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1');
}

/** Linhas de no máximo 75 bytes, continuadas com espaço (RFC 5545 3.1). */
function fold(line: string): string {
  const enc = new TextEncoder();
  if (enc.encode(line).length <= 75) return line;
  const parts: string[] = [];
  let cur = '';
  let curBytes = 0;
  for (const ch of line) {
    const b = enc.encode(ch).length;
    const limit = parts.length === 0 ? 75 : 74; // a continuação começa com um espaço
    if (curBytes + b > limit) {
      parts.push(cur);
      cur = '';
      curBytes = 0;
    }
    cur += ch;
    curBytes += b;
  }
  parts.push(cur);
  return parts.join('\r\n ');
}

function utc(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) throw new Error(`data inválida: ${iso}`);
  return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

const STATUS_TEXT: Record<FeedEvent['status'], string> = {
  agendado: 'Aguardando confirmação',
  confirmado: 'Confirmado',
  chegou: 'Em atendimento',
  concluido: 'Concluído',
};

export function eventTitle(e: FeedEvent): string {
  const what = e.services?.trim() || 'Atendimento';
  const who = e.client?.trim() || 'Cliente';
  const home = e.place === 'domicilio' ? ' (domicílio)' : '';
  const pending = e.status === 'agendado' ? '? ' : '';
  return `${pending}${what} · ${who}${home}`;
}

export function eventDescription(e: FeedEvent, appUrl?: string): string {
  const lines = [STATUS_TEXT[e.status] ?? e.status];
  if (e.place === 'domicilio') {
    lines.push(e.travel_min > 0 ? `Domicílio · ${e.travel_min} min de ida e ${e.travel_min} de volta` : 'Domicílio');
  }
  if (appUrl) lines.push(`Detalhes no Me Mimei: ${appUrl}`);
  return lines.join('\n');
}

export function buildIcs(data: FeedData, opts: { now?: Date; site?: string } = {}): string {
  const stamp = utc((opts.now ?? new Date()).toISOString());
  const site = opts.site?.replace(/\/$/, '');
  const out = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Me Mimei//Agenda//PT-BR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeText(`Me Mimei · ${data.name}`)}`,
    `X-WR-TIMEZONE:${data.timezone}`,
    // pedido de atualização (o Google decide sozinho; a Apple respeita)
    'REFRESH-INTERVAL;VALUE=DURATION:PT1H',
    'X-PUBLISHED-TTL:PT1H',
  ];
  for (const e of data.events) {
    const appUrl = site ? `${site}/atendimento/${e.id}` : undefined;
    out.push(
      'BEGIN:VEVENT',
      `UID:${e.id}@mimo`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${utc(e.start)}`,
      `DTEND:${utc(e.end)}`,
      `SUMMARY:${escapeText(eventTitle(e))}`,
      `DESCRIPTION:${escapeText(eventDescription(e, appUrl))}`,
      ...(e.location ? [`LOCATION:${escapeText(e.location)}`] : []),
      ...(appUrl ? [`URL:${appUrl}`] : []),
      `STATUS:${e.status === 'agendado' ? 'TENTATIVE' : 'CONFIRMED'}`,
      'TRANSP:OPAQUE',
      'END:VEVENT',
    );
  }
  out.push('END:VCALENDAR');
  return out.map(fold).join('\r\n') + '\r\n';
}
