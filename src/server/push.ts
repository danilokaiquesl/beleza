// Responde POST /push: o banco chama quando a cliente faz algo (trigger da migração
// 0019) e o site manda a notificação para os aparelhos da dona.
// Roda no Cloudflare Pages (functions/push.ts). Sem React Native.
//
// O banco só manda um código que vale uma vez; o resto vem pela função take_push.
// Quem chamar sem um código certo não recebe nem envia nada.

import { CONTACT_EMAIL } from '../domain/legal';
import { pushText, type NoticeInfo } from '../domain/notices';
import { DEFAULT_SUPABASE_KEY, DEFAULT_SUPABASE_URL } from '../lib/supabaseDefaults';
import { encryptPush, isPushService, vapidHeader, type PushDevice } from './webPush';

export interface PushEnv {
  supabaseUrl?: string;
  supabaseKey?: string;
  fetch?: typeof fetch;
}

interface PushJob {
  public_key: string;
  private_key: string;
  notice: NoticeInfo;
  devices: PushDevice[];
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const reply = (status: number, body: object = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });

export async function handlePush(req: Request, env: PushEnv = {}): Promise<Response> {
  if (req.method !== 'POST') return reply(405);
  const input = (await req.json().catch(() => null)) as { token?: unknown } | null;
  const token = input?.token;
  if (typeof token !== 'string' || !UUID.test(token)) return reply(400);

  const url = env.supabaseUrl && env.supabaseUrl !== 'off' ? env.supabaseUrl : DEFAULT_SUPABASE_URL;
  const base = url.replace(/\/rest\/v1\/?$/, '').replace(/\/$/, '');
  const key = env.supabaseKey || DEFAULT_SUPABASE_KEY;
  const doFetch = env.fetch ?? fetch;
  const rpc = (name: string, args: object) =>
    doFetch(`${base}/rest/v1/rpc/${name}`, {
      method: 'POST',
      headers: { apikey: key, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(args),
    });

  let job: PushJob | null;
  try {
    const r = await rpc('take_push', { p_token: token });
    if (!r.ok) throw new Error(`Supabase ${r.status}`);
    job = (await r.json()) as PushJob | null;
  } catch {
    return reply(503);
  }
  if (!job) return reply(404);

  const { notice, devices } = job;
  const keys = { publicKey: job.public_key, privateKey: job.private_key };
  const text = JSON.stringify(pushText(notice));
  const sent = await Promise.all(
    devices.filter((d) => isPushService(d.endpoint)).map(async (d) => {
      try {
        const r = await doFetch(d.endpoint, {
          method: 'POST',
          headers: {
            Authorization: await vapidHeader(d.endpoint, keys, `mailto:${CONTACT_EMAIL}`),
            'Content-Encoding': 'aes128gcm',
            'Content-Type': 'application/octet-stream',
            TTL: '86400', // celular desligado: tenta por um dia
            Urgency: 'high',
          },
          body: await encryptPush(text, d),
        });
        // o aparelho desligou os avisos ou desinstalou: sai da lista
        if (r.status === 404 || r.status === 410) await rpc('drop_push', { p_endpoint: d.endpoint });
        return r.ok;
      } catch {
        return false; // um aparelho com problema não atrapalha os outros
      }
    }),
  );
  return reply(200, { sent: sent.filter(Boolean).length });
}
