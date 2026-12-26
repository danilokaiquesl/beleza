import { describe, expect, it } from 'vitest';

import { isUuid, remapIds } from '@/domain/ids';
import { SEED_FIXED_COSTS, SEED_SERVICES, SEED_SETTINGS, SEED_STOCK } from '@/domain/seed';
import type { Appointment, Client, Coupon, CouponUse, LoyaltyReward, Voucher, VoucherUse } from '@/domain/types';

import { diff, fromRows, toSnapshot, type AppData, type Row } from './rows';

let n = 0;
const newId = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;

const EXTRAS = {
  whatsapp: '(11) 90000-0000', worksAt: 'ambos' as const, loyaltyOn: true, loyaltyGoal: 8, loyaltyReward: 'um spa', loyaltySince: '2026-12-01', voucherMonths: 6,
};

function sample(): AppData {
  const client: Client = { id: 'cl-1', name: 'Ana', phone: '11999990000', createdAt: '2026-12-01', active: true, allergies: 'látex', tags: ['Noiva', 'VIP'], called: { date: '2026-12-15', times: 1 } };
  const appt: Appointment = {
    id: 'ag-1', clientId: 'cl-1', serviceIds: ['sv-henna', 'sv-buco'], date: '2026-12-18', startMin: 600, durationMin: 60,
    place: 'salao', travelMin: 0, servicesCents: 5700, travelFeeCents: 0, discountCents: 0, depositCents: 1710,
    depositStatus: 'pago', status: 'agendado', createdAt: '2026-12-17', remindedFor: { date: '2026-12-18', startMin: 600 },
  };
  const voucher: Voucher = {
    id: 'vm-1', code: 'MIMO-7K2F', kind: 'servico', serviceId: 'sv-henna', serviceName: 'Design + henna', amountCents: 4500,
    toName: 'Bia', fromName: 'Ana', message: 'Aproveite!', color: 'vinho', soldAt: '2026-12-10', expiresAt: '2027-06-10', method: 'pix', status: 'ativo',
  };
  const use: VoucherUse = { id: 'vu-1', voucherId: 'vm-1', appointmentId: 'ag-1', date: '2026-12-18', amountCents: 4500 };
  const reward: LoyaltyReward = { id: 'lr-1', clientId: 'cl-1', date: '2026-12-18', reward: 'um spa', stamps: 10 };
  const coupon: Coupon = {
    id: 'cp-1', code: 'VOLTA10', kind: 'percentual', percent: 10, expiresAt: '2027-01-31', oncePerClient: true, firstVisit: false, winBack: true, active: true, createdAt: '2026-12-01',
  };
  const couponUse: CouponUse = { id: 'cu-1', couponId: 'cp-1', appointmentId: 'ag-1', date: '2026-12-17', amountCents: 570 };
  return remapIds(
    {
      settings: { ...SEED_SETTINGS, ...EXTRAS, pixKey: 'mih@pix', autoStock: false, msgConfirm: 'Oi {nome}, confirmado {data} {hora}?', messages: { accepted: 'Fechado, {nome}!' }, msgWinback: 'Volta, {nome}!' },
      services: SEED_SERVICES.map((v) => (v.id === 'sv-henna' ? { ...v, returnDays: 25 } : v.id === 'sv-buco' ? { ...v, returnDays: null } : v)),
      stock: SEED_STOCK.map((i) => ({ ...i, active: i.id !== 'st-cera' })),
      stockMoves: [
        { id: 'mv-1', itemId: 'st-henna', date: '2026-12-17', kind: 'baixa' as const, qty: -0.1, appointmentId: 'ag-1' },
        { id: 'mv-2', itemId: 'st-cera', date: '2026-12-17', kind: 'compra' as const, qty: 20, cents: 1800 },
        { id: 'mv-3', itemId: 'st-base', date: '2026-12-17', kind: 'ajuste' as const, qty: -2, reason: 'Vencido' },
      ],
      fixedCosts: SEED_FIXED_COSTS,
      clients: [client],
      appointments: [appt],
      transactions: [{ id: 'tx-1', date: '2026-12-17', kind: 'entrada', category: 'sinal', description: 'Sinal · Ana', amountCents: 1710, method: 'pix', appointmentId: 'ag-1' }],
      blocks: [{ id: 'bl-1', date: '2026-12-19', startMin: 480, endMin: 720 }],
      vouchers: [voucher],
      voucherUses: [use],
      loyaltyRewards: [reward],
      coupons: [coupon],
      couponUses: [couponUse],
    },
    newId,
  );
}

