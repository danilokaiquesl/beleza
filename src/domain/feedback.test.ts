import { describe, expect, it } from 'vitest';

import { canSend, deviceName, replyMessage, sendError } from './feedback';

describe('feedback', () => {
  it('só envia com algo escrito', () => {
    expect(canSend('  a ')).toBe(false);
    expect(canSend('Amei')).toBe(true);
  });

  it('resume o aparelho sem identificar', () => {
    const webkit = 'AppleWebKit/605.1.15 (KHTML, like Gecko)';
    expect(deviceName(`Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) ${webkit} Version/18.0 Mobile/15E148 Safari/604.1`)).toBe('iPhone · Safari');
    expect(deviceName('Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36')).toBe('Android · Chrome');
    expect(deviceName('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36 Edg/140.0.0.0')).toBe('Windows · Edge');
    const mac = `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) ${webkit} Version/18.0 Safari/605.1.15`;
    expect(deviceName(mac)).toBe('Mac · Safari');
    expect(deviceName(mac, 5)).toBe('iPad · Safari');
    expect(deviceName('')).toBe('Outro aparelho');
  });

  it('explica o limite do dia, e o resto trata como falta de internet', () => {
    expect(sendError('muitos_envios')).toContain('amanhã');
    expect(sendError('Failed to fetch')).toContain('internet');
    expect(sendError(undefined)).toContain('internet');
  });

  it('a resposta chama pelo primeiro nome e corta recado longo', () => {
    expect(replyMessage({ owner_name: 'Lia Souza', message: 'Amei' })).toBe('Oi, Lia! Aqui é do Me Mimei. Recebi o seu recado: “Amei”\n\n');
    expect(replyMessage({ owner_name: null, message: 'x'.repeat(200) })).toBe(`Oi! Aqui é do Me Mimei. Recebi o seu recado: “${'x'.repeat(140)}…”\n\n`);
  });
});
