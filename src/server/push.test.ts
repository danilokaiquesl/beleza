import { describe, expect, it } from 'vitest';

import { handlePush } from './push';
import { encryptPush, isPushService, toB64url, vapidHeader } from './webPush';

// Exemplo do apêndice A da RFC 8291.
const DEVICE = {
  endpoint: 'https://fcm.googleapis.com/fcm/send/abc',
  p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',
  auth: 'BTBZMqHH6r4Tts7J_aSIgg',
};
const KEYS = {
  publicKey: 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8',
  privateKey: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw',
};
const TOKEN = '11111111-2222-4333-8444-555555555555';
const JOB = {
  public_key: KEYS.publicKey,
  private_key: KEYS.privateKey,
  notice: { id: 'n', kind: 'pedido', client_name: 'Carla', date: '2026-12-28', start_min: 600, old_date: null, old_start_min: null, appointment_id: 'a', special_request_id: null },
  devices: [DEVICE, { ...DEVICE, endpoint: 'https://web.push.apple.com/velho' }, { ...DEVICE, endpoint: 'https://outro.site/x' }],
};

const post = (body: unknown) => new Request('https://x.dev/push', { method: 'POST', body: JSON.stringify(body) });

describe('envio do aviso', () => {
  it('cifra igual ao exemplo da norma', async () => {
    const out = await encryptPush('When I grow up, I want to be a watermelon', DEVICE, { keys: KEYS, salt: 'DGv6ra1nlYgDCS1FRnbzlw' });
    expect(toB64url(out)).toBe(
      'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN',
    );
  });

  it('assina para o serviço certo, por menos de um dia', async () => {
    const h = await vapidHeader(DEVICE.endpoint, KEYS, 'mailto:a@b.c', 0);
    const claims = JSON.parse(atob(h.split('.')[1]));
    expect(claims).toEqual({ aud: 'https://fcm.googleapis.com', exp: 43200, sub: 'mailto:a@b.c' });
    expect(h.endsWith(`, k=${KEYS.publicKey}`)).toBe(true);
  });

  it('só fala com os serviços de aviso dos navegadores', () => {
    expect(['https://fcm.googleapis.com/x', 'https://updates.push.services.mozilla.com/x', 'https://web.push.apple.com/x'].every(isPushService)).toBe(true);
    expect(['http://fcm.googleapis.com/x', 'https://fcm.googleapis.com.mau.com/x', 'https://localhost/x', 'nada'].some(isPushService)).toBe(false);
  });

  it('manda a cada aparelho e esquece o que não existe mais', async () => {
    const calls: { url: string; body: unknown }[] = [];
    const fake = (async (url: string, init: RequestInit) => {
      calls.push({ url, body: init.body });
      if (url.endsWith('take_push')) return Response.json(JOB);
      return new Response(null, { status: url.includes('velho') ? 410 : 201 });
    }) as unknown as typeof fetch;
    const r = await handlePush(post({ token: TOKEN }), { fetch: fake });
    expect(await r.json()).toEqual({ sent: 1 });
    expect(calls.some((c) => c.url.includes('outro.site'))).toBe(false);
    expect(calls.filter((c) => c.url.endsWith('drop_push')).map((c) => c.body)).toEqual([JSON.stringify({ p_endpoint: 'https://web.push.apple.com/velho' })]);
  });

  it('sem código certo, não consulta nem envia nada', async () => {
    let n = 0;
    const fake = (async () => (n++, Response.json(null))) as unknown as typeof fetch;
    expect((await handlePush(post({ token: 'x' }), { fetch: fake })).status).toBe(400);
    expect(n).toBe(0);
    expect((await handlePush(post({ token: TOKEN }), { fetch: fake })).status).toBe(404);
    expect(n).toBe(1);
  });
});
