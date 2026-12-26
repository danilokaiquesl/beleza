import type {
  Appointment,
  AppointmentPrice,
  Block,
  Client,
  Coupon,
  CouponUse,
  DayHours,
  FixedCost,
  LoyaltyReward,
  ReplyKind,
  Service,
  Settings,
  StockItem,
  StockMove,
  Transaction,
  Voucher,
  VoucherUse,
  Weekday,
} from '@/domain/types';
import { parseDateBR, today } from '@/domain/dates';
import type { Collections } from '@/domain/ids';
import { DEFAULT_GOAL } from '@/domain/loyalty';
import { DEFAULT_VOUCHER_MONTHS } from '@/domain/vouchers';

// Tradução entre o estado do app e as linhas das tabelas do Supabase
// (supabase/migrations). Funções puras: dá pra testar sem rede.

export type Row = Record<string, string | number | boolean | null>;

export interface TableDef {
  table: string;
  /** colunas da chave primária */
  key: string[];
  /** criada por uma migração mais nova (0008, 0015, 0016, 0018, 0019, 0020, 0021): sem ela, os dados ficam só no aparelho */
  optional?: boolean;
}

// Ordem das chaves estrangeiras: grava de cima pra baixo, apaga de baixo pra cima.
export const TABLES: TableDef[] = [
  { table: 'businesses', key: ['id'] },
  { table: 'business_hours', key: ['business_id', 'weekday'] },
  { table: 'stock_items', key: ['id'] },
  { table: 'services', key: ['id'] },
  { table: 'service_materials', key: ['service_id', 'item_id'] },
  { table: 'clients', key: ['id'] },
  { table: 'appointments', key: ['id'] },
  { table: 'appointment_services', key: ['appointment_id', 'service_id'] },
  { table: 'blocks', key: ['id'] },
  { table: 'transactions', key: ['id'] },
  { table: 'fixed_costs', key: ['id'] },
  { table: 'stock_moves', key: ['id'] },
  { table: 'business_extras', key: ['business_id'], optional: true },
  { table: 'gift_vouchers', key: ['id'], optional: true },
  { table: 'voucher_uses', key: ['id'], optional: true },
  { table: 'loyalty_rewards', key: ['id'], optional: true },
  { table: 'coupons', key: ['id'], optional: true },
  { table: 'coupon_uses', key: ['id'], optional: true },
  { table: 'client_tags', key: ['client_id', 'tag'], optional: true },
  { table: 'message_templates', key: ['business_id', 'kind'], optional: true },
  { table: 'appointment_reminders', key: ['appointment_id'], optional: true },
  { table: 'deposit_claims', key: ['appointment_id'], optional: true },
  { table: 'service_returns', key: ['service_id'], optional: true },
  { table: 'client_calls', key: ['client_id'], optional: true },
  { table: 'return_messages', key: ['business_id'], optional: true },
  { table: 'service_details', key: ['service_id'], optional: true },
  { table: 'appointment_prices', key: ['appointment_id', 'service_id'], optional: true },
];

/** Linhas de cada tabela, indexadas pela chave primária. */
export type Snapshot = Record<string, Record<string, Row>>;

export interface AppData extends Collections {
  settings: Settings;
}

/** Data no formato do banco; o que não der pra ler vira null em vez de travar o envio. */
const d = (v: string | undefined | null): string | null => parseDateBR(v) ?? null;
/** Data obrigatória: se vier estragada, usa a de hoje. */
const dReq = (v: string): string => parseDateBR(v, new Date().getFullYear()) ?? today();

const n = <T>(v: T | undefined | null): T | null => (v === undefined ? null : v);
const u = <T>(v: T | null | undefined): T | undefined => (v === null ? undefined : v);

export function rowKey(def: TableDef, row: Row): string {
  return def.key.map((k) => String(row[k])).join('|');
}

