import { remapIds, type Collections } from './ids';
import type { FixedCost, Service, Settings, StockItem } from './types';

// Conta nova nasce em branco (blankData). Os dados da Milena, da tabela do
// flyer, ficam como exemplo para os testes e para reconhecer aparelhos que ainda
// têm o começo antigo do app.

export const BLANK_SETTINGS: Settings = {
  businessName: '',
  ownerName: '',
  hours: {},
  slotStepMin: 30,
  depositPercent: 30,
  refundNoticeHours: 48,
};

export const SEED_SETTINGS: Settings = {
  businessName: 'MIHMAKEUPS',
  ownerName: 'Milena',
  hours: {
    2: { openMin: 9 * 60, closeMin: 19 * 60, lunchStartMin: 12 * 60, lunchEndMin: 13 * 60 },
    3: { openMin: 9 * 60, closeMin: 19 * 60, lunchStartMin: 12 * 60, lunchEndMin: 13 * 60 },
    4: { openMin: 9 * 60, closeMin: 19 * 60, lunchStartMin: 12 * 60, lunchEndMin: 13 * 60 },
    5: { openMin: 9 * 60, closeMin: 19 * 60, lunchStartMin: 12 * 60, lunchEndMin: 13 * 60 },
    6: { openMin: 8 * 60, closeMin: 18 * 60, lunchStartMin: 12 * 60, lunchEndMin: 13 * 60 },
  },
  slotStepMin: 30,
  depositPercent: 30,
  refundNoticeHours: 48,
};

export const SEED_STOCK: StockItem[] = [
  { id: 'st-henna', name: 'Henna para sobrancelha', unit: 'g', packQty: 2, packPriceCents: 4500, qty: 2, minQty: 0.5 },
  { id: 'st-cera', name: 'Cera fria (folhas)', unit: 'un', packQty: 20, packPriceCents: 1800, qty: 20, minQty: 5 },
  { id: 'st-base', name: 'Base líquida', unit: 'ml', packQty: 30, packPriceCents: 9000, qty: 30, minQty: 5 },
];

export const SEED_SERVICES: Service[] = [
  { id: 'sv-design', name: 'Design de sobrancelha', category: 'sobrancelha', priceCents: 3500, durationMin: 30, materials: [], active: true,
    aftercare: 'Evite maquiagem e sol direto na região por 24h.' },
  { id: 'sv-henna', name: 'Design + henna', category: 'sobrancelha', priceCents: 4500, durationMin: 45, materials: [{ itemId: 'st-henna', qtyPerUse: 0.1 }], active: true,
    aftercare: 'Não molhe a sobrancelha por 12h e evite esfoliar por 3 dias.' },
  { id: 'sv-buco', name: 'Buço (cera fria)', category: 'depilacao', priceCents: 1200, durationMin: 15, materials: [{ itemId: 'st-cera', qtyPerUse: 1 }], active: true },
  { id: 'sv-spa-sob', name: 'Spa de sobrancelhas', category: 'spa', priceCents: 2500, durationMin: 20, materials: [], active: true },
  { id: 'sv-spa-lab', name: 'Spa dos lábios', category: 'spa', priceCents: 2500, durationMin: 20, materials: [], active: true },
  { id: 'sv-mk-simples', name: 'Maquiagem simples', category: 'maquiagem', priceCents: 10000, durationMin: 60, materials: [{ itemId: 'st-base', qtyPerUse: 1 }], active: true },
  { id: 'sv-mk-social', name: 'Maquiagem social', category: 'maquiagem', priceCents: 14000, durationMin: 75, materials: [{ itemId: 'st-base', qtyPerUse: 1.5 }], active: true },
  { id: 'sv-mk-glam', name: 'Maquiagem glam', category: 'maquiagem', priceCents: 17000, durationMin: 90, materials: [{ itemId: 'st-base', qtyPerUse: 1.5 }], active: true },
  { id: 'sv-auto', name: 'Automaquiagem (curso)', category: 'curso', priceCents: 21000, durationMin: 180, materials: [], active: true },
];

export const SEED_FIXED_COSTS: FixedCost[] = [
  { id: 'fc-das', name: 'DAS do MEI', amountCents: 7600, dueDay: 20, remind: true },
  { id: 'fc-internet', name: 'Internet', amountCents: 10000, dueDay: 10, remind: true },
];

type Data = Collections & { settings: Settings };

export const blankData = (): Data => ({
  settings: BLANK_SETTINGS,
  services: [],
  clients: [],
  appointments: [],
  transactions: [],
  fixedCosts: [],
  stock: [],
  stockMoves: [],
  blocks: [],
  vouchers: [],
  voucherUses: [],
  loyaltyRewards: [],
  coupons: [],
  couponUses: [],
});

/** Dados da Milena com ids novos (testes e demonstração). */
export const demoData = (newId: () => string): Data =>
  remapIds({ ...blankData(), settings: SEED_SETTINGS, services: SEED_SERVICES, fixedCosts: SEED_FIXED_COSTS, stock: SEED_STOCK }, newId);

/** O aparelho só tem o começo antigo do app, sem nada que ela tenha registrado? */
export function isUntouchedSeed(d: Pick<Data, 'settings' | 'clients' | 'appointments' | 'transactions'>): boolean {
  return d.settings.businessName === SEED_SETTINGS.businessName && !d.clients.length && !d.appointments.length && !d.transactions.length;
}
