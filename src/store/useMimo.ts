import AsyncStorage from '@react-native-async-storage/async-storage';
import { randomUUID } from 'expo-crypto';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { depositOnCancel, totalCents, type CancelledBy } from '@/domain/booking';
import { couponDiscount } from '@/domain/coupons';
import { nowMin, today } from '@/domain/dates';
import { remapIds } from '@/domain/ids';
import { belowMin, missingFinals, withFinals, type Finals } from '@/domain/prices';
import { dueNow, heldDeposit, LOST_DAY, rescheduleNote } from '@/domain/outcome';
import { nextCall } from '@/domain/returns';
import { applyTag, dropTag } from '@/domain/tags';
import { addQty, materialsFor } from '@/domain/stock';
import { blankData } from '@/domain/seed';
import { newVoucherCode, voucherBalance, voucherCover, voucherTitle } from '@/domain/vouchers';
import type {
  Appointment,
  Block,
  Cents,
  Client,
  Coupon,
  CouponUse,
  FixedCost,
  ISODate,
  LoyaltyReward,
  PayMethod,
  Service,
  Settings,
  StockItem,
  StockMove,
  Transaction,
  Voucher,
  VoucherUse,
} from '@/domain/types';

// Estado do app, salvo no aparelho (funciona sem internet). Com login, o
// src/sync/engine.ts copia cada mudança para o Supabase e traz o que mudou lá.

/** Id novo (uuid, que é a chave das tabelas no Supabase). O prefixo é só legado. */
export function uid(_prefix?: string): string {
  return randomUUID();
}

export type NewAppointment = Omit<
  Appointment,
  'id' | 'status' | 'createdAt' | 'arrivedAtMin' | 'finishedAtMin'
>;

/** Quando o atendimento aconteceu de verdade. */
export interface RealTimes {
  date: ISODate;
  /** horário combinado */
  startMin: number;
  arrivedAtMin: number;
  finishedAtMin: number;
}

export interface Received {
  cents: Cents;
  method: PayMethod;
  date: ISODate;
}

export interface NotAttended {
  outcome: 'faltou' | 'remarcou';
  /** novo horário; sem ele, a cliente ainda vai dizer a data */
  next?: { date: ISODate; startMin: number };
  /** o que ela recebeu agora, mesmo sem atender */
  received?: Received;
  /** 'dia' = paga o horário perdido; 'proximo' = vira sinal do novo horário */
  moneyUse: 'dia' | 'proximo';
  notes?: string;
}

interface MimoState {
  settings: Settings;
  services: Service[];
  clients: Client[];
  appointments: Appointment[];
  transactions: Transaction[];
  fixedCosts: FixedCost[];
  stock: StockItem[];
  stockMoves: StockMove[];
  blocks: Block[];
  vouchers: Voucher[];
  voucherUses: VoucherUse[];
  loyaltyRewards: LoyaltyReward[];
  coupons: Coupon[];
  couponUses: CouponUse[];

  updateSettings: (patch: Partial<Settings>) => void;

  saveService: (s: Service) => void;
  /** "Excluir" serviço = inativar (o histórico continua apontando pra ele) */
  archiveService: (id: string) => void;

  saveClient: (c: Client) => void;
  /** Chamou de volta hoje, pelo WhatsApp ou por outro caminho */
  markCalled: (id: string) => void;
  /** Várias de uma vez (importar dos contatos) */
  addClients: (list: { name: string; phone: string }[]) => void;
  inactivateClient: (id: string, reason?: string) => void;
  reactivateClient: (id: string) => void;
  /** Cria ou muda uma etiqueta e quem fica com ela */
  saveTag: (from: string | undefined, name: string, clientIds: string[]) => void;
  /** Apaga a etiqueta de todas as clientes */
  removeTag: (tag: string) => void;