export function toSnapshot(data: AppData, businessId: string, ownerId: string): Snapshot {
  const s = data.settings;
  const b = businessId;
  const rows: Record<string, Row[]> = {
    businesses: [
      {
        id: b,
        owner_id: ownerId,
        name: s.businessName,
        owner_name: s.ownerName,
        pix_key: n(s.pixKey),
        slot_step_min: s.slotStepMin,
        // sem a migração 0011 a coluna não existe: só vai depois de ter vindo do banco
        ...(s.overtimeMin != null && { overtime_min: s.overtimeMin }),
        deposit_percent: s.depositPercent,
        refund_notice_hours: s.refundNoticeHours,
        auto_stock: s.autoStock !== false,
        msg_confirm: n(s.msgConfirm),
        msg_aftercare: n(s.msgAftercare),
      },
    ],
    business_hours: Object.entries(s.hours)
      .filter((e): e is [string, DayHours] => !!e[1])
      .map(([wd, h]) => ({
        business_id: b,
        weekday: Number(wd),
        open_min: h.openMin,
        close_min: h.closeMin,
        lunch_start_min: n(h.lunchStartMin),
        lunch_end_min: n(h.lunchEndMin),
      })),
    stock_items: data.stock.map((i) => ({
      id: i.id,
      business_id: b,
      name: i.name,
      unit: i.unit,
      pack_qty: i.packQty,
      pack_price_cents: i.packPriceCents,
      qty: i.qty,
      min_qty: i.minQty,
      active: i.active !== false,
    })),
    services: data.services.map((v) => ({
      id: v.id,
      business_id: b,
      name: v.name,
      category: v.category,
      price_cents: v.priceCents,
      duration_min: v.durationMin,
      aftercare: n(v.aftercare),
      active: v.active,
    })),
    service_materials: data.services.flatMap((v) =>
      v.materials.map((m) => ({ service_id: v.id, item_id: m.itemId, qty_per_use: m.qtyPerUse })),
    ),
    clients: data.clients.map((c) => ({
      id: c.id,
      business_id: b,
      name: c.name,
      phone: c.phone,
      instagram: n(c.instagram),
      birthday: d(c.birthday),
      notes: n(c.notes),
      allergies: n(c.allergies),
      is_minor: c.isMinor ?? false,
      guardian_name: n(c.guardianName),
      active: c.active,
      inactivated_at: d(c.inactivatedAt),
      inactivation_reason: n(c.inactivationReason),
      created_at: dReq(c.createdAt),
    })),
    appointments: data.appointments.map((a) => ({
      id: a.id,
      business_id: b,
      client_id: a.clientId,
      date: dReq(a.date),
      start_min: a.startMin,
      duration_min: a.durationMin,
      place: a.place,
      address: n(a.address),
      travel_min: a.travelMin,
      services_cents: a.servicesCents,
      travel_fee_cents: a.travelFeeCents,
      discount_cents: a.discountCents,
      deposit_cents: a.depositCents,
      deposit_status: a.depositStatus,
      status: a.status,
      arrived_at_min: n(a.arrivedAtMin),
      finished_at_min: n(a.finishedAtMin),
      notes: n(a.notes),
      created_at: dReq(a.createdAt),
    })),
    appointment_services: data.appointments.flatMap((a) =>
      // o mesmo serviço não se repete no banco (chave composta)
      [...new Set(a.serviceIds)].map((sid, i) => ({ appointment_id: a.id, service_id: sid, position: i })),
    ),
    blocks: data.blocks.map((x) => ({
      id: x.id,
      business_id: b,
      date: dReq(x.date),
      start_min: x.startMin,
      end_min: x.endMin,
      reason: n(x.reason),
    })),
    transactions: data.transactions.map((t) => ({
      id: t.id,
      business_id: b,
      date: dReq(t.date),
      kind: t.kind,
      category: t.category,
      description: t.description,
      amount_cents: t.amountCents,
      method: n(t.method),
      appointment_id: n(t.appointmentId),
    })),
    fixed_costs: data.fixedCosts.map((c) => ({
      id: c.id,
      business_id: b,
      name: c.name,
      amount_cents: c.amountCents,
      due_day: c.dueDay,
      remind: c.remind,
    })),
    stock_moves: (data.stockMoves ?? []).map((m) => ({
      id: m.id,
      business_id: b,
      item_id: m.itemId,
      date: dReq(m.date),
      kind: m.kind,
      qty: m.qty,
      reason: n(m.reason),
      cents: n(m.cents),
      appointment_id: n(m.appointmentId),
    })),
    // só cria a linha quando ela mexeu em alguma dessas preferências
    business_extras:
      s.whatsapp || s.worksAt || s.loyaltyOn != null || s.loyaltyGoal || s.loyaltyReward || s.loyaltySince || s.voucherMonths
        ? [
            {
              business_id: b,
              whatsapp: n(s.whatsapp || undefined),
              works_at: n(s.worksAt),
              loyalty_on: !!s.loyaltyOn,
              loyalty_goal: s.loyaltyGoal ?? DEFAULT_GOAL,
              loyalty_reward: n(s.loyaltyReward || undefined),
              loyalty_since: d(s.loyaltySince),
              voucher_months: s.voucherMonths ?? DEFAULT_VOUCHER_MONTHS,
            },
          ]
        : [],
    gift_vouchers: (data.vouchers ?? []).map((v) => ({
      id: v.id,
      business_id: b,
      code: v.code,
      kind: v.kind,
      service_id: n(v.serviceId),
      service_name: n(v.serviceName),
      amount_cents: v.amountCents,
      to_name: v.toName,
      from_name: v.fromName,
      message: n(v.message || undefined),
      color: v.color,
      sold_at: dReq(v.soldAt),
      expires_at: dReq(v.expiresAt),
      method: v.method,
      status: v.status,
    })),
    voucher_uses: (data.voucherUses ?? []).map((x) => ({
      id: x.id,
      business_id: b,
      voucher_id: x.voucherId,
      appointment_id: n(x.appointmentId),
      date: dReq(x.date),
      amount_cents: x.amountCents,
    })),
    loyalty_rewards: (data.loyaltyRewards ?? []).map((x) => ({
      id: x.id,
      business_id: b,
      client_id: x.clientId,
      date: dReq(x.date),
      stamps: x.stamps,
      reward: x.reward,
    })),
    coupons: (data.coupons ?? []).map((c) => ({
      id: c.id,
      business_id: b,
      code: c.code,
      kind: c.kind,
      percent: n(c.percent),
      amount_cents: n(c.amountCents),
      expires_at: d(c.expiresAt),
      max_uses: n(c.maxUses),
      once_per_client: c.oncePerClient,
      first_visit: c.firstVisit,
      win_back: c.winBack,
      active: c.active,
      created_at: dReq(c.createdAt),
    })),
    coupon_uses: (data.couponUses ?? []).map((x) => ({
      id: x.id,
      business_id: b,
      coupon_id: x.couponId,
      appointment_id: x.appointmentId,
      date: dReq(x.date),
      amount_cents: x.amountCents,
    })),
    client_tags: data.clients.flatMap((c) => (c.tags ?? []).map((tag) => ({ business_id: b, client_id: c.id, tag }))),
    message_templates: Object.entries(s.messages ?? {})
      .filter(([, body]) => body.trim())
      .map(([kind, body]) => ({ business_id: b, kind, body })),
    appointment_reminders: data.appointments.flatMap((a) =>
      a.remindedFor ? [{ appointment_id: a.id, business_id: b, date: dReq(a.remindedFor.date), start_min: a.remindedFor.startMin }] : [],
    ),
    deposit_claims: data.appointments.flatMap((a) => (a.depositClaimedAt ? [{ appointment_id: a.id, business_id: b, claimed_at: a.depositClaimedAt }] : [])),
    service_returns: data.services.flatMap((v) => (v.returnDays === undefined ? [] : [{ service_id: v.id, business_id: b, days: v.returnDays }])),
    client_calls: data.clients.flatMap((c) => (c.called ? [{ client_id: c.id, business_id: b, called_on: dReq(c.called.date), times: c.called.times }] : [])),
    return_messages: s.msgWinback?.trim() ? [{ business_id: b, body: s.msgWinback }] : [],
    service_details: data.services.flatMap((v) =>
      v.priceFrom || v.about ? [{ service_id: v.id, business_id: b, price_from: !!v.priceFrom, about: n(v.about || undefined) }] : [],
    ),
    appointment_prices: data.appointments.flatMap((a) =>
      (a.prices ?? []).map((p) => ({ appointment_id: a.id, service_id: p.serviceId, business_id: b, min_cents: p.minCents, final_cents: n(p.finalCents) })),
    ),
  };

  const snap: Snapshot = {};
  for (const def of TABLES) {
    snap[def.table] = {};
    for (const r of rows[def.table]) snap[def.table][rowKey(def, r)] = r;
  }
  return snap;
}

