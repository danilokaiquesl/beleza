import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('expo-crypto', () => ({ randomUUID: () => crypto.randomUUID() }));
vi.mock('@react-native-async-storage/async-storage', () => {
  const m = new Map<string, string>();
  return {
    default: {
      getItem: async (k: string) => m.get(k) ?? null,
      setItem: async (k: string, v: string) => void m.set(k, v),
      removeItem: async (k: string) => void m.delete(k),
    },
  };
});

const { useMimo } = await import('./useMimo');
const { demoData } = await import('@/domain/seed');

/** Serviços e materiais de exemplo (conta nova de verdade começa em branco). */
const loadDemo = () => useMimo.setState(demoData(() => crypto.randomUUID()));

function bookHenna() {
  const s = useMimo.getState();
  const svc = s.services.find((x) => x.name === 'Design + henna')!;
  s.saveClient({ id: crypto.randomUUID(), name: 'Ana', phone: '1', createdAt: '2026-12-01', active: true });
  const client = useMimo.getState().clients[0];
  return s.book({
    clientId: client.id, serviceIds: [svc.id], date: '2026-12-17', startMin: 600, durationMin: 45, place: 'salao',
    travelMin: 0, servicesCents: 4500, travelFeeCents: 0, discountCents: 0, depositCents: 0, depositStatus: 'sem_sinal',
  });
}
const henna = () => useMimo.getState().stock.find((i) => i.name.startsWith('Henna'))!;

describe('estoque no app', () => {
  beforeEach(loadDemo);

  it('finalizar dá baixa e registra o movimento', () => {
    const a = bookHenna();
    useMimo.getState().finish(a.id, 'pix');
    expect(henna().qty).toBe(1.9);
    expect(useMimo.getState().stockMoves).toEqual([
      expect.objectContaining({ kind: 'baixa', itemId: henna().id, qty: -0.1, appointmentId: a.id }),
    ]);
  });

  it('com a baixa automática desligada não mexe no estoque', () => {
    useMimo.getState().updateSettings({ autoStock: false });
    const a = bookHenna();
    useMimo.getState().finish(a.id, 'pix');
    expect(henna().qty).toBe(2);
    expect(useMimo.getState().stockMoves).toEqual([]);
  });

  it('compra soma, troca o preço e lança no Financeiro; ajuste guarda o motivo', () => {
    const id = henna().id;
    useMimo.getState().buyStock({ itemId: id, qty: 4, cents: 8000, toFinance: true });
    expect(henna()).toMatchObject({ qty: 6, packQty: 4, packPriceCents: 8000 });
    expect(useMimo.getState().transactions[0]).toMatchObject({ kind: 'saida', category: 'material', amountCents: 8000 });

    useMimo.getState().adjustStock(id, -10, 'Vencido');
    expect(henna().qty).toBe(0);
    expect(useMimo.getState().stockMoves.at(-1)).toMatchObject({ kind: 'ajuste', qty: -6, reason: 'Vencido' });
  });

  it('excluir material inativa e tira dos serviços', () => {
    const id = henna().id;
    useMimo.getState().archiveStockItem(id);
    expect(henna().active).toBe(false);
    expect(useMimo.getState().services.some((s) => s.materials.some((m) => m.itemId === id))).toBe(false);
  });
});

