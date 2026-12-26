import { describe, expect, it } from 'vitest';

import { pushText, type NoticeInfo } from './notices';

const n = (p: Partial<NoticeInfo>): NoticeInfo => ({
  id: 'n1', appointment_id: 'a1', kind: 'pedido', client_name: 'Carla Mendes', date: '2026-12-28', start_min: 600, old_date: null, old_start_min: null, ...p,
});

describe('notificação do celular', () => {
  it('mostra só primeiro nome, dia e hora, e abre o pedido', () => {
    expect(pushText(n({}))).toEqual({ title: 'Carla pediu um horário', body: 'Segunda, 28 de dez, às 10:00', url: '/atendimento/a1', tag: 'n1' });
  });
  it('sinal avisado manda conferir no banco', () => {
    expect(pushText(n({ kind: 'pagou' }))).toMatchObject({ title: 'Carla avisou que pagou o sinal', body: 'Confira o Pix no seu banco' });
  });
  it('troca mostra o antes e o depois', () => {
    expect(pushText(n({ kind: 'remarcou', old_date: '2026-12-27', old_start_min: 540 })).body).toBe('Era 27/12 às 09:00, agora é 28/12 às 10:00');
  });
  it('horário especial abre o pedido dele', () => {
    expect(pushText(n({ kind: 'especial', appointment_id: null, special_request_id: 's1' })).url).toBe('/pedido/s1');
  });
});