/** Tira da foto as tabelas que o banco ainda não tem, para enviar quando existirem. */
export function withoutTables(snap: Snapshot, missing: Iterable<string>): Snapshot {
  const out = { ...snap };
  for (const t of missing) out[t] = {};
  return out;
}

/** O que fica do aparelho quando a tabela ainda não existe no banco. */
export type LocalOnly = Partial<Pick<AppData, 'settings' | 'services' | 'clients' | 'appointments' | 'vouchers' | 'voucherUses' | 'loyaltyRewards' | 'coupons' | 'couponUses'>>;

/** Linhas cruas vindas do banco → estado do app. */
export function fromRows(raw: Record<string, Row[]>, fallback: Settings, local: LocalOnly = {}): AppData {
  const biz = raw.businesses?.[0];
  const num = (v: unknown) => Number(v);
  const str = (v: unknown) => (v == null ? undefined : String(v));

  const hours: Settings['hours'] = {};
  for (const h of raw.business_hours ?? []) {
    hours[num(h.weekday) as Weekday] = {
      openMin: num(h.open_min),
      closeMin: num(h.close_min),
      lunchStartMin: h.lunch_start_min == null ? undefined : num(h.lunch_start_min),
      lunchEndMin: h.lunch_end_min == null ? undefined : num(h.lunch_end_min),
    };
  }

  const x = raw.business_extras?.[0];
  const extras: Partial<Settings> = !raw.business_extras
    ? pickExtras(local.settings)
    : x
      ? {
          whatsapp: str(x.whatsapp),
          worksAt: str(x.works_at) as Settings['worksAt'],
          loyaltyOn: Boolean(x.loyalty_on),
          loyaltyGoal: num(x.loyalty_goal),
          loyaltyReward: str(x.loyalty_reward),
          loyaltySince: str(x.loyalty_since),
          voucherMonths: num(x.voucher_months),
        }
      : {};

  const messages: Settings['messages'] = raw.message_templates
    ? Object.fromEntries(raw.message_templates.map((m) => [m.kind as ReplyKind, String(m.body)]))
    : local.settings?.messages;

  const msgWinback = raw.return_messages ? str(raw.return_messages[0]?.body) : local.settings?.msgWinback;

  const settings: Settings = biz
    ? {
        businessName: String(biz.name),
        ownerName: String(biz.owner_name ?? ''),
        pixKey: str(biz.pix_key),
        hours,
        slotStepMin: num(biz.slot_step_min),
        ...(biz.overtime_min != null && { overtimeMin: num(biz.overtime_min) }),
        depositPercent: num(biz.deposit_percent),
        refundNoticeHours: num(biz.refund_notice_hours),
        autoStock: biz.auto_stock == null ? true : Boolean(biz.auto_stock),
        msgConfirm: str(biz.msg_confirm),
        msgAftercare: str(biz.msg_aftercare),
        ...(msgWinback && { msgWinback }),
        ...(messages && Object.keys(messages).length > 0 && { messages }),
        ...extras,
      }
    : fallback;

  const materials = new Map<string, Service['materials']>();
  for (const m of raw.service_materials ?? []) {
    const list = materials.get(String(m.service_id)) ?? [];
    list.push({ itemId: String(m.item_id), qtyPerUse: num(m.qty_per_use) });
    materials.set(String(m.service_id), list);
  }

  const apptServices = new Map<string, { id: string; pos: number }[]>();
  for (const r of raw.appointment_services ?? []) {
    const list = apptServices.get(String(r.appointment_id)) ?? [];
    list.push({ id: String(r.service_id), pos: num(r.position) });
    apptServices.set(String(r.appointment_id), list);
  }

  const stock: StockItem[] = (raw.stock_items ?? []).map((i) => ({
    id: String(i.id),
    name: String(i.name),
    unit: String(i.unit),
    packQty: num(i.pack_qty),
    packPriceCents: num(i.pack_price_cents),
    qty: num(i.qty),
    minQty: num(i.min_qty),
    active: i.active == null ? true : Boolean(i.active),
  }));

  // null (não chamar) é diferente de não ter escolhido
  const returns = new Map<string, number | null | undefined>(
    raw.service_returns
      ? raw.service_returns.map((r) => [String(r.service_id), r.days == null ? null : num(r.days)])
      : (local.services ?? []).map((v) => [v.id, v.returnDays]),
  );

  const details = new Map<string, Pick<Service, 'priceFrom' | 'about'>>(
    raw.service_details
      ? raw.service_details.map((r) => [String(r.service_id), { priceFrom: Boolean(r.price_from), about: str(r.about) }])
      : (local.services ?? []).map((v) => [v.id, v]),
  );

  const services: Service[] = (raw.services ?? []).map((v) => ({
    id: String(v.id),
    name: String(v.name),
    category: v.category as Service['category'],
    priceCents: num(v.price_cents),
    ...(details.get(String(v.id))?.priceFrom && { priceFrom: true }),
    ...(details.get(String(v.id))?.about && { about: details.get(String(v.id))!.about }),
    durationMin: num(v.duration_min),
    materials: materials.get(String(v.id)) ?? [],
    aftercare: str(v.aftercare),
    ...(returns.get(String(v.id)) !== undefined && { returnDays: returns.get(String(v.id)) }),
    active: Boolean(v.active),
  }));

  const tags = new Map<string, string[]>();
  if (raw.client_tags) {
    for (const t of raw.client_tags) tags.set(String(t.client_id), [...(tags.get(String(t.client_id)) ?? []), String(t.tag)]);
  } else {
    for (const c of local.clients ?? []) if (c.tags?.length) tags.set(c.id, c.tags);
  }

  const calls = new Map<string, Client['called']>(
    raw.client_calls
      ? raw.client_calls.map((r) => [String(r.client_id), { date: String(r.called_on), times: num(r.times) }])
      : (local.clients ?? []).map((c) => [c.id, c.called]),
  );

  const clients: Client[] = (raw.clients ?? []).map((c) => ({
    id: String(c.id),
    name: String(c.name),
    phone: String(c.phone),
    instagram: str(c.instagram),
    birthday: str(c.birthday),
    notes: str(c.notes),
    ...(tags.has(String(c.id)) && { tags: tags.get(String(c.id))!.sort((x, y) => x.localeCompare(y)) }),
    ...(calls.get(String(c.id)) && { called: calls.get(String(c.id)) }),
    allergies: str(c.allergies),
    isMinor: Boolean(c.is_minor),
    guardianName: str(c.guardian_name),
    createdAt: String(c.created_at),
    active: Boolean(c.active),
    inactivatedAt: str(c.inactivated_at),
    inactivationReason: str(c.inactivation_reason),
    // colunas do link de agendamento (0004): só leitura, o app não envia
    ...(c.source === 'link' && { source: 'link' as const }),
    ...(c.marketing_opt_in != null && { marketingOptIn: Boolean(c.marketing_opt_in) }),
    ...(c.photo_opt_in != null && { photoOptIn: Boolean(c.photo_opt_in) }),
    ...(c.health_consent != null && { healthConsent: Boolean(c.health_consent) }),
    ...(c.consent_at != null && { consentAt: String(c.consent_at) }),
  }));

  const reminded = new Map<string, Appointment['remindedFor']>(
    raw.appointment_reminders
      ? raw.appointment_reminders.map((r) => [String(r.appointment_id), { date: String(r.date), startMin: num(r.start_min) }])
      : (local.appointments ?? []).map((a) => [a.id, a.remindedFor]),
  );

  const claimed = new Map<string, string | undefined>(
    raw.deposit_claims
      ? raw.deposit_claims.map((r) => [String(r.appointment_id), String(r.claimed_at)])
      : (local.appointments ?? []).map((a) => [a.id, a.depositClaimedAt]),
  );

  const prices = new Map<string, AppointmentPrice[]>();
  if (raw.appointment_prices) {
    for (const r of raw.appointment_prices) {
      const p: AppointmentPrice = { serviceId: String(r.service_id), minCents: num(r.min_cents), ...(r.final_cents != null && { finalCents: num(r.final_cents) }) };
      prices.set(String(r.appointment_id), [...(prices.get(String(r.appointment_id)) ?? []), p]);
    }
  } else {
    for (const a of local.appointments ?? []) if (a.prices) prices.set(a.id, a.prices);
  }

  const appointments: Appointment[] = (raw.appointments ?? []).map((a) => ({
    id: String(a.id),
    clientId: String(a.client_id),
    serviceIds: (apptServices.get(String(a.id)) ?? []).sort((x, y) => x.pos - y.pos).map((x) => x.id),
    date: String(a.date),
    startMin: num(a.start_min),
    durationMin: num(a.duration_min),
    place: a.place as Appointment['place'],
    address: str(a.address),
    travelMin: num(a.travel_min),
    servicesCents: num(a.services_cents),
    ...(prices.get(String(a.id))?.length && { prices: prices.get(String(a.id)) }),
    travelFeeCents: num(a.travel_fee_cents),
    discountCents: num(a.discount_cents),
    depositCents: num(a.deposit_cents),
    depositStatus: a.deposit_status as Appointment['depositStatus'],
    status: a.status as Appointment['status'],
    arrivedAtMin: u(a.arrived_at_min as number | null),
    finishedAtMin: u(a.finished_at_min as number | null),
    notes: str(a.notes),
    createdAt: String(a.created_at),
    ...(a.source === 'link' && { source: 'link' as const }),
    ...(reminded.get(String(a.id)) && { remindedFor: reminded.get(String(a.id)) }),
    ...(claimed.get(String(a.id)) && { depositClaimedAt: claimed.get(String(a.id)) }),
  }));

  const blocks: Block[] = (raw.blocks ?? []).map((x) => ({
    id: String(x.id),
    date: String(x.date),
    startMin: num(x.start_min),
    endMin: num(x.end_min),
    reason: str(x.reason),
  }));

  const transactions: Transaction[] = (raw.transactions ?? []).map((t) => ({
    id: String(t.id),
    date: String(t.date),
    kind: t.kind as Transaction['kind'],
    category: String(t.category),
    description: String(t.description ?? ''),
    amountCents: num(t.amount_cents),
    method: str(t.method) as Transaction['method'],
    appointmentId: str(t.appointment_id),
  }));

  const fixedCosts: FixedCost[] = (raw.fixed_costs ?? []).map((c) => ({
    id: String(c.id),
    name: String(c.name),
    amountCents: num(c.amount_cents),
    dueDay: num(c.due_day),
    remind: Boolean(c.remind),
  }));

  const stockMoves: StockMove[] = (raw.stock_moves ?? []).map((m) => ({
    id: String(m.id),
    itemId: String(m.item_id),
    date: String(m.date),
    kind: m.kind as StockMove['kind'],
    qty: num(m.qty),
    reason: str(m.reason),
    cents: m.cents == null ? undefined : num(m.cents),
    appointmentId: str(m.appointment_id),
  }));

  const vouchers: Voucher[] = raw.gift_vouchers
    ? raw.gift_vouchers.map((v) => ({
        id: String(v.id),
        code: String(v.code),
        kind: v.kind as Voucher['kind'],
        serviceId: str(v.service_id),
        serviceName: str(v.service_name),
        amountCents: num(v.amount_cents),
        toName: String(v.to_name ?? ''),
        fromName: String(v.from_name ?? ''),
        message: str(v.message),
        color: v.color as Voucher['color'],
        soldAt: String(v.sold_at),
        expiresAt: String(v.expires_at),
        method: v.method as Voucher['method'],
        status: v.status as Voucher['status'],
      }))
    : (local.vouchers ?? []);

  const voucherUses: VoucherUse[] = raw.voucher_uses
    ? raw.voucher_uses.map((v) => ({
        id: String(v.id),
        voucherId: String(v.voucher_id),
        appointmentId: str(v.appointment_id),
        date: String(v.date),
        amountCents: num(v.amount_cents),
      }))
    : (local.voucherUses ?? []);

  const loyaltyRewards: LoyaltyReward[] = raw.loyalty_rewards
    ? raw.loyalty_rewards.map((r) => ({
        id: String(r.id),
        clientId: String(r.client_id),
        date: String(r.date),
        stamps: num(r.stamps),
        reward: String(r.reward ?? ''),
      }))
    : (local.loyaltyRewards ?? []);

  const coupons: Coupon[] = raw.coupons
    ? raw.coupons.map((c) => ({
        id: String(c.id),
        code: String(c.code),
        kind: c.kind as Coupon['kind'],
        percent: u(c.percent as number | null),
        amountCents: u(c.amount_cents as number | null),
        expiresAt: str(c.expires_at),
        maxUses: u(c.max_uses as number | null),
        oncePerClient: Boolean(c.once_per_client),
        firstVisit: Boolean(c.first_visit),
        winBack: Boolean(c.win_back),
        active: Boolean(c.active),
        createdAt: String(c.created_at),
      }))
    : (local.coupons ?? []);

  const couponUses: CouponUse[] = raw.coupon_uses
    ? raw.coupon_uses.map((x) => ({
        id: String(x.id),
        couponId: String(x.coupon_id),
        appointmentId: String(x.appointment_id),
        date: String(x.date),
        amountCents: num(x.amount_cents),
      }))
    : (local.couponUses ?? []);

  return { settings, stock, stockMoves, services, clients, appointments, blocks, transactions, fixedCosts, vouchers, voucherUses, loyaltyRewards, coupons, couponUses };
}

