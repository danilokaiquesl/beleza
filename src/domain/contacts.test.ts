import { describe, expect, it } from 'vitest';

import { whatsappLink } from './clients';
import { buildCandidates, dddOf, normalizePhone, parseVCards, phoneKey } from './contacts';
import type { Client } from './types';

const client = (name: string, phone: string, active = true): Client => ({ id: name, name, phone, active, createdAt: '2026-12-01' });

describe('telefone salvo de qualquer jeito', () => {
  it.each([
    ['+55 11 98888-7777', '(11) 98888-7777'],
    ['5511988887777', '(11) 98888-7777'],
    ['0055 11 98888-7777', '(11) 98888-7777'],
    ['011 98888-7777', '(11) 98888-7777'],
    ['0 15 11 98888-7777', '(11) 98888-7777'],
    ['tel:+55-11-98888-7777', '(11) 98888-7777'],
    ['(11) 8888-7777', '(11) 98888-7777'], // celular antigo, sem o 9
    ['(11) 3333-4444', '(11) 3333-4444'],
    ['(55) 99999-8888', '(55) 99999-8888'], // DDD 55 (RS) não é o país
    ['+1 206 555 1000', '+12065551000'],
  ])('%s', (raw, phone) => expect(normalizePhone(raw)).toEqual({ phone }));

  it('completa o DDD que falta, e avisa quando não sabe qual é', () => {
    expect(normalizePhone('98888-7777')).toEqual({ missing: 'ddd' });
    expect(normalizePhone('98888-7777', '21')).toEqual({ phone: '(21) 98888-7777' });
    expect(normalizePhone('8888-7777', '21')).toEqual({ phone: '(21) 98888-7777' });
  });

  it.each(['190', '*144', '0800 123 4567', ''])('recusa %s', (raw) => expect(normalizePhone(raw, '11')).toEqual({ missing: 'numero' }));

  it('a chave é a mesma em qualquer formato e o WhatsApp respeita outro país', () => {
    expect(phoneKey('+55 (11) 8888-7777')).toBe(phoneKey('11988887777'));
    expect(whatsappLink('+12065551000', 'oi')).toContain('phone=12065551000&');
    expect(dddOf('(21) 98888-7777')).toBe('21');
    expect(dddOf('+12065551000')).toBe('');
    expect(dddOf(undefined)).toBe('');
  });
});

describe('lista para escolher', () => {
  it('mostra quem já é cliente e junta repetidos', () => {
    const list = buildCandidates(
      [
        { name: 'Carla', phones: ['+5511988880003'] },
        { name: 'Ana  Paula', phones: ['11 3333-4444', '11988880001', '+55 11 98888-0001'] },
        { name: 'Ana P. (chip)', phones: ['11988880001'] },
        { name: 'Bia', phones: ['(11) 8888-0002'] },
        { name: 'Duda', phones: ['98888-0004'] },
        { name: 'Emergência', phones: ['190'] },
        { name: '', phones: ['11988880005'] },
        { name: '', phones: [] },
      ],
      [client('Bia', '(11) 98888-0002'), client('Carla', '11988880003', false)],
    );
    expect(list.map((c) => [c.name, c.status])).toEqual([
      ['(11) 98888-0005', 'nova'],
      ['Ana Paula', 'nova'],
      ['Bia', 'cliente'],
      ['Carla', 'inativa'],
      ['Duda', 'sem_ddd'],
      ['Emergência', 'sem_telefone'],
    ]);
    // o celular vem na frente do fixo
    expect(list[1].phones).toEqual(['(11) 98888-0001', '(11) 3333-4444']);
  });
});

describe('arquivo .vcf', () => {
  it('lê o do iPhone (3.0), com grupo, linha dobrada e foto', () => {
    const vcf = [
      'BEGIN:VCARD', 'VERSION:3.0', 'N:Souza;Ana;;;', 'FN:Ana Sou', ' za\\, noiva', 'item1.TEL;type=pref:+55 11 98888-0001',
      'TEL;type=HOME;type=VOICE:(11) 3333-4444', 'PHOTO;ENCODING=b;TYPE=JPEG:AAAA', ' BBBB', 'END:VCARD',
      'BEGIN:VCARD', 'N:Lima;Bia;;;', 'END:VCARD',
      'BEGIN:VCARD', 'N:Reis;;;;', 'ORG:Ateliê\\; Flor;Vendas', 'END:VCARD',
      'BEGIN:VCARD', 'ORG:Ateliê\\; Flor;Vendas', 'END:VCARD', '',
    ].join('\r\n');
    expect(parseVCards(vcf)).toEqual([
      { name: 'Ana Souza, noiva', phones: ['+55 11 98888-0001', '(11) 3333-4444'] },
      { name: 'Bia Lima', phones: [] },
      { name: 'Reis', phones: [] },
      { name: 'Ateliê; Flor Vendas', phones: [] },
    ]);
  });

  it('lê o do Android (2.1), com acento em quoted-printable quebrado em duas linhas', () => {
    const vcf = ['BEGIN:VCARD', 'VERSION:2.1', 'FN;CHARSET=UTF-8;ENCODING=QUOTED-PRINTABLE:Concei=C3=A7=C3=A3o=', '=20Ara=C3=BAjo', 'TEL;CELL:11988880009', 'END:VCARD'].join('\n');
    expect(parseVCards(vcf)).toEqual([{ name: 'Conceição Araújo', phones: ['11988880009'] }]);
  });

  it('lê o 4.0 e ignora o que não é contato', () => {
    expect(parseVCards('BEGIN:VCARD\nVERSION:4.0\nFN:Léa\nTEL;VALUE=uri;TYPE="voice,cell":tel:+55-11-98888-0010\nEND:VCARD')).toEqual([{ name: 'Léa', phones: ['tel:+55-11-98888-0010'] }]);
    expect(parseVCards('nome,telefone\nAna,11988880001')).toEqual([]);
  });
});
