import { describe, expect, it } from 'vitest';

import { isUuid, remapIds } from '@/domain/ids';
import { SEED_FIXED_COSTS, SEED_SERVICES, SEED_SETTINGS, SEED_STOCK } from '@/domain/seed';
import type { Appointment, Client } from '@/domain/types';

import { diff, fromRows, toSnapshot, type AppData, type Row } from './rows';

let n = 0;
const newId = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;

function sample(): AppData {
  const client: Client = { id: 'cl-1', name: 'Ana', phone: '11999990000', createdAt: '2026-12-01', active: true, allergies: 'látex' };
  const appt: Appointment = {
    id: 'ag-1', clientId: 'cl-1', serviceIds: ['sv-henna', 'sv-buco'], date: '2026-12-18', startMin: 600, durationMin: 60,
    place: 'salao', travelMin: 0, servicesCents: 5700, travelFeeCents: 0, discountCents: 0, depositCents: 1710,
    depositStatus: 'pago', status: 'agendado', createdAt: '2026-12-17',
  };
  return remapIds(
    {
      settings: { ...SEED_SETTINGS, pixKey: 'mih@pix' },
      services: SEED_SERVICES,
      stock: SEED_STOCK,
      fixedCosts: SEED_FIXED_COSTS,
      clients: [client],
      appointments: [appt],
      transactions: [{ id: 'tx-1', date: '2026-12-17', kind: 'entrada', category: 'sinal', description: 'Sinal · Ana', amountCents: 1710, method: 'pix', appointmentId: 'ag-1' }],
      blocks: [{ id: 'bl-1', date: '2026-12-19', startMin: 480, endMin: 720 }],
    },
    newId,
  );
}

const BIZ = '11111111-1111-4111-8111-111111111111';
const OWNER = '22222222-2222-4222-8222-222222222222';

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
