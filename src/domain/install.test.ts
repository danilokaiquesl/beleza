import { describe, expect, it } from 'vitest';

import { installWay, shouldInvite } from './install';

const IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)';
const UA = {
  safari: `${IOS} Version/18.5 Mobile/15E148 Safari/604.1`,
  chromeIos: `${IOS} CriOS/140.0.0.0 Mobile/15E148 Safari/604.1`,
  instaIos: `${IOS} Mobile/15E148 Instagram 390.0.0.0`,
  webviewIos: `${IOS} Mobile/15E148`,
  chrome: 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36',
  samsung: 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/28.0 Chrome/130.0.0.0 Mobile Safari/537.36',
  webview: 'Mozilla/5.0 (Linux; Android 15; SM-A156M; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/140.0.0.0 Mobile Safari/537.36',
};
const at = (phone: 'iphone' | 'android' | 'outro', ua: string, more = {}) => installWay({ phone, ua, standalone: false, canPrompt: false, ...more });

describe('instalar na tela inicial', () => {
  it('já aberto pelo ícone ou no computador: nada a oferecer', () => {
    expect(at('iphone', UA.safari, { standalone: true })).toBeNull();
    expect(at('android', UA.chrome, { standalone: true, canPrompt: true })).toBeNull();
    expect(at('outro', 'Windows', { canPrompt: true })).toBeNull();
    expect(shouldInvite(null, UA.safari)).toBe(false);
  });

  it('Android com a oferta do navegador: um botão', () => {
    expect(at('android', UA.chrome, { canPrompt: true })).toBe('botao');
    expect(shouldInvite('botao', UA.chrome)).toBe(true);
  });

  it('Android sem a oferta: só o Samsung Internet e o Firefox recebem o convite', () => {
    expect(at('android', UA.chrome)).toBe('android');
    expect(shouldInvite('android', UA.chrome)).toBe(false);
    expect(shouldInvite('android', UA.samsung)).toBe(true);
  });

  it('iPhone: passo a passo do Safari ou dos outros navegadores', () => {
    expect(at('iphone', UA.safari)).toBe('safari');
    expect(at('iphone', UA.chromeIos)).toBe('iphone');
  });

  it('dentro do Instagram e de outros apps: precisa sair para o navegador', () => {
    expect(at('iphone', UA.instaIos)).toBe('fora');
    expect(at('iphone', UA.webviewIos)).toBe('fora');
    expect(at('android', UA.webview)).toBe('fora');
  });
});