describe('acertar depois', () => {
  // 22/12/2026 às 17h
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 22, 17, 0) });
    loadDemo();
  });
  afterEach(() => vi.useRealTimers());

  const get = (id: string) => useMimo.getState().appointments.find((a) => a.id === id)!;
  const txs = () => useMimo.getState().transactions;
  const times = { date: '2026-12-17', startMin: 600, arrivedAtMin: 600, finishedAtMin: 645 };

  it('atendi: guarda a hora real e o dinheiro entra no dia do atendimento', () => {
    const a = bookHenna();
    useMimo.getState().settle(a.id, { ...times, arrivedAtMin: 610, finishedAtMin: 660, receivedCents: 4500, method: 'dinheiro', notes: 'encaixe' });
    expect(get(a.id)).toMatchObject({ status: 'concluido', arrivedAtMin: 610, finishedAtMin: 660, discountCents: 0, notes: 'encaixe' });
    expect(txs()).toEqual([expect.objectContaining({ date: '2026-12-17', category: 'atendimento', amountCents: 4500, method: 'dinheiro', appointmentId: a.id })]);
    expect(useMimo.getState().stockMoves[0].date).toBe('2026-12-17');
  });

  it('atendi duas vezes não lança duas vezes', () => {
    const a = bookHenna();
    const p = { ...times, receivedCents: 4500, method: 'pix' as const };
    useMimo.getState().settle(a.id, p);
    useMimo.getState().settle(a.id, p);
    expect(txs()).toHaveLength(1);
    expect(henna().qty).toBe(1.9);
  });

  it('recebeu diferente da tabela: o total do atendimento acompanha', () => {
    const a = bookHenna();
    useMimo.getState().settle(a.id, { ...times, receivedCents: 4000, method: 'pix' });
    expect(get(a.id).discountCents).toBe(500);
    const b = bookHenna();
    useMimo.getState().settle(b.id, { ...times, receivedCents: 5000, method: 'pix' });
    expect(get(b.id).discountCents).toBe(-500);
  });

  it('chegou aceita a hora certa em vez de agora', () => {
    const a = bookHenna();
    useMimo.getState().checkIn(a.id, 605);
    expect(get(a.id)).toMatchObject({ status: 'chegou', arrivedAtMin: 605 });
    useMimo.getState().checkIn(a.id);
    expect(get(a.id).arrivedAtMin).toBe(17 * 60);
  });

  it('corrigir o dia de um concluído leva junto o recebimento e a baixa', () => {
    const a = bookHenna();
    useMimo.getState().settle(a.id, { ...times, receivedCents: 4500, method: 'pix' });
    useMimo.getState().correctTimes(a.id, { date: '2026-12-18', startMin: 900, arrivedAtMin: 905, finishedAtMin: 950 });
    expect(get(a.id)).toMatchObject({ date: '2026-12-18', startMin: 900, arrivedAtMin: 905, finishedAtMin: 950, status: 'concluido' });
    expect(txs()[0].date).toBe('2026-12-18');
    expect(useMimo.getState().stockMoves[0].date).toBe('2026-12-18');
  });

  const received = { cents: 4500, method: 'pix' as const, date: '2026-12-22' };
  const next = { date: '2026-12-29', startMin: 870 };

  it('remarcou e pagou o dia perdido: entra no caixa e o próximo continua com o valor cheio', () => {
    const a = bookHenna();
    const n = useMimo.getState().notAttended(a.id, { outcome: 'remarcou', next, received, moneyUse: 'dia', notes: 'imprevisto' })!;
    expect(get(a.id)).toMatchObject({ status: 'desmarcado', notes: 'Remarcou para 29/12 às 14:30\nimprevisto' });
    expect(txs()).toEqual([expect.objectContaining({ date: '2026-12-22', category: 'horário perdido', amountCents: 4500, appointmentId: a.id })]);
    expect(n).toMatchObject({ ...next, status: 'agendado', servicesCents: 4500, depositCents: 0, depositStatus: 'sem_sinal' });
    expect(henna().qty).toBe(2);
  });

  it('remarcou e o valor é sinal: desconta do próximo', () => {
    const a = bookHenna();
    const n = useMimo.getState().notAttended(a.id, { outcome: 'remarcou', next, received: { ...received, cents: 2000 }, moneyUse: 'proximo' })!;
    expect(n).toMatchObject({ depositCents: 2000, depositStatus: 'pago' });
    expect(txs()).toEqual([expect.objectContaining({ category: 'sinal', amountCents: 2000, appointmentId: n.id })]);
  });

  it('sinal que já tinha sido pago acompanha a remarcação sem entrar de novo no caixa', () => {
    const a = bookHenna();
    useMimo.setState((s) => ({ appointments: s.appointments.map((x) => ({ ...x, depositCents: 1350, depositStatus: 'aguardando' as const })) }));
    useMimo.getState().depositReceived(a.id, 'pix');
    const n = useMimo.getState().notAttended(a.id, { outcome: 'remarcou', next, moneyUse: 'proximo' })!;
    expect(n).toMatchObject({ depositCents: 1350, depositStatus: 'pago' });
    expect(get(a.id)).toMatchObject({ depositCents: 0, depositStatus: 'sem_sinal' });
    expect(txs()).toEqual([expect.objectContaining({ amountCents: 1350, appointmentId: n.id })]);
  });

  it('sinal pago fica retido quando é do dia perdido', () => {
    const a = bookHenna();
    useMimo.setState((s) => ({ appointments: s.appointments.map((x) => ({ ...x, depositCents: 1350, depositStatus: 'pago' as const })) }));
    const n = useMimo.getState().notAttended(a.id, { outcome: 'remarcou', next, moneyUse: 'dia' })!;
    expect(get(a.id).depositStatus).toBe('retido');
    expect(n.depositStatus).toBe('sem_sinal');
  });

  it('não veio, pagou, e depois se descobre que veio: não cobra de novo', () => {
    const a = bookHenna();
    expect(useMimo.getState().notAttended(a.id, { outcome: 'faltou', received: { ...received, cents: 2000 }, moneyUse: 'proximo' })).toBeNull();
    expect(get(a.id).status).toBe('faltou');
    expect(txs()[0]).toMatchObject({ category: 'horário perdido', amountCents: 2000 });
    useMimo.getState().settle(a.id, { ...times, receivedCents: 2500, method: 'pix' });
    expect(get(a.id)).toMatchObject({ status: 'concluido', discountCents: 0 });
    expect(txs().reduce((s, t) => s + t.amountCents, 0)).toBe(4500);
  });

  it('valor recebido depois, num horário já desmarcado, não muda a situação', () => {
    const a = bookHenna();
    useMimo.getState().cancel(a.id, 'cliente');
    useMimo.getState().receiveForDay(a.id, received);
    expect(get(a.id).status).toBe('desmarcado');
    expect(txs()).toEqual([expect.objectContaining({ category: 'horário perdido', amountCents: 4500, appointmentId: a.id })]);
  });
});

