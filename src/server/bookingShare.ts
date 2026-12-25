// Prévia do link de agendamento no WhatsApp, Instagram e Google: o nome, a frase e
// a capa da profissional no lugar do título do app. Roda no Cloudflare Pages
// (functions/agendar/[slug].ts). Sem React Native.
//
// Só acrescenta etiquetas no <head>: se algo falhar ou demorar, a página segue como
// é. Usa a chave pública do Supabase e a função booking_site (migração 0014).

import { DEFAULT_SUPABASE_KEY, DEFAULT_SUPABASE_URL } from '../lib/supabaseDefaults';

export interface ShareEnv {
  supabaseUrl?: string;
  supabaseKey?: string;
  fetch?: typeof fetch;
}

interface ShareSite {
  name: string;
  about: string | null;
  bio: string | null;
  cover_path: string | null;
  avatar_path: string | null;
}

const esc = (t: string) => t.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function shareTags(html: string, site: ShareSite, url: string, storage: string): string {
  const title = esc(site.name);
  const text = esc(site.about || site.bio?.replace(/\s+/g, ' ').slice(0, 160) || 'Veja os trabalhos e marque seu horário.');
  const path = site.cover_path || site.avatar_path;
  const image = path ? esc(`${storage}/${path}`) : '';
  const tags = [
    `<meta name="description" content="${text}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:title" content="${title}" />`,
    `<meta property="og:description" content="${text}" />`,
    `<meta property="og:url" content="${esc(url)}" />`,
    ...(image ? [`<meta property="og:image" content="${image}" />`, `<meta name="twitter:card" content="${site.cover_path ? 'summary_large_image' : 'summary'}" />`] : []),
  ].join('\n    ');
  // função no replace: "$&" no nome dela não pode virar comando
  return html.replace(/<meta name="description"[^>]*>\s*/, '').replace(/<title>[^<]*<\/title>/, () => `<title>${title}</title>`).replace('</head>', () => `  ${tags}\n  </head>`);
}

export async function handleBookingShare(req: Request, slug: string | undefined, next: () => Promise<Response>, env: ShareEnv = {}): Promise<Response> {
  if (req.method !== 'GET' || !slug || !/^[a-z0-9-]{3,40}$/i.test(slug)) return next();
  const base = (env.supabaseUrl && env.supabaseUrl !== 'off' ? env.supabaseUrl : DEFAULT_SUPABASE_URL).replace(/\/rest\/v1\/?$/, '').replace(/\/$/, '');
  const ask = (env.fetch ?? fetch)(`${base}/rest/v1/rpc/booking_site`, {
    method: 'POST',
    headers: { apikey: env.supabaseKey || DEFAULT_SUPABASE_KEY, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ p_slug: slug }),
    signal: AbortSignal.timeout(1500),
  })
    .then((r) => (r.ok ? (r.json() as Promise<ShareSite | null>) : null))
    .catch(() => null);
  const [page, site] = await Promise.all([next(), ask]);
  if (!site || page.status !== 200 || !page.headers.get('Content-Type')?.includes('text/html')) return page;

  const url = new URL(req.url);
  const headers = new Headers(page.headers);
  // o conteúdo mudou: o tamanho e a etiqueta do arquivo original não valem mais
  headers.delete('Content-Length');
  headers.delete('ETag');
  return new Response(shareTags(await page.text(), site, url.origin + url.pathname, `${base}/storage/v1/object/public/link-fotos`), { status: 200, headers });
}
