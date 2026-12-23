// Responde GET /agenda/<token>.ics com a agenda da dona em formato iCalendar.
// Roda no Cloudflare Pages (functions/agenda/[file].ts). Sem React Native.
//
// Só usa a chave pública do Supabase e a função calendar_feed (migração 0005),
// que devolve o mínimo para a agenda. Token errado ou link trocado: 404.

import { buildIcs, isFeedToken, type FeedData } from '../domain/ical';
import { DEFAULT_SUPABASE_KEY, DEFAULT_SUPABASE_URL } from '../lib/supabaseDefaults';

export interface FeedEnv {
  supabaseUrl?: string;
  supabaseKey?: string;
  fetch?: typeof fetch;
  now?: Date;
}

const TEXT = { 'Content-Type': 'text/plain; charset=utf-8', 'X-Robots-Tag': 'noindex' };

export async function handleAgendaFeed(req: Request, file: string | undefined, env: FeedEnv = {}): Promise<Response> {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return new Response('Método não permitido', { status: 405, headers: { ...TEXT, Allow: 'GET, HEAD' } });
  }
  const token = (file ?? '').replace(/\.ics$/i, '').toLowerCase();
  if (!isFeedToken(token)) return new Response('Agenda não encontrada', { status: 404, headers: TEXT });

  const url = env.supabaseUrl && env.supabaseUrl !== 'off' ? env.supabaseUrl : DEFAULT_SUPABASE_URL;
  const base = url.replace(/\/rest\/v1\/?$/, '').replace(/\/$/, '');
  const key = env.supabaseKey || DEFAULT_SUPABASE_KEY;
  const doFetch = env.fetch ?? fetch;

  let data: FeedData | null;
  try {
    const r = await doFetch(`${base}/rest/v1/rpc/calendar_feed`, {
      method: 'POST',
      headers: { apikey: key, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ p_token: token }),
    });
    if (!r.ok) throw new Error(`Supabase ${r.status}`);
    data = (await r.json()) as FeedData | null;
  } catch {
    // 503 faz o Google tentar de novo depois, sem apagar os eventos
    return new Response('Agenda indisponível agora', { status: 503, headers: { ...TEXT, 'Retry-After': '600' } });
  }
  if (!data) return new Response('Agenda não encontrada', { status: 404, headers: TEXT });

  const site = new URL(req.url).origin;
  const body = buildIcs(data, { now: env.now, site });
  return new Response(req.method === 'HEAD' ? null : body, {
    status: 200,
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': 'inline; filename="me-mimei.ics"',
      'Cache-Control': 'private, max-age=300',
      'X-Robots-Tag': 'noindex',
      'Referrer-Policy': 'no-referrer',
    },
  });
}
