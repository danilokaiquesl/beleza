import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('expo-crypto', () => ({ randomUUID: () => crypto.randomUUID() }));
vi.mock('@react-native-async-storage/async-storage', () => ({ default: { getItem: async () => null, setItem: async () => {}, removeItem: async () => {} } }));

const { useMimo } = await import('@/store/useMimo');
const { totalCents } = await import('./booking');
const { today } = await import('./dates');
const { buildMessage, finalPriceMessage } = await import('./messages');
const { awaitsPrice, fromBrl, priceIn, pricesOf, priceWith, withFinals } = await import('./prices');
const { priceLines } = await import('./stories');
type Appointment = import('./types').Appointment;
type Coupon = import('./types').Coupon;
type Service = import('./types').Service;

const social: Service = { id: 'mk', name: 'Maquiagem social', category: 'maquiagem', priceCents: 14000, priceFrom: true, durationMin: 75, materials: [], active: true };
const buco: Service = { id: 'bu', name: 'Buço', category: 'depilacao', priceCents: 1200, durationMin: 15, materials: [], active: true };
const base = {
  clientId: 'c', serviceIds: ['mk', 'bu'], date: today(), startMin: 600, durationMin: 90, place: 'salao' as const, travelMin: 0,
  servicesCents: 15200, prices: pricesOf([social, buco]), travelFeeCents: 0, discountCents: 0, depositCents: 4560, depositStatus: 'pago' as const,
};
const appt = (p: Partial<Appointment> = {}): Appointment => ({ ...base, id: 'a', status: 'confirmado', createdAt: today(), ...p });
const ten: Coupon = { id: 'k', code: 'DEZ', kind: 'percentual', percent: 10, oncePerClient: false, firstVisit: false, winBack: false, active: true, createdAt: today() };

describe('preço "a partir de"', () => {
  it('só os serviços marcados entram, com o mínimo de hoje', () => {
    expect(pricesOf([social, buco])).toEqual([{ serviceId: 'mk', minCents: 14000 }]);
    expect(fromBrl(14000, true)).toBe('a partir de R$ 140,00');
    expect(fromBrl(14000)).toBe('R$ 140,00');
  });

  it('acima do mínimo é preço; abaixo, desconto', () => {
    const up = withFinals(appt(), { mk: 16500 }).appt;
    expect([up.servicesCents, up.discountCents, totalCents(up), priceIn(up, social)]).toEqual([17700, 0, 17700, 16500]);
    const down = withFinals(up, { mk: 12000 }).appt;
    expect([down.servicesCents, down.discountCents, totalCents(down), priceIn(down, social)]).toEqual([15200, 2000, 13200, 14000]);
    expect(totalCents(withFinals(down, { mk: 14000 }).appt)).toBe(15200);
    expect(priceWith(15200, base.prices, { mk: 12000 })).toEqual({ servicesCents: 15200, discountCents: 2000, prices: [{ serviceId: 'mk', minCents: 14000, finalCents: 12000 }] });
  });

  it('mudar o preço da tabela não muda quem já marcou', () => {
    expect(priceIn(appt(), { ...social, priceCents: 20000 })).toBe(14000);
  });

  it('cupom em porcentagem acompanha o valor final; em reais, não', () => {
    const use = { amountCents: 1520 };
    const r = withFinals(appt({ discountCents: 1520 }), { mk: 16500 }, use, ten);
    expect([r.couponCents, r.appt.discountCents, totalCents(r.appt)]).toEqual([1770, 1770, 15930]);
    const fixed = withFinals(appt({ discountCents: 1000 }), { mk: 16500 }, { amountCents: 1000 }, { ...ten, kind: 'valor', percent: undefined, amountCents: 1000 });
    expect([fixed.couponCents, totalCents(fixed.appt)]).toEqual([1000, 16700]);
    // confirmar o mínimo não refaz o desconto, mesmo que o cupom tenha mudado
    expect(withFinals(appt({ discountCents: 1520 }), { mk: 14000 }, use, { ...ten, percent: 50 }).couponCents).toBe(1520);
  });

  it('só espera valor enquanto o horário está em aberto', () => {
    expect(awaitsPrice(appt())).toBe(true);
    expect(awaitsPrice(appt({ status: 'desmarcado' }))).toBe(false);
    expect(awaitsPrice(withFinals(appt(), { mk: 14000 }).appt)).toBe(false);
    expect(awaitsPrice(appt({ prices: undefined }))).toBe(false);
  });

  it('mensagens e tabela do story dizem "a partir de"', () => {
    const settings = { ...useMimo.getState().settings, msgConfirm: 'Fica {valor}' };
    expect(buildMessage('confirm', appt(), { name: 'Carla Souza' }, [social, buco], settings)).toBe('Fica a partir de R$ 152,00');
    const done = withFinals(appt(), { mk: 16500 }).appt;
    expect(buildMessage('confirm', done, { name: 'Carla Souza' }, [social, buco], settings)).toBe('Fica R$ 177,00');
    expect(finalPriceMessage(done, { name: 'Carla Souza' }, 13140)).toMatch(/^Oi, Carla! .* ficou em R\$ 177,00\. Tirando o sinal de R\$ 45,60, faltam R\$ 131,40 para pagar no dia\.$/);
    expect(finalPriceMessage({ ...done, depositStatus: 'sem_sinal' }, { name: 'Carla' }, 17700)).toMatch(/ficou em R\$ 177,00\.$/);
    expect(priceLines([social, buco]).map((l) => l.price)).toEqual(['a partir de R$ 140', 'R$ 12']);
    expect(priceLines([social], 10)[0]).toEqual({ name: 'Maquiagem social', price: 'a partir de R$ 126', was: 'R$ 140' });
  });
});