describe('vale-mimo e sinal de quem desmarcou pelo link', () => {
  beforeEach(loadDemo);
  const sell = () =>
    useMimo.getState().sellVoucher({ kind: 'valor', amountCents: 5000, toName: 'Bia', fromName: 'Ana', color: 'vinho', expiresAt: '2027-06-01', method: 'pix' });
  const income = () => useMimo.getState().transactions.filter((t) => t.kind === 'entrada').reduce((n, t) => n + t.amountCents, 0);

  it('o dinheiro entra na venda e não entra de novo no uso', () => {
    const v = sell();
    expect(income()).toBe(5000);
    const a = bookHenna();
    expect(useMimo.getState().payWithVoucher(v.id, a.id)).toBe(4500);
    // o mesmo vale não paga duas vezes o mesmo atendimento
    expect(useMimo.getState().payWithVoucher(v.id, a.id)).toBe(0);
    useMimo.getState().finish(a.id, 'pix');
    expect(income()).toBe(5000);
    expect(useMimo.getState().appointments.find((x) => x.id === a.id)?.status).toBe('concluido');
  });

  it('desmarcar devolve o saldo', () => {
    const v = sell();
    const a = bookHenna();
    useMimo.getState().payWithVoucher(v.id, a.id);
    useMimo.getState().cancel(a.id, 'cliente');
    expect(useMimo.getState().voucherUses).toEqual([]);
  });

  it('sinal devolvido vira saída; sinal que ficou, não', () => {
    const paid = () => {
      const a = bookHenna();
      useMimo.setState((s) => ({ appointments: s.appointments.map((x) => (x.id === a.id ? { ...x, status: 'desmarcado', depositCents: 1000, depositStatus: 'pago' } : x)) }));
      return a.id;
    };
    const outs = () => useMimo.getState().transactions.filter((t) => t.kind === 'saida').length;
    const one = paid();
    useMimo.getState().resolveDeposit(one, 'devolvido');
    expect(outs()).toBe(1);
    useMimo.getState().resolveDeposit(one, 'devolvido');
    expect(outs()).toBe(1);
    useMimo.getState().resolveDeposit(paid(), 'retido');
    expect(outs()).toBe(1);
  });
});

describe('importar dos contatos', () => {
  it('cria todas ativas, com id próprio, sem mexer em quem já estava', () => {
    useMimo.getState().resetDemo();
    const s = useMimo.getState();
    s.saveClient({ id: 'antiga', name: 'Ana', phone: '(11) 98888-0001', createdAt: '2026-12-01', active: true });
    s.addClients([{ name: 'Bia', phone: '(11) 98888-0002' }, { name: 'Caio', phone: '+12065551000' }]);
    const { clients } = useMimo.getState();
    expect(clients.map((c) => [c.name, c.phone, c.active])).toEqual([
      ['Ana', '(11) 98888-0001', true],
      ['Bia', '(11) 98888-0002', true],
      ['Caio', '+12065551000', true],
    ]);
    expect(new Set(clients.map((c) => c.id)).size).toBe(3);
  });
});