const BIZ = '11111111-1111-4111-8111-111111111111';
const OWNER = '22222222-2222-4222-8222-222222222222';

describe('etiquetas', () => {
  const dump = (d: AppData) => {
    const snap = toSnapshot(d, BIZ, OWNER);
    return Object.fromEntries(Object.entries(snap).map(([t, rows]) => [t, Object.values(rows)])) as Record<string, Row[]>;
  };

  it('trocar a etiqueta grava a nova e apaga a antiga, sem reenviar a cliente', () => {
    const d = sample();
    const after = { ...d, clients: d.clients.map((c) => ({ ...c, tags: ['Madrinha', 'VIP'] })) };
    const [c, ...others] = diff(toSnapshot(d, BIZ, OWNER), toSnapshot(after, BIZ, OWNER));
    expect(others).toEqual([]);
    expect(c.def.table).toBe('client_tags');
    expect(c.upserts.map((r) => r.tag)).toEqual(['Madrinha']);
    expect(c.deletes.map((r) => r.tag)).toEqual(['Noiva']);
  });

  it('sem a migração 0016, valem as do aparelho; com ela, as do banco', () => {
    const d = sample();
    const { client_tags: _, ...old } = dump(d);
    expect(fromRows(old, d.settings, d).clients[0].tags).toEqual(['Noiva', 'VIP']);
    expect(fromRows({ ...old, client_tags: [] }, d.settings, d).clients[0].tags).toBeUndefined();
  });
});

describe('mensagens e lembretes (migração 0018)', () => {
  const dump = (d: AppData) => {
    const snap = toSnapshot(d, BIZ, OWNER);
    return Object.fromEntries(Object.entries(snap).map(([t, rows]) => [t, Object.values(rows)])) as Record<string, Row[]>;
  };

  it('lembrar só grava a marca, sem reenviar o horário', () => {
    const d = sample();
    const before = { ...d, appointments: d.appointments.map((a) => ({ ...a, remindedFor: undefined })) };
    const ch = diff(toSnapshot(before, BIZ, OWNER), toSnapshot(d, BIZ, OWNER));
    expect(ch.map((c) => c.def.table)).toEqual(['appointment_reminders']);
  });

  it('voltar ao texto padrão apaga a linha', () => {
    const d = sample();
    const after = { ...d, settings: { ...d.settings, messages: undefined } };
    const ch = diff(toSnapshot(d, BIZ, OWNER), toSnapshot(after, BIZ, OWNER));
    expect(ch.map((c) => [c.def.table, c.upserts.length, c.deletes.length])).toEqual([['message_templates', 0, 1]]);
  });

  it('sem a migração, valem os do aparelho; com ela, os do banco', () => {
    const d = sample();
    const { message_templates: _m, appointment_reminders: _r, ...old } = dump(d);
    const local = fromRows(old, d.settings, d);
    expect(local.settings.messages).toEqual({ accepted: 'Fechado, {nome}!' });
    expect(local.appointments[0].remindedFor).toEqual({ date: '2026-12-18', startMin: 600 });
    const cloud = fromRows({ ...old, message_templates: [], appointment_reminders: [] }, d.settings, d);
    expect(cloud.settings.messages).toBeUndefined();
    expect(cloud.appointments[0].remindedFor).toBeUndefined();
  });
});