describe('fechamento com valor final', () => {
  const s = () => useMimo.getState();
  const last = () => s().appointments.at(-1)!;
  const cash = () => s().transactions.filter((t) => t.category === 'atendimento').map((t) => t.amountCents);
  beforeEach(() => {
    s().resetDemo();
    useMimo.setState({ services: [social, buco], clients: [{ id: 'c', name: 'Carla', phone: '', createdAt: today(), active: true }], coupons: [ten], couponUses: [], appointments: [], transactions: [] });
  });

  it('recebe o valor final menos o sinal', () => {
    const a = s().book(base);
    s().finish(a.id, 'pix', { mk: 16500 });
    expect(cash()).toEqual([13140]);
    expect(last()).toMatchObject({ status: 'concluido', servicesCents: 17700, discountCents: 0, prices: [{ finalCents: 16500 }] });
  });

  it('terminar sem mexer cobra o mínimo', () => {
    const a = s().book(base);
    s().finish(a.id, 'pix');
    expect(cash()).toEqual([10640]);
    expect(last().prices).toEqual([{ serviceId: 'mk', minCents: 14000, finalCents: 14000 }]);
  });

  it('valor abaixo do mínimo vira desconto', () => {
    const a = s().book(base);
    s().finish(a.id, 'pix', { mk: 12000 });
    expect(cash()).toEqual([8640]);
    expect(last()).toMatchObject({ servicesCents: 15200, discountCents: 2000 });
  });

  it('o combinado antes vale no fechamento, e o cupom acompanha', () => {
    const a = s().book(base);
    s().applyCoupon('k', a.id);
    s().setFinals(a.id, { mk: 16500 });
    expect(s().couponUses[0].amountCents).toBe(1770);
    s().finish(a.id, 'pix');
    expect(cash()).toEqual([17700 - 1770 - 4560]);
    s().setFinals(a.id, {});
    s().finish(a.id, 'pix', { mk: 99900 });
    expect(totalCents(last())).toBe(15930);
  });

  it('cupom posto depois do valor final conta sobre o que ela cobra', () => {
    const a = s().book(base);
    s().setFinals(a.id, { mk: 12000 });
    expect(s().applyCoupon('k', a.id)).toBe(1320);
    s().removeCoupon(a.id);
    expect(last().discountCents).toBe(2000);
  });

  it('sinal pedido só diminui se passar do novo total', () => {
    const a = s().book({ ...base, depositStatus: 'aguardando' });
    s().setFinals(a.id, { mk: 16500 });
    expect(last().depositCents).toBe(4560);
    s().setFinals(a.id, { mk: 0 });
    expect(last().depositCents).toBe(1200);
  });

  it('remarcar leva o valor combinado', () => {
    const a = s().book(base);
    s().setFinals(a.id, { mk: 16500 });
    const next = s().notAttended(a.id, { outcome: 'remarcou', next: { date: '2099-01-05', startMin: 600 }, moneyUse: 'proximo' });
    expect(next).toMatchObject({ servicesCents: 17700, prices: [{ finalCents: 16500 }] });
  });
});
