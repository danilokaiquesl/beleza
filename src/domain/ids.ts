import type {
  Appointment,
  Block,
  Client,
  Coupon,
  CouponUse,
  FixedCost,
  LoyaltyReward,
  Service,
  StockItem,
  StockMove,
  Transaction,
  Voucher,
  VoucherUse,
} from './types';

// Os ids viram chave primária no Supabase (uuid). Dados antigos do aparelho e o
// seed usavam ids legíveis ('sv-design', 'ag-xyz'); remapIds troca todos por
// uuid e corrige as referências entre eles.

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(id: string): boolean {
  return UUID_RE.test(id);
}

export interface Collections {
  services: Service[];
  clients: Client[];
  appointments: Appointment[];
  transactions: Transaction[];
  fixedCosts: FixedCost[];
  stock: StockItem[];
  blocks: Block[];
  stockMoves: StockMove[];
  // nasceram com uuid: não precisam de remapIds
  vouchers: Voucher[];
  voucherUses: VoucherUse[];
  loyaltyRewards: LoyaltyReward[];
  coupons: Coupon[];
  couponUses: CouponUse[];
}

export function remapIds<T extends Partial<Collections>>(data: T, newId: () => string): T {
  const map = new Map<string, string>();
  const fix = (id: string) => {
    if (isUuid(id)) return id;
    let n = map.get(id);
    if (!n) {
      n = newId();
      map.set(id, n);
    }
    return n;
  };
  const opt = (id?: string) => (id == null ? id : fix(id));

  return {
    ...data,
    ...(data.stock && { stock: data.stock.map((s) => ({ ...s, id: fix(s.id) })) }),
    ...(data.services && {
      services: data.services.map((s) => ({
        ...s,
        id: fix(s.id),
        materials: s.materials.map((m) => ({ ...m, itemId: fix(m.itemId) })),
      })),
    }),
    ...(data.clients && { clients: data.clients.map((c) => ({ ...c, id: fix(c.id) })) }),
    ...(data.appointments && {
      appointments: data.appointments.map((a) => ({
        ...a,
        id: fix(a.id),
        clientId: fix(a.clientId),
        serviceIds: a.serviceIds.map(fix),
      })),
    }),
    ...(data.transactions && {
      transactions: data.transactions.map((t) => ({ ...t, id: fix(t.id), appointmentId: opt(t.appointmentId) })),
    }),
    ...(data.fixedCosts && { fixedCosts: data.fixedCosts.map((c) => ({ ...c, id: fix(c.id) })) }),
    ...(data.blocks && { blocks: data.blocks.map((b) => ({ ...b, id: fix(b.id) })) }),
    ...(data.stockMoves && {
      stockMoves: data.stockMoves.map((m) => ({ ...m, id: fix(m.id), itemId: fix(m.itemId), appointmentId: opt(m.appointmentId) })),
    }),
  };
}
