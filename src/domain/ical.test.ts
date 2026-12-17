import { describe, expect, it } from 'vitest';

import { handleAgendaFeed } from '../server/agendaFeed';
import { buildIcs, eventTitle, feedUrl, googleSubscribeUrl, isFeedToken, webcalUrl, type FeedData, type FeedEvent } from './ical';

const TOKEN = 'a'.repeat(64);

const ev = (p: Partial<FeedEvent> = {}): FeedEvent => ({
  id: '11111111-1111-4111-8111-111111111111',
  start: '2026-12-20T14:00:00+00:00', // 11h em São Paulo
  end: '2026-12-20T15:30:00+00:00',
  status: 'confirmado',
  place: 'salao',
  travel_min: 0,
  location: 'Rua das Flores, 10',
  client: 'Ana',
  services: 'Maquiagem social + Design de sobrancelha',
  ...p,
});

const data = (events: FeedEvent[]): FeedData => ({ name: 'Mih Makeups', timezone: 'America/Sao_Paulo', events });
const NOW = new Date('2026-12-17T12:00:00Z');

describe('arquivo .ics', () => {
  it('monta um evento por atendimento, em UTC e com CRLF', () => {
    const ics = buildIcs(data([ev()]), { now: NOW, site: 'https://mimo-beleza.netlify.app/' });
    expect(ics.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true);
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
    expect(ics.split('\r\n').every((l) => new TextEncoder().encode(l).length <= 75)).toBe(true);
    const unfolded = ics.replace(/\r\n /g, '');
    expect(unfolded).toContain('UID:11111111-1111-4111-8111-111111111111@mimo');
    expect(unfolded).toContain('DTSTART:20261220T140000Z');
    expect(unfolded).toContain('DTEND:20261220T153000Z');
    expect(unfolded).toContain('DTSTAMP:20261217T120000Z');
    expect(unfolded).toContain('SUMMARY:Maquiagem social + Design de sobrancelha · Ana');
    expect(unfolded).toContain('LOCATION:Rua das Flores\\, 10');
    expect(unfolded).toContain('URL:https://mimo-beleza.netlify.app/atendimento/11111111-1111-4111-8111-111111111111');
    expect(unfolded).toContain('X-WR-CALNAME:Mimo · Mih Makeups');
    expect(unfolded).toContain('STATUS:CONFIRMED');
  });

  it('marca o que falta confirmar e o domicílio', () => {
    const e = ev({ status: 'agendado', place: 'domicilio', travel_min: 30, location: 'Av. Brasil, 200; ap 3 · Centro' });
    expect(eventTitle(e)).toBe('? Maquiagem social + Design de sobrancelha · Ana (domicílio)');
    const ics = buildIcs(data([e]), { now: NOW }).replace(/\r\n /g, '');
    expect(ics).toContain('STATUS:TENTATIVE');
    expect(ics).toContain('LOCATION:Av. Brasil\\, 200\\; ap 3 · Centro');
    expect(ics).toContain('DESCRIPTION:Aguardando confirmação\\nDomicílio · 30 min de ida e 30 de volta');
  });

  it('esconde o nome quando a dona prefere', () => {
    expect(eventTitle(ev({ client: null, services: null }))).toBe('Atendimento · Cliente');
  });

  it('agenda vazia ainda é um arquivo válido', () => {
    const ics = buildIcs(data([]), { now: NOW });
    expect(ics).not.toContain('BEGIN:VEVENT');
    expect(ics).toContain('END:VCALENDAR');
  });

  it('links de assinatura', () => {
    const url = feedUrl('https://mimo-beleza.netlify.app/', TOKEN);
    expect(url).toBe(`https://mimo-beleza.netlify.app/agenda/${TOKEN}.ics`);
    expect(webcalUrl(url)).toBe(`webcal://mimo-beleza.netlify.app/agenda/${TOKEN}.ics`);
    expect(googleSubscribeUrl(url)).toBe(
      `https://calendar.google.com/calendar/render?cid=${encodeURIComponent(`webcal://mimo-beleza.netlify.app/agenda/${TOKEN}.ics`)}`,
    );
    expect(isFeedToken(TOKEN)).toBe(true);
    expect(isFeedToken('abc')).toBe(false);
    expect(isFeedToken('A'.repeat(64))).toBe(false);
  });
});

describe('endereço /agenda/<token>.ics', () => {
  const req = (method = 'GET') => new Request(`https://mimo-beleza.netlify.app/agenda/${TOKEN}.ics`, { method });
  const fakeFetch = (status: number, body: unknown) => {
    const calls: { url: string; init?: RequestInit }[] = [];
    const f = (async (url: string, init?: RequestInit) => {
      calls.push({ url, init });
      return new Response(JSON.stringify(body), { status });
    }) as unknown as typeof fetch;
    return { f, calls };
  };

  it('chama calendar_feed com a chave pública e devolve text/calendar', async () => {
    const { f, calls } = fakeFetch(200, data([ev()]));
    const r = await handleAgendaFeed(req(), `${TOKEN}.ics`, { fetch: f, now: NOW, supabaseUrl: 'https://x.supabase.co/', supabaseKey: 'pub' });
    expect(r.status).toBe(200);
    expect(r.headers.get('content-type')).toContain('text/calendar');
    expect(await r.text()).toContain('BEGIN:VEVENT');
    expect(calls[0].url).toBe('https://x.supabase.co/rest/v1/rpc/calendar_feed');
    expect((calls[0].init?.headers as Record<string, string>).apikey).toBe('pub');
    expect(JSON.parse(String(calls[0].init?.body))).toEqual({ p_token: TOKEN });
  });

  it('token inválido nem chega no banco', async () => {
    const { f, calls } = fakeFetch(200, null);
    const r = await handleAgendaFeed(req(), 'qualquer-coisa', { fetch: f });
    expect(r.status).toBe(404);
    expect(calls).toHaveLength(0);
  });

  it('link trocado (banco devolve null) dá 404', async () => {
    const { f } = fakeFetch(200, null);
    expect((await handleAgendaFeed(req(), `${TOKEN}.ics`, { fetch: f })).status).toBe(404);
  });

  it('banco fora do ar dá 503, para o Google tentar de novo sem apagar nada', async () => {
    const { f } = fakeFetch(500, { message: 'erro' });
    expect((await handleAgendaFeed(req(), `${TOKEN}.ics`, { fetch: f })).status).toBe(503);
  });

  it('só aceita GET e HEAD', async () => {
    const { f } = fakeFetch(200, data([]));
    expect((await handleAgendaFeed(req('POST'), `${TOKEN}.ics`, { fetch: f })).status).toBe(405);
    const head = await handleAgendaFeed(req('HEAD'), `${TOKEN}.ics`, { fetch: f });
    expect(head.status).toBe(200);
  });
});