describe('retorno por serviço (migração 0020)', () => {
  const dump = (d: AppData) => {
    const snap = toSnapshot(d, BIZ, OWNER);
    return Object.fromEntries(Object.entries(snap).map(([t, rows]) => [t, Object.values(rows)])) as Record<string, Row[]>;
  };

  it('só guarda o prazo que ela escolheu, e "não chamar" vai como nulo', () => {
    expect(dump(sample()).service_returns.map((r) => r.days)).toEqual([25, null]);
  });

  it('chamar e mudar o prazo não reenviam a cliente nem o serviço', () => {
    const d = sample();
    const after = {
      ...d,
      services: d.services.map((v) => ({ ...v, returnDays: v.returnDays === 25 ? 30 : v.returnDays })),
      clients: d.clients.map((c) => ({ ...c, called: { date: '2026-12-26', times: 2 } })),
    };
    expect(diff(toSnapshot(d, BIZ, OWNER), toSnapshot(after, BIZ, OWNER)).map((c) => c.def.table)).toEqual(['service_returns', 'client_calls']);
  });

  it('sem a migração, vale o do aparelho; com ela, o do banco', () => {
    const d = sample();
    const { service_returns: _s, client_calls: _c, return_messages: _m, ...old } = dump(d);
    const local = fromRows(old, d.settings, d);
    expect(local.services).toEqual(d.services);
    expect(local.clients[0].called).toEqual({ date: '2026-12-15', times: 1 });
    expect(local.settings.msgWinback).toBe('Volta, {nome}!');
    const cloud = fromRows({ ...old, service_returns: [], client_calls: [], return_messages: [] }, d.settings, d);
    expect(cloud.services.every((v) => !('returnDays' in v))).toBe(true);
    expect(cloud.clients[0].called).toBeUndefined();
    expect(cloud.settings.msgWinback).toBeUndefined();
  });
});

describe('ids', () => {
  it('troca ids legíveis por uuid e mantém as referências', () => {
    const d = sample();
    const all = [...d.services, ...d.stock, ...d.clients, ...d.appointments, ...d.transactions, ...d.blocks, ...d.fixedCosts];
    expect(all.every((x) => isUuid(x.id))).toBe(true);
    const a = d.appointments[0];
    expect(a.clientId).toBe(d.clients[0].id);
    expect(a.serviceIds).toEqual([d.services[1].id, d.services[2].id]);
    expect(d.services[1].materials[0].itemId).toBe(d.stock[0].id);
    expect(d.transactions[0].appointmentId).toBe(a.id);
  });

  it('não mexe em quem já é uuid', () => {
    const d = sample();
    expect(remapIds(d, newId)).toEqual(d);
  });
});

describe('linhas do banco', () => {
  it('ida e volta sem perder nada', () => {
    const d = sample();
    const snap = toSnapshot(d, BIZ, OWNER);
    const raw = Object.fromEntries(Object.entries(snap).map(([t, rows]) => [t, Object.values(rows) as Row[]]));
    const back = fromRows(raw, SEED_SETTINGS);
    expect(back.settings).toEqual(d.settings);
    expect(back.services).toEqual(d.services);
    expect(back.appointments).toEqual(d.appointments);
    expect(back.stock).toEqual(d.stock);
    expect(back.stockMoves).toEqual(d.stockMoves);
    expect(back.coupons).toEqual(d.coupons);
    expect(back.couponUses).toEqual(d.couponUses);
    expect(back.stockMoves[0].appointmentId).toBe(d.appointments[0].id);
    expect(back.clients[0]).toMatchObject({ name: 'Ana', allergies: 'látex', isMinor: false });
    expect(toSnapshot(back, BIZ, OWNER)).toEqual(snap);
  });

  it('cada linha aponta para o negócio', () => {
    const snap = toSnapshot(sample(), BIZ, OWNER);
    expect(Object.values(snap.clients).every((r) => r.business_id === BIZ)).toBe(true);
    expect(Object.values(snap.businesses)[0]).toMatchObject({ id: BIZ, owner_id: OWNER, pix_key: 'mih@pix' });
  });
});

