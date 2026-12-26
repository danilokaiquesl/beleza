import { totalCents } from '@/domain/booking';
import { clientStats } from '@/domain/clients';
import { returnDays } from '@/domain/returns';
import { couponState } from '@/domain/coupons';
import { hhmm } from '@/domain/dates';
import { DAY_NAMES, describeDay, WEEK_ORDER } from '@/domain/hours';
import type { SpecialRequest } from '@/domain/special';
import type { ISODate, PayMethod } from '@/domain/types';
import { voucherBalance, voucherState, voucherTitle } from '@/domain/vouchers';
import type { Cell, SheetData } from '@/domain/xlsx';
import type { AppData } from '@/sync/rows';
import { DEPOSIT, METHODS, STATUS } from '@/ui/appt';

// "Exportar meus dados": o que o app guarda, em abas que dá para ler e abrir em
// outro sistema. Funções puras; quem busca e salva é src/lib/exportData.ts.

/** O que só existe na nuvem. Lista vazia ou null = não tem ou o banco ainda não tem a tabela. */
export interface CloudData {
  link: Record<string, unknown> | null;
  /** aparência da página da cliente (tabela link_sites) */
  site: Record<string, unknown> | null;
  zones: { name: string; travel_min: number; fee_cents: number }[];
  specials: SpecialRequest[];
}

export const NO_CLOUD: CloudData = { link: null, site: null, zones: [], specials: [] };

const yes = (v: boolean | undefined) => (v ? 'Sim' : 'Não');
const money = (cents: number | undefined): Cell => (cents == null ? null : { cents });
const day = (date: ISODate | undefined): Cell => (date ? { date } : null);
const stamp = (iso: string | undefined): Cell => {
  const t = iso ? new Date(iso) : null;
  return t && !Number.isNaN(t.getTime()) ? t.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : null;
};
const method = (m: PayMethod | undefined) => METHODS.find((x) => x.value === m)?.label;
const place = (p: 'salao' | 'domicilio') => (p === 'domicilio' ? 'Domicílio' : 'No espaço');

const LINK_LABELS: Record<string, string> = {
  slug: 'Endereço do link',
  enabled: 'Link ligado',
  address: 'Endereço do espaço',
  about: 'Sobre',
  ask_deposit: 'Pede sinal',
  home_service: 'Atende em casa',
  days_ahead: 'Dias abertos para a frente',
  min_notice_min: 'Antecedência mínima (min)',
  accept_special: 'Aceita horário especial',
  travel_mode: 'Taxa de deslocamento por',
  km_fee_cents: 'Valor do km (centavos)',
  km_min_fee_cents: 'Taxa mínima (centavos)',
  km_round_trip: 'Cobra ida e volta',
  km_max: 'Limite de km',
  base_label: 'De onde sai',
  color: 'Cor da página',
  font: 'Letra da página',
  bio: 'Texto de apresentação',
  instagram: 'Instagram',
  tiktok: 'TikTok',
  facebook: 'Facebook',
  youtube: 'YouTube',
  website: 'Site',
  show_whatsapp: 'Mostra o WhatsApp',
  whatsapp_text: 'Mensagem do WhatsApp',
  show_hours: 'Mostra os horários',
};
const INTERNAL = new Set(['business_id', 'id', 'created_at', 'updated_at', 'base_lat', 'base_lng', 'cover_path', 'avatar_path']);

/** Uma linha por campo. Campo novo do banco aparece mesmo sem nome bonito aqui. */
function fields(row: Record<string, unknown> | null): Cell[][] {
  return Object.entries(row ?? {})
    .filter(([k, v]) => !INTERNAL.has(k) && v != null && v !== '')
    .map(([k, v]) => [
      LINK_LABELS[k] ?? k.replace(/_/g, ' '),
      typeof v === 'boolean' ? yes(v) : typeof v === 'object' ? JSON.stringify(v) : (v as string | number),
    ]);
}

