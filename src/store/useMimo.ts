import AsyncStorage from '@react-native-async-storage/async-storage';
import { randomUUID } from 'expo-crypto';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { amountDue, depositOnCancel, totalCents } from '@/domain/booking';
import { nowMin, today } from '@/domain/dates';
import { remapIds } from '@/domain/ids';
import { addQty, materialsFor } from '@/domain/stock';
import { SEED_FIXED_COSTS, SEED_SERVICES, SEED_SETTINGS, SEED_STOCK } from '@/domain/seed';
import type {
  Appointment,
  Block,
  Client,
  FixedCost,
  PayMethod,
  Service,
  Settings,
  StockItem,
  StockMove,
  Transaction,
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

  updateSettings: (patch: Partial<Settings>) => void;

  saveService: (s: Service) => void;
  /** "Excluir" serviço = inativar (o histórico continua apontando pra ele) */
  archiveService: (id: string) => void;

  saveClient: (c: Client) => void;
  inactivateClient: (id: string, reason?: string) => void;
  reactivateClient: (id: string) => void;

  book: (a: NewAppointment) => Appointment;
  confirm: (id: string) => void;
  depositReceived: (id: string, method: PayMethod) => void;
  checkIn: (id: string) => void;
  finish: (id: string, method: PayMethod) => void;
  markNoShow: (id: string) => void;
  cancel: (id: string) => void;
  reschedule: (id: string, date: string, startMin: number) => void;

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

/** Dados iniciais com ids novos: cada conta precisa de ids próprios no banco. */
export const freshData = () =>
  remapIds(
    {
      settings: SEED_SETTINGS,
      services: SEED_SERVICES,
      clients: [] as Client[],
      appointments: [] as Appointment[],
      transactions: [] as Transaction[],
      fixedCosts: SEED_FIXED_COSTS,
      stock: SEED_STOCK,
      stockMoves: [] as StockMove[],
      blocks: [] as Block[],
    },
    randomUUID,
  );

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
          patchAppt(id, { depositStatus: 'pago' });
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

        checkIn: (id) => patchAppt(id, { status: 'chegou', arrivedAtMin: nowMin() }),

        // Terminou: recebe o restante e dá baixa no estoque dos serviços feitos.
        finish: (id, method) => {
          const a = find(id);
          if (!a || a.status === 'concluido') return;
          const due = amountDue(a);
          patchAppt(id, { status: 'concluido', finishedAtMin: nowMin(), arrivedAtMin: a.arrivedAtMin ?? a.startMin });
          if (due > 0) {
            get().addTransaction({
              date: today(),
              kind: 'entrada',
              category: 'atendimento',
              description: clientName(a.clientId),
              amountCents: due,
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
            date: today(),
            kind: 'baixa',
            qty: -(uses.get(it.id) ?? 0),
            appointmentId: id,
          }));
          set((s) => ({
            stock: s.stock.map((it) => (uses.has(it.id) ? addQty(it, -(uses.get(it.id) ?? 0)) : it)),
            stockMoves: [...s.stockMoves, ...moves],
          }));
        },

        markNoShow: (id) => {
          const a = find(id);
          if (!a) return;
          patchAppt(id, { status: 'faltou', depositStatus: a.depositStatus === 'pago' ? 'retido' : a.depositStatus });
        },

        cancel: (id) => {
          const a = find(id);
          if (!a) return;
          const dep = depositOnCancel(a, today(), nowMin(), get().settings);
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
        },

        reschedule: (id, date, startMin) => patchAppt(id, { date, startMin, status: 'agendado' }),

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