  book: (a: NewAppointment) => Appointment;
  confirm: (id: string) => void;
  depositReceived: (id: string, method: PayMethod) => void;
  /** Chegou agora ou, se ela só marcou depois, na hora informada */
  checkIn: (id: string, atMin?: number) => void;
  finish: (id: string, method: PayMethod, finals?: Finals) => void;
  /** "Atendi", preenchido na hora ou depois: horas reais e quanto recebeu no fim */
  /** Valor final dos serviços "a partir de", combinado antes ou no fechamento */
  setFinals: (id: string, finals: Finals) => void;
  settle: (id: string, p: RealTimes & { finals?: Finals; receivedCents: Cents; method: PayMethod; notes?: string }) => void;
  /** Corrige dia e horas de um atendimento concluído */
  correctTimes: (id: string, p: RealTimes) => void;
  /** Não veio ou remarcou, com ou sem dinheiro. Devolve o novo horário, se houver */
  notAttended: (id: string, p: NotAttended) => Appointment | null;
  /** Dinheiro que entrou por um horário que não aconteceu */
  receiveForDay: (id: string, r: Received) => void;
  /** Se foi a dona, o sinal pago volta em qualquer prazo; se foi a cliente, vale o prazo */
  cancel: (id: string, by: CancelledBy) => void;
  /** Abriu o lembrete no WhatsApp para o dia e a hora de agora */
  markReminded: (id: string) => void;
  /** O Pix do sinal caiu: entra no caixa e o horário fica confirmado. */
  depositArrived: (id: string) => void;
  /** Ela conferiu e o Pix não caiu: o sinal volta a ficar em aberto. */
  depositMissing: (id: string) => void;
  /** A cliente desmarcou sozinha com o sinal pago: devolveu ou ficou com ele */
  resolveDeposit: (id: string, outcome: 'devolvido' | 'retido') => void;

  /** Vende um Vale-mimo: gera o código e lança a entrada de hoje */
  sellVoucher: (v: Omit<Voucher, 'id' | 'code' | 'status' | 'soldAt'>) => Voucher;
  /** Muda para quem é, de quem, recado, cor ou validade */
  updateVoucher: (id: string, patch: Partial<Pick<Voucher, 'toName' | 'fromName' | 'message' | 'color' | 'expiresAt'>>) => void;
  /** Cancela o vale; com `refund`, lança a devolução do saldo */
  cancelVoucher: (id: string, refund: boolean) => void;
  /** Paga (parte de) um atendimento com o vale. Devolve quanto cobriu */
  payWithVoucher: (voucherId: string, appointmentId: string) => Cents;
  /** Tira o vale do atendimento: o saldo volta */
  releaseVouchers: (appointmentId: string) => void;
  giveReward: (r: Omit<LoyaltyReward, 'id' | 'date'>) => void;

  /** Cria ou muda um cupom. Só um por vez vai na mensagem de reconquista */
  saveCoupon: (c: Coupon) => void;
  /** Põe o desconto do cupom no atendimento (troca o que já houver). Devolve quanto tirou */
  applyCoupon: (couponId: string, appointmentId: string) => Cents;
  /** Tira o cupom: o valor do atendimento volta */
  removeCoupon: (appointmentId: string) => void;

  addTransaction: (t: Omit<Transaction, 'id'>) => void;
  removeTransaction: (id: string) => void;
  saveFixedCost: (c: FixedCost) => void;
  removeFixedCost: (id: string) => void;
  saveStockItem: (i: StockItem) => void;
  /** "Excluir" material = inativar e tirar dos serviços (as baixas antigas ficam) */
  archiveStockItem: (id: string) => void;
  /** Compra: soma no estoque, atualiza o preço da embalagem e (se quiser) lança a saída no Financeiro */
  buyStock: (p: { itemId: string; qty: number; cents: number; toFinance: boolean }) => void;
  /** Ajuste manual (perda, vencido, contagem...) */
  adjustStock: (itemId: string, delta: number, reason: string) => void;

  addBlock: (b: Omit<Block, 'id'>) => void;
  updateBlock: (id: string, patch: Partial<Omit<Block, 'id'>>) => void;
  removeBlock: (id: string) => void;