export function exportSheets(data: AppData, cloud: CloudData, email: string | undefined, today: ISODate): SheetData[] {
  const clients = new Map(data.clients.map((c) => [c.id, c.name]));
  const services = new Map(data.services.map((s) => [s.id, s.name]));
  const items = new Map(data.stock.map((i) => [i.id, i]));
  const vouchers = new Map(data.vouchers.map((v) => [v.id, v.code]));
  const coupons = new Map(data.coupons.map((c) => [c.id, c.code]));
  const appts = new Map(data.appointments.map((a) => [a.id, a]));
  const names = (ids: string[]) => ids.map((id) => services.get(id) ?? 'Serviço').join(' + ');
  /** "Ana Souza, 16/12/2026" não cabe numa célula de data: vai em duas */
  const visit = (id: string | undefined): [Cell, Cell] => {
    const a = id ? appts.get(id) : undefined;
    return a ? [clients.get(a.clientId), day(a.date)] : [null, null];
  };
  const s = data.settings;

  // Uma entrada por coleção: coleção nova no app sem aba aqui não passa no typecheck.
  const byCollection: Record<Exclude<keyof AppData, 'settings'>, SheetData> = {
    clients: {
      name: 'Clientes',
      head: ['Nome', 'WhatsApp', 'Instagram', 'Aniversário', 'Etiquetas', 'Observações', 'Alergias', 'Menor de idade', 'Responsável', 'Cliente desde', 'Situação', 'Inativada em', 'Motivo', 'Veio pelo link', 'Aceita promoções', 'Autoriza fotos', 'Autoriza guardar alergias', 'Respondeu em', 'Visitas', 'Total gasto', 'Última visita', 'Faltas', 'Chamada de volta em'],
      rows: [...data.clients]
        .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
        .map((c) => {
          const st = clientStats(c.id, data.appointments, today);
          // sem resposta da cliente é diferente de "não"
          const answer = (v: boolean | undefined) => (c.consentAt || v ? yes(v) : 'Não respondeu');
          return [c.name, c.phone, c.instagram, day(c.birthday), c.tags?.join(', '), c.notes, c.allergies, yes(c.isMinor), c.guardianName, day(c.createdAt), c.active ? 'Ativa' : 'Inativa', day(c.inactivatedAt), c.inactivationReason, yes(c.source === 'link'), answer(c.marketingOptIn), answer(c.photoOptIn), answer(c.healthConsent), stamp(c.consentAt), st.visits, money(st.ltvCents), day(st.lastVisit), st.noShows, day(c.called?.date)];
        }),
    },
    appointments: {
      name: 'Atendimentos',
      head: ['Data', 'Início', 'Duração (min)', 'Cliente', 'Serviços', 'Situação', 'Local', 'Endereço', 'Ida (min)', 'Serviços (R$)', 'Deslocamento (R$)', 'Desconto (R$)', 'Total (R$)', 'Sinal (R$)', 'Situação do sinal', 'Chegou', 'Terminou', 'Observações', 'Marcado em', 'Veio pelo link'],
      rows: [...data.appointments]
        .sort((a, b) => a.date.localeCompare(b.date) || a.startMin - b.startMin)
        .map((a) => [day(a.date), hhmm(a.startMin), a.durationMin, clients.get(a.clientId), names(a.serviceIds), STATUS[a.status].label, place(a.place), a.address, a.travelMin, money(a.servicesCents), money(a.travelFeeCents), money(a.discountCents), money(totalCents(a)), money(a.depositCents), DEPOSIT[a.depositStatus], a.arrivedAtMin == null ? null : hhmm(a.arrivedAtMin), a.finishedAtMin == null ? null : hhmm(a.finishedAtMin), a.notes, day(a.createdAt), yes(a.source === 'link')]),
    },
    transactions: {
      name: 'Financeiro',
      head: ['Data', 'Tipo', 'Categoria', 'Descrição', 'Valor (R$)', 'Forma de pagamento'],
      rows: [...data.transactions]
        .sort((a, b) => a.date.localeCompare(b.date))
        // saída negativa: somar a coluna dá o resultado do período
        .map((t) => [day(t.date), t.kind === 'entrada' ? 'Entrada' : 'Saída', t.category, t.description, money(t.kind === 'entrada' ? t.amountCents : -t.amountCents), method(t.method)]),
    },
    services: {
      name: 'Serviços',
      head: ['Nome', 'Categoria', 'Preço (R$)', 'A partir de', 'O que está incluso', 'Duração (min)', 'Situação', 'Materiais por uso', 'Cuidados pós', 'Chamar de volta (dias)'],
      rows: data.services.map((x) => [x.name, x.category, money(x.priceCents), yes(x.priceFrom), x.about, x.durationMin, x.active ? 'Ativo' : 'Inativo', x.materials.map((m) => `${items.get(m.itemId)?.name ?? 'Material'}: ${String(m.qtyPerUse).replace('.', ',')} ${items.get(m.itemId)?.unit ?? ''}`.trim()).join('; '), x.aftercare, returnDays(x) ?? 'Não chamar']),
    },
    fixedCosts: {
      name: 'Custos fixos',
      head: ['Nome', 'Valor (R$)', 'Dia do vencimento', 'Avisar'],
      rows: data.fixedCosts.map((c) => [c.name, money(c.amountCents), c.dueDay, yes(c.remind)]),
    },
    stock: {
      name: 'Materiais',
      head: ['Nome', 'Unidade', 'Tem agora', 'Avisar abaixo de', 'Quantidade na embalagem', 'Preço da embalagem (R$)', 'Situação'],
      rows: data.stock.map((i) => [i.name, i.unit, i.qty, i.minQty, i.packQty, money(i.packPriceCents), i.active === false ? 'Inativo' : 'Ativo']),
    },
    stockMoves: {
      name: 'Movimento de materiais',
      head: ['Data', 'Material', 'Tipo', 'Quantidade', 'Motivo', 'Valor (R$)', 'Cliente', 'Data do atendimento'],
      rows: data.stockMoves.map((m) => [day(m.date), items.get(m.itemId)?.name, { baixa: 'Baixa', compra: 'Compra', ajuste: 'Ajuste' }[m.kind], m.qty, m.reason, money(m.cents), ...visit(m.appointmentId)]),
    },
    blocks: {
      name: 'Bloqueios da agenda',
      head: ['Data', 'Das', 'Até', 'Motivo'],
      rows: data.blocks.map((b) => [day(b.date), hhmm(b.startMin), hhmm(b.endMin), b.reason]),
    },
    vouchers: {
      name: 'Vale-mimo',
      head: ['Código', 'Vale', 'Valor (R$)', 'Saldo (R$)', 'Situação', 'Para', 'De', 'Recado', 'Vendido em', 'Vale até', 'Forma de pagamento'],
      rows: data.vouchers.map((v) => [v.code, voucherTitle(v), money(v.amountCents), money(voucherBalance(v, data.voucherUses)), { ativo: 'Ativo', usado: 'Usado', vencido: 'Vencido', cancelado: 'Cancelado' }[voucherState(v, data.voucherUses, today)], v.toName, v.fromName, v.message, day(v.soldAt), day(v.expiresAt), method(v.method)]),
    },
    voucherUses: {
      name: 'Uso dos vales',
      head: ['Data', 'Código do vale', 'Valor usado (R$)', 'Cliente', 'Data do atendimento'],
      rows: data.voucherUses.map((x) => [day(x.date), vouchers.get(x.voucherId), money(x.amountCents), ...visit(x.appointmentId)]),
    },
    loyaltyRewards: {
      name: 'Prêmios de fidelidade',
      head: ['Data', 'Cliente', 'Prêmio', 'Selos usados'],
      rows: data.loyaltyRewards.map((r) => [day(r.date), clients.get(r.clientId), r.reward, r.stamps]),
    },
    coupons: {
      name: 'Cupons',
      head: ['Código', 'Desconto (%)', 'Desconto (R$)', 'Vale até', 'Limite de usos', 'Quem pode usar', 'Vai para quem sumiu', 'Situação', 'Criado em'],
      rows: data.coupons.map((c) => [c.code, c.percent, money(c.amountCents), day(c.expiresAt), c.maxUses, c.firstVisit ? 'Só na primeira visita' : c.oncePerClient ? 'Uma vez por cliente' : 'Sempre que quiser', yes(c.winBack), { ativo: 'Valendo', pausado: 'Pausado', vencido: 'Vencido', esgotado: 'Chegou no limite' }[couponState(c, data.couponUses, data.appointments, today)], day(c.createdAt)]),
    },
    couponUses: {
      name: 'Uso dos cupons',
      head: ['Data', 'Cupom', 'Desconto (R$)', 'Cliente', 'Data do atendimento', 'Situação do atendimento'],
      rows: data.couponUses.map((x) => {
        const a = appts.get(x.appointmentId);
        return [day(x.date), coupons.get(x.couponId), money(x.amountCents), ...visit(x.appointmentId), a && STATUS[a.status].label];
      }),
    },
  };

  const space: SheetData = {
    name: 'Meu espaço',
    head: ['Campo', 'Valor'],
    rows: [
      ['Exportado em', { date: today }],
      ['Conta', email],
      ['Nome do espaço', s.businessName],
      ['Seu nome', s.ownerName],
      ['WhatsApp', s.whatsapp],
      ['Chave Pix', s.pixKey],
      ['Onde atende', s.worksAt && { espaco: 'No espaço', domicilio: 'A domicílio', ambos: 'No espaço e a domicílio' }[s.worksAt]],
      ...WEEK_ORDER.map((d): Cell[] => [DAY_NAMES[d], describeDay(s.hours[d])]),
      ['Tolerância no fim do dia (min)', s.overtimeMin ?? 0],
      ['Sinal sugerido (%)', s.depositPercent],
      ['Devolve o sinal com antecedência de (h)', s.refundNoticeHours],
      ['Cartão fidelidade', s.loyaltyOn ? `${s.loyaltyGoal ?? 10} visitas: ${s.loyaltyReward ?? ''}` : 'Desligado'],
      ['Mensagem de pedido aceito', s.messages?.accepted],
      ['Mensagem de pedido recusado', s.messages?.declined],
      ['Mensagem de desmarque', s.messages?.cancelled],
      ['Mensagem de mudança de horário', s.messages?.moved],
      ['Mensagem de lembrete', s.messages?.reminder],
      ['Mensagem de confirmação', s.msgConfirm],
      ['Mensagem de pós-atendimento', s.msgAftercare],
      ['Mensagem de retorno', s.msgWinback],
    ].filter((r) => r[1] != null && r[1] !== '') as Cell[][],
  };
  const page: SheetData = { name: 'Página da cliente', head: ['Campo', 'Valor'], rows: [...fields(cloud.link), ...fields(cloud.site)] };
  const zones: SheetData = { name: 'Regiões', head: ['Região', 'Ida (min)', 'Taxa (R$)'], rows: cloud.zones.map((z) => [z.name, z.travel_min, money(z.fee_cents)]) };
  const specials: SheetData = {
    name: 'Horários especiais',
    head: ['Pedido em', 'Nome', 'WhatsApp', 'Serviços', 'Dia sugerido', 'Hora', 'Local', 'Endereço', 'Observações', 'Situação'],
    rows: cloud.specials.map((r) => [stamp(r.created_at), r.client_name, r.phone, names(r.service_ids), day(r.date), hhmm(r.start_min), place(r.place), r.address, r.notes, { aberto: 'Aberto', marcado: 'Marcado', recusado: 'Recusado' }[r.status]]),
  };

  const { clients: c, appointments: a, transactions: t, ...rest } = byCollection;
  // as três principais e o espaço vão sempre; as outras, só com conteúdo
  return [c, a, t, ...[...Object.values(rest), specials, zones, page].filter((x) => x.rows.length), space];
}