describe('diff', () => {
  it('na primeira vez envia tudo, depois só o que mudou', () => {
    const d = sample();
    const s1 = toSnapshot(d, BIZ, OWNER);
    expect(diff({}, s1).map((c) => c.def.table)).toContain('appointment_services');
    expect(diff(s1, s1)).toEqual([]);

    const d2 = { ...d, clients: d.clients.map((c) => ({ ...c, name: 'Ana Paula' })) };
    const ch = diff(s1, toSnapshot(d2, BIZ, OWNER));
    expect(ch).toHaveLength(1);
    expect(ch[0].def.table).toBe('clients');
    expect(ch[0].upserts[0].name).toBe('Ana Paula');
  });

  it('apaga o que saiu (lançamento removido, dia fechado)', () => {
    const d = sample();
    const s1 = toSnapshot(d, BIZ, OWNER);
    const hours = { ...d.settings.hours };
    delete hours[6];
    const d2 = { ...d, transactions: [], settings: { ...d.settings, hours } };
    const ch = diff(s1, toSnapshot(d2, BIZ, OWNER));
    const byTable = Object.fromEntries(ch.map((c) => [c.def.table, c]));
    expect(byTable.transactions.deletes).toHaveLength(1);
    expect(byTable.business_hours.deletes[0]).toMatchObject({ weekday: 6 });
    expect(byTable.businesses).toBeUndefined();
  });

  it('almoço mudado num dia só manda aquele dia', () => {
    const d = sample();
    const s1 = toSnapshot(d, BIZ, OWNER);
    const hours = { ...d.settings.hours, 3: { ...d.settings.hours[3]!, lunchStartMin: 930, lunchEndMin: 960 } };
    const ch = diff(s1, toSnapshot({ ...d, settings: { ...d.settings, hours } }, BIZ, OWNER));
    expect(ch).toHaveLength(1);
    expect(ch[0].upserts).toEqual([expect.objectContaining({ weekday: 3, lunch_start_min: 930, lunch_end_min: 960 })]);
  });

  it('movimento de estoque novo vai junto com o item', () => {
    const d = sample();
    const s1 = toSnapshot(d, BIZ, OWNER);
    const item = d.stock[2];
    const d2 = {
      ...d,
      stock: d.stock.map((i) => (i.id === item.id ? { ...i, qty: i.qty - 1 } : i)),
      stockMoves: [...d.stockMoves, { id: newId(), itemId: item.id, date: '2026-12-18', kind: 'ajuste' as const, qty: -1, reason: 'Contagem' }],
    };
    const tables = diff(s1, toSnapshot(d2, BIZ, OWNER)).map((c) => c.def.table);
    expect(tables).toEqual(['stock_items', 'stock_moves']);
  });
});

describe('link de agendamento', () => {
  it('lê a origem e os consentimentos, mas nunca os envia de volta', () => {
    const d = sample();
    const snap = toSnapshot(d, BIZ, OWNER);
    const raw = Object.fromEntries(Object.entries(snap).map(([t, rows]) => [t, Object.values(rows)])) as Record<string, Row[]>;
    raw.clients = raw.clients.map((c) => ({ ...c, source: 'link', marketing_opt_in: false, photo_opt_in: true, health_consent: true, consent_at: '2026-12-17T16:00:00Z' }));
    raw.appointments = raw.appointments.map((a) => ({ ...a, source: 'link', requested_at: '2026-12-17T16:00:00Z' }));
    const back = fromRows(raw, d.settings);
    expect(back.clients[0]).toMatchObject({ source: 'link', marketingOptIn: false, photoOptIn: true, healthConsent: true });
    expect(back.appointments[0].source).toBe('link');
    // o app não manda essas colunas: a sincronização não apaga o que a cliente escolheu
    const again = toSnapshot(back, BIZ, OWNER);
    expect(Object.values(again.clients)[0]).not.toHaveProperty('marketing_opt_in');
    expect(Object.values(again.appointments)[0]).not.toHaveProperty('source');
    expect(diff(snap, again)).toEqual([]);
  });
});

