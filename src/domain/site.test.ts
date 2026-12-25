import { describe, expect, it } from 'vitest';

import { brandColors, contrast, readColor } from './color';
import { defaultWhatsappText, EMPTY_SITE, hasHome, hoursLines, readSocial, SITE_COLORS, socialLabel, socialUrl, whatsappTextToSave, type PublicSite } from './site';

describe('cores da página', () => {
  it('lê a cor digitada', () => {
    expect(readColor(' e8a0b4 ')).toBe('#E8A0B4');
    expect(readColor('#abc')).toBe('#AABBCC');
    expect(readColor('rosa')).toBeNull();
  });

  it('a letra fica legível com qualquer cor', () => {
    const grid = ['00', '40', '80', 'C0', 'FF'];
    const all = grid.flatMap((r) => grid.flatMap((g) => grid.map((b) => `#${r}${g}${b}`)));
    for (const c of [...all, ...SITE_COLORS.flatMap((x) => x.color ?? [])]) {
      const p = brandColors(c);
      expect(contrast(p.lip, p.onLip), `botão ${c}`).toBeGreaterThanOrEqual(4.4);
      expect(contrast(p.lipText, '#FFFFFF'), `letra ${c}`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(p.lipText, p.soft), `letra no claro ${c}`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(p.wine, p.onWine), `bloco ${c}`).toBeGreaterThanOrEqual(7);
      expect(contrast(p.wine, p.onWine2), `apoio ${c}`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(p.wine2, '#FFFFFF'), `marcado ${c}`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(p.lip, '#FFFFFF'), `aparece ${c}`).toBeGreaterThanOrEqual(1.39);
    }
  });

  it('o botão usa a cor exata dela', () => expect(brandColors('#E8A0B4').lip).toBe('#E8A0B4'));
});

describe('redes sociais', () => {
  it.each([
    ['instagram', '@milena.makes', 'milena.makes'],
    ['instagram', 'https://www.instagram.com/milena.makes/?igsh=abc', 'milena.makes'],
    ['tiktok', 'https://www.tiktok.com/@milena?lang=pt', 'milena'],
    ['facebook', 'https://www.facebook.com/profile.php?id=100012345', 'profile.php?id=100012345'],
    ['facebook', 'facebook.com/studio.lia', 'studio.lia'],
    ['youtube', 'https://youtube.com/@studiolia', '@studiolia'],
    ['youtube', 'youtube.com/channel/UC1234567890abc/videos', 'channel/UC1234567890abc'],
    ['website', 'studiolia.com.br', 'https://studiolia.com.br'],
    ['website', 'HTTPS://studiolia.com.br/portfolio', 'https://studiolia.com.br/portfolio'],
  ] as const)('%s: %s', (kind, typed, saved) => expect(readSocial(kind, typed)).toBe(saved));

  it.each([
    ['instagram', 'https://www.instagram.com/p/Cxyz/'],
    ['instagram', 'milena makes'],
    ['tiktok', 'https://vm.tiktok.com/ZM123/'],
    ['website', 'javascript:alert(1)'],
    ['website', 'meu site'],
    ['website', 'https://banco.com@golpe.com'],
    ['website', 'https://banco.com:x@golpe.com'],
  ] as const)('recusa %s: %s', (kind, typed) => expect(readSocial(kind, typed)).toBeNull());

  it('monta endereço e texto do botão', () => {
    expect(socialUrl('tiktok', 'milena')).toBe('https://www.tiktok.com/@milena');
    expect(socialLabel('website', 'https://www.studiolia.com.br/x')).toBe('studiolia.com.br');
    expect(socialLabel('youtube', 'channel/UC1234567890abc')).toBe('YouTube');
  });
});

describe('página de apresentação', () => {
  const site: PublicSite = { ...EMPTY_SITE, whatsapp: null };
  it('só com a cor, o link abre direto no agendamento', () => {
    expect(hasHome(null)).toBe(false);
    expect(hasHome({ ...site, color: '#E8A0B4' })).toBe(false);
    expect(hasHome({ ...site, instagram: 'milena' })).toBe(true);
  });

  it('junta dias seguidos com o mesmo horário', () => {
    const h = (weekday: number, open_min = 540, close_min = 1080) => ({ weekday, open_min, close_min, lunch_start_min: null, lunch_end_min: null });
    expect(hoursLines([h(0), h(2), h(3), h(4), h(5), h(6, 480, 840)])).toEqual([
      { days: 'Terça a sexta', time: '09:00 às 18:00' },
      { days: 'Sábado', time: '08:00 às 14:00' },
      { days: 'Domingo', time: '09:00 às 18:00' },
    ]);
    expect(hoursLines([h(5), h(6)])[0].days).toBe('Sexta e sábado');
  });
});

describe('mensagem do botão de WhatsApp', () => {
  it('a padrão usa o primeiro nome, ou nenhum', () => {
    expect(defaultWhatsappText(' Lia Souza')).toBe('Oi, Lia! Vi sua página e queria tirar uma dúvida.');
    expect(defaultWhatsappText('')).toBe('Oi! Vi sua página e queria tirar uma dúvida.');
  });

  it('só guarda o que ela mudou', () => {
    expect(whatsappTextToSave('  Oi! Quero um orçamento.\n', 'Lia')).toBe('Oi! Quero um orçamento.');
    expect(whatsappTextToSave('   ', 'Lia')).toBeNull();
    expect(whatsappTextToSave(null, 'Lia')).toBeNull();
    expect(whatsappTextToSave(defaultWhatsappText('Lia'), 'Lia')).toBeNull();
  });
});