  resetDemo: () => void;
}

/** Conta nova: tudo em branco, os primeiros passos preenchem. */
export const freshData = blankData;

export const useMimo = create<MimoState>()(
  persist(
    (set, get) => {
      const patchAppt = (id: string, patch: Partial<Appointment>) =>
        set((s) => ({ appointments: s.appointments.map((a) => (a.id === id ? { ...a, ...patch } : a)) }));
      const find = (id: string) => get().appointments.find((a) => a.id === id);
      const clientName = (id: string) => get().clients.find((c) => c.id === id)?.name ?? 'Cliente';

      return {
        ...freshData(),

        updateSettings: (patch) => set((s) => ({ settings: { ...s.settings, ...patch } })),

        saveService: (svc) =>
          set((s) => ({
            services: s.services.some((x) => x.id === svc.id)
              ? s.services.map((x) => (x.id === svc.id ? svc : x))
              : [...s.services, svc],
          })),
        archiveService: (id) =>
          set((s) => ({ services: s.services.map((x) => (x.id === id ? { ...x, active: false } : x)) })),

        saveClient: (c) =>
          set((s) => ({
            clients: s.clients.some((x) => x.id === c.id)
              ? s.clients.map((x) => (x.id === c.id ? c : x))
              : [...s.clients, c],
          })),
        markCalled: (id) =>
          set((s) => ({ clients: s.clients.map((c) => (c.id === id ? { ...c, called: nextCall(c, s.appointments, today()) } : c)) })),
        addClients: (list) =>
          set((s) => ({
            clients: [...s.clients, ...list.map((c) => ({ ...c, id: uid('cl'), createdAt: today(), active: true }))],
          })),
        inactivateClient: (id, reason) =>
          set((s) => ({
            clients: s.clients.map((c) =>
              c.id === id ? { ...c, active: false, inactivatedAt: today(), inactivationReason: reason } : c,
            ),
          })),
        reactivateClient: (id) =>
          set((s) => ({
            clients: s.clients.map((c) =>
              c.id === id ? { ...c, active: true, inactivatedAt: undefined, inactivationReason: undefined } : c,
            ),
          })),

        saveTag: (from, name, ids) => set((s) => ({ clients: applyTag(s.clients, from, name, ids) })),
        removeTag: (tag) => set((s) => ({ clients: dropTag(s.clients, tag) })),

        book: (a) => {
          const appt: Appointment = { ...a, id: uid('ag'), status: 'agendado', createdAt: today() };
          set((s) => ({ appointments: [...s.appointments, appt] }));
          return appt;
        },
        confirm: (id) => patchAppt(id, { status: 'confirmado' }),

        // Sinal confirmado à mão ("Recebi o Pix"): vira entrada no caixa.
        depositReceived: (id, method) => {
          const a = find(id);
          if (!a || a.depositStatus === 'pago' || a.depositCents <= 0) return;
          patchAppt(id, { depositStatus: 'pago', depositClaimedAt: undefined });
          get().addTransaction({
            date: today(),
            kind: 'entrada',
            category: 'sinal',
            description: `Sinal · ${clientName(a.clientId)}`,
            amountCents: a.depositCents,
            method,
            appointmentId: id,
          });
        },

        depositArrived: (id) => {
          get().depositReceived(id, 'pix');
          if (find(id)?.status === 'agendado') get().confirm(id);
        },
        depositMissing: (id) => patchAppt(id, { depositClaimedAt: undefined }),

        checkIn: (id, atMin) => patchAppt(id, { status: 'chegou', arrivedAtMin: atMin ?? nowMin() }),

        setFinals: (id, finals) => {
          const a = find(id);
          if (!a?.prices?.length) return;
          const use = get().couponUses.find((u) => u.appointmentId === id);
          const { appt, couponCents } = withFinals(a, finals, use, get().coupons.find((c) => c.id === use?.couponId));
          // sinal ainda não pago não pode passar do novo total
          const depositCents = a.depositStatus === 'aguardando' ? Math.min(a.depositCents, totalCents(appt)) : a.depositCents;
          patchAppt(id, {
            prices: appt.prices,
            servicesCents: appt.servicesCents,
            discountCents: appt.discountCents,
            depositCents,
            depositStatus: a.depositStatus === 'aguardando' && depositCents === 0 ? 'sem_sinal' : a.depositStatus,
          });
          if (use && couponCents !== use.amountCents) {
            set((s) => ({ couponUses: s.couponUses.map((u) => (u.id === use.id ? { ...u, amountCents: couponCents } : u)) }));
          }
        },

        // Terminou agora: recebe o que falta.
        finish: (id, method, finals) => {
          const open = find(id);
          if (!open || open.status === 'concluido') return;
          get().setFinals(id, { ...missingFinals(open), ...finals });
          const a = find(id)!;
          get().settle(id, {
            date: a.date,
            startMin: a.startMin,
            arrivedAtMin: a.arrivedAtMin ?? a.startMin,
            finishedAtMin: nowMin(),
            receivedCents: dueNow(a, get().transactions, get().voucherUses),
            method,
          });
        },

        // Recebe o restante e dá baixa no estoque dos serviços feitos, tudo no
        // dia do atendimento (ela pode estar preenchendo no dia seguinte).
        settle: (id, { receivedCents, method, notes, finals, ...times }) => {
          const open = find(id);
          if (!open || open.status === 'concluido') return;
          get().setFinals(id, { ...missingFinals(open), ...finals });
          const a = find(id)!;
          const date = times.date < today() ? times.date : today();
          const due = dueNow(a, get().transactions, get().voucherUses);
          patchAppt(id, {
            ...times,
            status: 'concluido',
            depositStatus: a.depositStatus === 'retido' ? 'pago' : a.depositStatus,
            // recebeu a menos vira desconto; a mais, acréscimo (desconto negativo)
            discountCents: a.discountCents + due - receivedCents,
            notes: notes ?? a.notes,
          });
          if (receivedCents > 0) {
            get().addTransaction({
              date,
              kind: 'entrada',
              category: 'atendimento',
              description: clientName(a.clientId),
              amountCents: receivedCents,
              method,
              appointmentId: id,
            });
          }
          if (get().settings.autoStock === false) return;
          const uses = materialsFor(get().services, a.serviceIds);
          const items = get().stock.filter((it) => uses.has(it.id));
          if (!items.length) return;
          const moves: StockMove[] = items.map((it) => ({
            id: uid('mv'),
            itemId: it.id,
            date,
            kind: 'baixa',
            qty: -(uses.get(it.id) ?? 0),
            appointmentId: id,
          }));
          set((s) => ({
            stock: s.stock.map((it) => (uses.has(it.id) ? addQty(it, -(uses.get(it.id) ?? 0)) : it)),
            stockMoves: [...s.stockMoves, ...moves],
          }));
        },

        correctTimes: (id, times) => {
          const a = find(id);
          if (!a) return;
          patchAppt(id, times);
          if (times.date === a.date) return;
          // o recebimento e a baixa daquele dia mudam de dia junto
          const moved = (x: { appointmentId?: string; date: ISODate }) => x.appointmentId === id && x.date === a.date;
          set((s) => ({
            transactions: s.transactions.map((t) => (moved(t) && t.category === 'atendimento' ? { ...t, date: times.date } : t)),
            stockMoves: s.stockMoves.map((m) => (moved(m) ? { ...m, date: times.date } : m)),
          }));
        },

        notAttended: (id, { outcome, next, received, moneyUse, notes }) => {
          const a = find(id);
          if (!a) return null;
          const rescheduled = outcome === 'remarcou';
          const target = rescheduled ? next : undefined;
          const toNext = !!target && moneyUse === 'proximo';
          const held = heldDeposit(a);
          const credit = toNext ? held + (received?.cents ?? 0) : 0;
          const waiting = a.depositStatus === 'aguardando';
          const paidWithVoucher = get().voucherUses.some((u) => u.appointmentId === id);

          patchAppt(id, {
            status: rescheduled ? 'desmarcado' : 'faltou',
            notes: rescheduled ? rescheduleNote(notes, next) : notes,
            depositCents: toNext && held ? 0 : a.depositCents,
            depositStatus: held ? (toNext ? 'sem_sinal' : 'retido') : waiting ? 'sem_sinal' : a.depositStatus,
          });

          let created: Appointment | null = null;
          if (target) {
            created = get().book({
              clientId: a.clientId,
              serviceIds: a.serviceIds,
              ...target,
              durationMin: a.durationMin,
              place: a.place,
              address: a.address,
              travelMin: a.travelMin,
              servicesCents: a.servicesCents,
              prices: a.prices,
              travelFeeCents: a.travelFeeCents,
              discountCents: a.discountCents,
              // sinal que ainda ia ser pago continua pedido no novo horário
              depositCents: credit || (waiting ? a.depositCents : 0),
              depositStatus: credit ? 'pago' : waiting ? 'aguardando' : 'sem_sinal',
            });
          }

          // o vale vai junto para o novo horário; sem data nova, o saldo volta
          if (paidWithVoucher && created) {
            const newId = created.id;
            set((s) => ({ voucherUses: s.voucherUses.map((u) => (u.appointmentId === id ? { ...u, appointmentId: newId } : u)) }));
          } else {
            get().releaseVouchers(id);
          }

          // o desconto foi copiado para o novo horário: o cupom vai junto
          if (created) {
            const newId = created.id;
            set((s) => ({ couponUses: s.couponUses.map((u) => (u.appointmentId === id ? { ...u, appointmentId: newId } : u)) }));
          }

          if (toNext && created) {
            const newId = created.id;
            if (held) {
              set((s) => ({
                transactions: s.transactions.map((t) =>
                  t.appointmentId === id && t.category === 'sinal' ? { ...t, appointmentId: newId } : t,
                ),
              }));
            }
            if (received && received.cents > 0) {
              get().addTransaction({
                date: received.date,
                kind: 'entrada',
                category: 'sinal',
                description: `Sinal · ${clientName(a.clientId)}`,
                amountCents: received.cents,
                method: received.method,
                appointmentId: newId,
              });
            }
          } else if (received) {
            get().receiveForDay(id, received);
          }
          return created;
        },

        receiveForDay: (id, r) => {
          const a = find(id);
          if (!a || r.cents <= 0) return;
          get().addTransaction({
            date: r.date,
            kind: 'entrada',
            category: LOST_DAY,
            description: `Horário perdido · ${clientName(a.clientId)}`,
            amountCents: r.cents,
            method: r.method,
            appointmentId: id,
          });
        },

        markReminded: (id) => {
          const a = find(id);
          if (a) patchAppt(id, { remindedFor: { date: a.date, startMin: a.startMin } });
        },

        cancel: (id, by) => {
          const a = find(id);
          if (!a) return;
          const dep = depositOnCancel(a, today(), nowMin(), get().settings, by);
          patchAppt(id, { status: 'desmarcado', depositStatus: dep ?? (a.depositStatus === 'aguardando' ? 'sem_sinal' : a.depositStatus) });
          if (dep === 'devolvido') {
            get().addTransaction({
              date: today(),
              kind: 'saida',
              category: 'sinal devolvido',
              description: `Sinal devolvido · ${clientName(a.clientId)}`,
              amountCents: a.depositCents,
              method: 'pix',
              appointmentId: id,
            });
          }
          get().releaseVouchers(id);
        },

        resolveDeposit: (id, outcome) => {
          const a = find(id);
          if (!a || a.depositStatus !== 'pago' || a.status !== 'desmarcado') return;
          patchAppt(id, { depositStatus: outcome });
          if (outcome === 'retido') return;
          get().addTransaction({
            date: today(),
            kind: 'saida',
            category: 'sinal devolvido',
            description: `Sinal devolvido · ${clientName(a.clientId)}`,
            amountCents: a.depositCents,
            method: 'pix',
            appointmentId: id,
          });
        },

        sellVoucher: (v) => {
          const voucher: Voucher = {
            ...v,
            id: uid(),
            code: newVoucherCode(get().vouchers.map((x) => x.code)),
            status: 'ativo',
            soldAt: today(),
          };
          set((s) => ({ vouchers: [...s.vouchers, voucher] }));
          get().addTransaction({
            date: voucher.soldAt,
            kind: 'entrada',
            category: 'vale-mimo',
            description: `Vale ${voucher.code} · ${voucherTitle(voucher)}`,
            amountCents: voucher.amountCents,
            method: voucher.method,
          });
          return voucher;
        },
        updateVoucher: (id, patch) => set((s) => ({ vouchers: s.vouchers.map((v) => (v.id === id ? { ...v, ...patch } : v)) })),
        cancelVoucher: (id, refund) => {
          const v = get().vouchers.find((x) => x.id === id);
          if (!v || v.status === 'cancelado') return;
          const back = voucherBalance(v, get().voucherUses);
          set((s) => ({ vouchers: s.vouchers.map((x) => (x.id === id ? { ...x, status: 'cancelado' } : x)) }));
          if (!refund || back <= 0) return;
          get().addTransaction({
            date: today(),
            kind: 'saida',
            category: 'vale devolvido',
            description: `Vale ${v.code} cancelado`,
            amountCents: back,
            method: v.method,
          });
        },
        payWithVoucher: (voucherId, appointmentId) => {
          const v = get().vouchers.find((x) => x.id === voucherId);
          const a = find(appointmentId);
          if (!v || !a || get().voucherUses.some((u) => u.voucherId === voucherId && u.appointmentId === appointmentId)) return 0;
          const cents = voucherCover(v, a, get().services, get().transactions, get().voucherUses);
          if (cents <= 0) return 0;
          set((s) => ({ voucherUses: [...s.voucherUses, { id: uid(), voucherId, appointmentId, date: today(), amountCents: cents }] }));
          return cents;
        },
        releaseVouchers: (appointmentId) => {
          if (!get().voucherUses.some((u) => u.appointmentId === appointmentId)) return;
          set((s) => ({ voucherUses: s.voucherUses.filter((u) => u.appointmentId !== appointmentId) }));
        },
        giveReward: (r) => set((s) => ({ loyaltyRewards: [...s.loyaltyRewards, { ...r, id: uid(), date: today() }] })),

        saveCoupon: (c) =>
          set((s) => {
            const others = c.winBack ? s.coupons.map((x) => (x.winBack && x.id !== c.id ? { ...x, winBack: false } : x)) : s.coupons;
            return { coupons: others.some((x) => x.id === c.id) ? others.map((x) => (x.id === c.id ? c : x)) : [...others, c] };
          }),
        applyCoupon: (couponId, appointmentId) => {
          const c = get().coupons.find((x) => x.id === couponId);
          if (!c || !find(appointmentId)) return 0;
          get().removeCoupon(appointmentId);
          const a = find(appointmentId)!;
          const cents = couponDiscount(c, a.servicesCents - belowMin(a));
          const discountCents = a.discountCents + cents;
          // sinal ainda não pago não pode passar do novo total
          const waiting = a.depositStatus === 'aguardando';
          const depositCents = waiting ? Math.min(a.depositCents, totalCents({ ...a, discountCents })) : a.depositCents;
          patchAppt(appointmentId, { discountCents, depositCents, depositStatus: waiting && depositCents === 0 ? 'sem_sinal' : a.depositStatus });
          set((s) => ({ couponUses: [...s.couponUses, { id: uid(), couponId, appointmentId, date: today(), amountCents: cents }] }));
          return cents;
        },
        removeCoupon: (appointmentId) => {
          const a = find(appointmentId);
          const off = get().couponUses.filter((u) => u.appointmentId === appointmentId).reduce((n, u) => n + u.amountCents, 0);
          if (!a || !get().couponUses.some((u) => u.appointmentId === appointmentId)) return;
          patchAppt(appointmentId, { discountCents: a.discountCents - off });
          set((s) => ({ couponUses: s.couponUses.filter((u) => u.appointmentId !== appointmentId) }));
        },

        addTransaction: (t) => set((s) => ({ transactions: [...s.transactions, { ...t, id: uid('tx') }] })),
        removeTransaction: (id) => set((s) => ({ transactions: s.transactions.filter((t) => t.id !== id) })),

        saveFixedCost: (c) =>
          set((s) => ({
            fixedCosts: s.fixedCosts.some((x) => x.id === c.id)
              ? s.fixedCosts.map((x) => (x.id === c.id ? c : x))
              : [...s.fixedCosts, c],
          })),
        removeFixedCost: (id) => set((s) => ({ fixedCosts: s.fixedCosts.filter((c) => c.id !== id) })),

        saveStockItem: (item) =>
          set((s) => ({
            stock: s.stock.some((x) => x.id === item.id)
              ? s.stock.map((x) => (x.id === item.id ? item : x))
              : [...s.stock, item],
          })),
        archiveStockItem: (id) =>
          set((s) => ({
            stock: s.stock.map((x) => (x.id === id ? { ...x, active: false } : x)),
            services: s.services.map((v) =>
              v.materials.some((m) => m.itemId === id) ? { ...v, materials: v.materials.filter((m) => m.itemId !== id) } : v,
            ),
          })),
        buyStock: ({ itemId, qty, cents, toFinance }) => {
          const it = get().stock.find((x) => x.id === itemId);
          if (!it || qty <= 0) return;
          set((s) => ({
            stock: s.stock.map((x) =>
              x.id === itemId ? { ...addQty(x, qty), packQty: qty, packPriceCents: cents, active: true } : x,
            ),
            stockMoves: [...s.stockMoves, { id: uid('mv'), itemId, date: today(), kind: 'compra', qty, cents }],
          }));
          if (toFinance && cents > 0) {
            get().addTransaction({
              date: today(),
              kind: 'saida',
              category: 'material',
              description: `${it.name} · ${String(qty).replace('.', ',')} ${it.unit}`,
              amountCents: cents,
            });
          }
        },
        adjustStock: (itemId, delta, reason) => {
          const it = get().stock.find((x) => x.id === itemId);
          if (!it || !delta) return;
          // não deixa o registro dizer que tirou mais do que tinha
          const real = Math.max(delta, -it.qty);
          if (!real) return;
          set((s) => ({
            stock: s.stock.map((x) => (x.id === itemId ? addQty(x, real) : x)),
            stockMoves: [...s.stockMoves, { id: uid('mv'), itemId, date: today(), kind: 'ajuste', qty: real, reason }],
          }));
        },

        addBlock: (b) => set((s) => ({ blocks: [...s.blocks, { ...b, id: uid('bl') }] })),
        updateBlock: (id, patch) => set((s) => ({ blocks: s.blocks.map((b) => (b.id === id ? { ...b, ...patch } : b)) })),
        removeBlock: (id) => set((s) => ({ blocks: s.blocks.filter((b) => b.id !== id) })),

        resetDemo: () => set(freshData()),
      };
    },
    {
      name: 'mimo-v1',
      version: 2,
      storage: createJSONStorage(() => AsyncStorage),
      // v1 usava ids legíveis ('ag-xyz'); o banco usa uuid.
      migrate: (persisted, version) => {
        const st = persisted as Partial<MimoState>;
        return (version < 2 ? remapIds(st, randomUUID) : st) as MimoState;
      },
    },
  ),
);

export { totalCents };