describe('datas digitadas à mão', () => {
  it('aniversário "04/11" vira data válida e nada trava o envio', async () => {
    const { parseDateBR, formatDateBR } = await import('@/domain/dates');
    expect(parseDateBR('04/11')).toBe('1904-11-04');
    expect(parseDateBR('4/11/1990')).toBe('1990-11-04');
    expect(parseDateBR('1990-11-04')).toBe('1990-11-04');
    expect(parseDateBR('31/02')).toBeUndefined();
    expect(parseDateBR('amanhã')).toBeUndefined();
    expect(formatDateBR('1904-11-04')).toBe('04/11');
    expect(formatDateBR('1990-11-04')).toBe('04/11/1990');

    const d = sample();
    d.clients = [
      { ...d.clients[0], birthday: '04/11' },
      { ...d.clients[0], id: newId(), birthday: 'dia 4' },
    ];
    const rows = Object.values(toSnapshot(d, BIZ, OWNER).clients);
    expect(rows.map((r) => r.birthday)).toEqual(['1904-11-04', null]);
  });
});

describe('sinal avisado pela cliente (migração 0019)', () => {
  const at = '2026-12-17T12:05:00+00:00';
  const withClaim = () => {
    const d = sample();
    return { ...d, appointments: d.appointments.map((a) => ({ ...a, depositStatus: 'aguardando' as const, depositClaimedAt: at })) };
  };

  it('"Ainda não caiu" só apaga o aviso, sem reenviar o horário', () => {
    const d = withClaim();
    const after = { ...d, appointments: d.appointments.map((a) => ({ ...a, depositClaimedAt: undefined })) };
    const ch = diff(toSnapshot(d, BIZ, OWNER), toSnapshot(after, BIZ, OWNER));
    expect(ch.map((c) => [c.def.table, c.upserts.length, c.deletes.length])).toEqual([['deposit_claims', 0, 1]]);
  });

  it('com a tabela, vale o aviso que está no banco', () => {
    const d = withClaim();
    const snap = toSnapshot(d, BIZ, OWNER);
    const dump = Object.fromEntries(Object.entries(snap).map(([t, rows]) => [t, Object.values(rows)])) as Record<string, Row[]>;
    expect(fromRows(dump, d.settings, sample()).appointments[0].depositClaimedAt).toBe(at);
    expect(fromRows({ ...dump, deposit_claims: [] }, d.settings, d).appointments[0].depositClaimedAt).toBeUndefined();
  });
});

describe('preço "a partir de" (migração 0021)', () => {
  const withPrices = () => {
    const d = sample();
    const [first] = d.appointments[0].serviceIds;
    return {
      ...d,
      services: d.services.map((v) => (v.id === first ? { ...v, priceFrom: true, about: 'Pele e olhos' } : v)),
      appointments: d.appointments.map((a, i) => (i === 0 ? { ...a, prices: [{ serviceId: first, minCents: 3500 }] } : a)),
    };
  };
  const dumpOf = (d: ReturnType<typeof withPrices>) =>
    Object.fromEntries(Object.entries(toSnapshot(d, BIZ, OWNER)).map(([t, rows]) => [t, Object.values(rows)])) as Record<string, Row[]>;

  it('vai e volta sem diferença', () => {
    const d = withPrices();
    const back = fromRows(dumpOf(d), d.settings);
    expect(back.services.find((v) => v.priceFrom)?.about).toBe('Pele e olhos');
    expect(back.appointments[0].prices).toEqual(d.appointments[0].prices);
    expect(diff(toSnapshot(d, BIZ, OWNER), toSnapshot(back, BIZ, OWNER))).toEqual([]);
  });

  it('combinar o valor final manda o atendimento e o preço', () => {
    const d = withPrices();
    const after = { ...d, appointments: d.appointments.map((a, i) => (i === 0 ? { ...a, servicesCents: a.servicesCents + 500, prices: [{ ...a.prices![0], finalCents: 4000 }] } : a)) };
    expect(diff(toSnapshot(d, BIZ, OWNER), toSnapshot(after, BIZ, OWNER)).map((c) => c.def.table)).toEqual(['appointments', 'appointment_prices']);
  });

  it('sem a migração, fica o que está no aparelho', () => {
    const d = withPrices();
    const { service_details: _a, appointment_prices: _b, ...old } = dumpOf(d);
    const back = fromRows(old, d.settings, d);
    expect(back.services.some((v) => v.priceFrom)).toBe(true);
    expect(back.appointments[0].prices).toEqual(d.appointments[0].prices);
  });
});
