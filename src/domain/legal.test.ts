import { describe, expect, it } from 'vitest';

import { CONTACT_EMAIL, PRIVACY, TERMS, type LegalDoc } from './legal';

const text = (d: LegalDoc) => JSON.stringify(d);

describe('termos e privacidade', () => {
  it('mostram o e-mail de contato e nenhum outro', () => {
    for (const d of [TERMS, PRIVACY]) {
      expect(new Set(text(d).match(/[\w.]+@[\w.]+\w/g))).toEqual(new Set([CONTACT_EMAIL]));
    }
  });

  it('não mostram CPF', () => {
    for (const d of [TERMS, PRIVACY]) expect(text(d)).not.toMatch(/\d{3}\.?\d{3}\.?\d{3}-?\d{2}/);
  });

  it('têm as 10 partes numeradas em ordem', () => {
    for (const d of [TERMS, PRIVACY]) expect(d.sections.map((s) => parseInt(s.title, 10))).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  });
});