describe('cupom no atendimento', () => {
  beforeEach(loadDemo);
  const get = (id: string) => useMimo.getState().appointments.find((a) => a.id === id)!;
  const cupom = (p = {}) => {
    const c = { id: crypto.randomUUID(), code: 'VOLTA10', kind: 'percentual' as const, percent: 10, oncePerClient: true, firstVisit: false, winBack: false, active: true, createdAt: '2026-12-01', ...p };
    useMimo.getState().saveCoupon(c);
    return c;
  };

  it('o desconto entra no valor e só o que foi pago vai para o caixa', () => {
    const a = bookHenna();
    expect(useMimo.getState().applyCoupon(cupom().id, a.id)).toBe(450);
    useMimo.getState().finish(a.id, 'pix');
    expect(get(a.id)).toMatchObject({ status: 'concluido', discountCents: 450 });
    expect(useMimo.getState().transactions).toEqual([expect.objectContaining({ category: 'atendimento', amountCents: 4050 })]);
  });

  it('trocar o cupom não soma dois descontos, e tirar devolve o valor', () => {
    const a = bookHenna();
    useMimo.getState().applyCoupon(cupom().id, a.id);
    useMimo.getState().applyCoupon(cupom({ code: 'MIH20', percent: 20 }).id, a.id);
    expect(get(a.id).discountCents).toBe(900);
    expect(useMimo.getState().couponUses).toHaveLength(1);
    useMimo.getState().removeCoupon(a.id);
    expect(get(a.id).discountCents).toBe(0);
    expect(useMimo.getState().couponUses).toEqual([]);
  });

  it('remarcar leva o cupom e o desconto para o novo horário', () => {
    const a = bookHenna();
    useMimo.getState().applyCoupon(cupom().id, a.id);
    const b = useMimo.getState().notAttended(a.id, { outcome: 'remarcou', next: { date: '2026-12-28', startMin: 600 }, moneyUse: 'dia' })!;
    expect(b.discountCents).toBe(450);
    expect(useMimo.getState().couponUses.map((u) => u.appointmentId)).toEqual([b.id]);
  });

  it('só um cupom por vez vai na mensagem de reconquista', () => {
    cupom({ winBack: true });
    cupom({ code: 'MIH20', winBack: true });
    expect(useMimo.getState().coupons.map((c) => c.winBack)).toEqual([false, true]);
  });
});

describe('responder e lembrar', () => {
  beforeEach(() => {
    loadDemo();
    vi.useFakeTimers({ now: new Date(2026, 11, 17, 9, 0) });
  });
  afterEach(() => vi.useRealTimers());
  const get = (id: string) => useMimo.getState().appointments.find((x) => x.id === id)!;
  const paidToday = () => {
    const a = bookHenna(); // hoje às 10:00, uma hora depois
    useMimo.setState((s) => ({ appointments: s.appointments.map((x) => (x.id === a.id ? { ...x, depositCents: 1350, depositStatus: 'pago' } : x)) }));
    return a.id;
  };

  it('em cima da hora: se foi a profissional, devolve; se foi a cliente, fica', () => {
    const hers = paidToday();
    useMimo.getState().cancel(hers, 'dona');
    expect(get(hers)).toMatchObject({ status: 'desmarcado', depositStatus: 'devolvido' });
    expect(useMimo.getState().transactions).toEqual([expect.objectContaining({ kind: 'saida', category: 'sinal devolvido', amountCents: 1350 })]);
    const client = paidToday();
    useMimo.getState().cancel(client, 'cliente');
    expect(get(client).depositStatus).toBe('retido');
  });

  it('lembrar guarda para qual dia e hora foi', () => {
    const a = bookHenna();
    useMimo.getState().markReminded(a.id);
    expect(get(a.id).remindedFor).toEqual({ date: '2026-12-17', startMin: 600 });
  });

  const waiting = () => {
    const a = bookHenna();
    useMimo.setState((s) => ({
      appointments: s.appointments.map((x) => (x.id === a.id ? { ...x, depositCents: 1350, depositStatus: 'aguardando', depositClaimedAt: '2026-12-17T12:05:00Z' } : x)),
    }));
    return a.id;
  };

  it('o Pix do sinal caiu: entra no caixa e confirma o horário no mesmo toque', () => {
    const id = waiting();
    useMimo.getState().depositArrived(id);
    expect(get(id)).toMatchObject({ status: 'confirmado', depositStatus: 'pago', depositClaimedAt: undefined });
    expect(useMimo.getState().transactions).toEqual([expect.objectContaining({ kind: 'entrada', amountCents: 1350, method: 'pix' })]);
  });

  it('o Pix não caiu: o sinal volta para em aberto e o horário continua guardado', () => {
    const id = waiting();
    useMimo.getState().depositMissing(id);
    expect(get(id)).toMatchObject({ status: 'agendado', depositStatus: 'aguardando', depositClaimedAt: undefined });
    expect(useMimo.getState().transactions).toEqual([]);
  });
});