function pickExtras(s?: Settings): Partial<Settings> {
  if (!s) return {};
  const { whatsapp, worksAt, loyaltyOn, loyaltyGoal, loyaltyReward, loyaltySince, voucherMonths } = s;
  return { whatsapp, worksAt, loyaltyOn, loyaltyGoal, loyaltyReward, loyaltySince, voucherMonths };
}

export interface TableChanges {
  def: TableDef;
  upserts: Row[];
  deletes: Row[];
}

const same = (a: Row, b: Row) => {
  const ka = Object.keys(a);
  if (ka.length !== Object.keys(b).length) return false;
  return ka.every((k) => a[k] === b[k]);
};

/** O que mudou desde a última sincronização (prev) até agora (next). */
export function diff(prev: Snapshot, next: Snapshot): TableChanges[] {
  return TABLES.map((def) => {
    const p = prev[def.table] ?? {};
    const x = next[def.table] ?? {};
    const upserts = Object.entries(x)
      .filter(([k, r]) => !p[k] || !same(p[k], r))
      .map(([, r]) => r);
    const deletes = Object.entries(p)
      .filter(([k]) => !x[k])
      .map(([, r]) => r);
    return { def, upserts, deletes };
  }).filter((c) => c.upserts.length || c.deletes.length);
}
