import { describe, expect, it } from 'vitest';

import { handleBookingShare } from './bookingShare';

const HTML = '<html><head><title>Me Mimei</title><meta name="description" content="app"></head><body></body></html>';
const next = async () => new Response(HTML, { headers: { 'Content-Type': 'text/html; charset=utf-8', ETag: '"a"' } });
const site = { name: 'Studio "Lia" $& <b>', about: null, bio: 'Maquiagem\nde festa', cover_path: 'id/capa-1.jpg', avatar_path: null };
const run = (answer: () => Promise<Response>, slug = 'studio-lia', method = 'GET') =>
  handleBookingShare(new Request(`https://x.dev/agendar/${slug}?marcar=1`, { method }), slug, next, { supabaseUrl: 'https://db.co', fetch: answer as typeof fetch });

describe('prévia do link', () => {
  it('põe nome, texto e capa, sem deixar o nome virar código', async () => {
    const r = await run(async () => Response.json(site));
    const html = await r.text();
    expect(html).toContain('<title>Studio &#34;Lia&#34; $&#38; &#60;b&#62;</title>');
    expect(html.match(/name="description"/g)).toHaveLength(1);
    expect(html).toContain('og:description" content="Maquiagem de festa"');
    expect(html).toContain('og:image" content="https://db.co/storage/v1/object/public/link-fotos/id/capa-1.jpg"');
    expect(html).toContain('og:url" content="https://x.dev/agendar/studio-lia"');
    expect(r.headers.get('ETag')).toBeNull();
  });

  it('sem site, com erro ou sem banco, a página segue igual', async () => {
    expect(await (await run(async () => Response.json(null))).text()).toBe(HTML);
    expect(await (await run(async () => new Response('', { status: 404 }))).text()).toBe(HTML);
    expect(await (await run(() => Promise.reject(new Error('caiu')))).text()).toBe(HTML);
  });
});
