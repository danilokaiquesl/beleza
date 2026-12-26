import { describe, expect, it } from 'vitest';

import { bookableDays, bookingError, formatPhone, isValidPhone, isValidSlug, phoneKey, publicSlots, slugify, type PublicPage } from './publicBooking';

// 2026-12-16 é quarta. Aberto seg a sáb, 9h-18h, almoço 12h-13h.
const page: PublicPage = {
  name: 'MIHMAKEUPS',
  owner_name: 'Milena',
  address: null,
  about: null,
  today: '2026-12-16',
  earliest_date: '2026-12-16',
  earliest_min: 14 * 60 + 10,
  last_date: '2026-12-21',
  slot_step_min: 30,
  deposit_percent: 0,
  refund_notice_hours: 48,
  home_service: true,
  services: [],
  hours: [1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, open_min: 540, close_min: 1080, lunch_start_min: 720, lunch_end_min: 780 })),
  zones: [],
  busy: [{ date: '2026-12-17', start_min: 600, end_min: 660 }],
};

describe('link de agendamento', () => {
  it('lista só dias abertos dentro da janela', () => {
    expect(bookableDays(page)).toEqual(['2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-21']);
  });

  it('não mostra o primeiro dia se a antecedência só cai depois de fechar', () => {
    // 12h de antecedência pedida às 10:50: só a partir das 22:50
    const late = bookableDays({ ...page, earliest_min: 22 * 60 + 50 });
    expect(late[0]).toBe('2026-12-17');
    // ainda dá tempo do último horário (17:30), então o dia aparece
    expect(bookableDays({ ...page, earliest_min: 17 * 60 + 20 })[0]).toBe('2026-12-16');
  });

  it('no primeiro dia respeita a antecedência', () => {
    const s = publicSlots(page, '2026-12-16', 60, 0);
    expect(s[0]).toBe(14 * 60 + 30);
    expect(s.at(-1)).toBe(17 * 60);
  });

  it('pula almoço e horários ocupados, contando a ida e volta', () => {
    const s = publicSlots(page, '2026-12-17', 60, 0);
    expect(s).not.toContain(570); // 9:30-10:30 bate no 10h-11h
    expect(s).toContain(660);
    expect(s).not.toContain(690); // 11:30-12:30 bate no almoço
    const dom = publicSlots(page, '2026-12-17', 60, 30);
    expect(dom).not.toContain(690); // volta até 13h cruza o almoço
    expect(dom).not.toContain(660); // ida começa 10:30, bate no ocupado até 11h
    expect(dom).toContain(840); // 13:30 com ida desde 13h
  });

  it('fora da janela não tem horário', () => {
    expect(publicSlots(page, '2026-12-15', 60, 0)).toEqual([]);
    expect(publicSlots(page, '2026-12-22', 60, 0)).toEqual([]);
  });

  it('telefone e endereço do link', () => {
    expect(phoneKey('+55 (11) 98888-7777')).toBe('11988887777');
    expect(isValidPhone('11 98888-7777')).toBe(true);
    expect(isValidPhone('98888-7777')).toBe(false);
    expect(formatPhone('11988887777')).toBe('(11) 98888-7777');
    expect(formatPhone('1133334444')).toBe('(11) 3333-4444');
    expect(formatPhone('+55 11 98888-7777')).toBe('(11) 98888-7777');
    expect(formatPhone('+55 11 9888')).toBe('(11) 9888');
    expect(slugify('Milena Évelyn Makeups!')).toBe('milena-evelyn-makeups');
    expect(slugify('milena ', true)).toBe('milena-');
    expect(isValidSlug('mihmakeups')).toBe(true);
    expect(isValidSlug('-mih')).toBe(false);
  });

  it('traduz os erros do banco', () => {
    expect(bookingError('horario_ocupado')).toMatch(/acabou de pegar/);
    expect(bookingError('qualquer coisa')).toMatch(/internet/);
  });
});
