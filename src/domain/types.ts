// Modelo de dados do Me Mimei. Valores em dinheiro sempre em centavos (inteiros),
// datas como 'AAAA-MM-DD' e horários como minutos desde a meia-noite.

export type ID = string;
export type Cents = number;
export type ISODate = string; // 'AAAA-MM-DD'

export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6; // 0 = domingo

export interface MaterialUse {
  itemId: ID;
  qtyPerUse: number; // na unidade do item (ml, g, un)
}

export interface Service {
  id: ID;
  name: string;
  category: 'sobrancelha' | 'maquiagem' | 'unhas' | 'cabelo' | 'cilios' | 'depilacao' | 'spa' | 'curso' | 'outro';
  priceCents: Cents; // com priceFrom, o mínimo
  /** mostra "a partir de": o valor final é dito no atendimento (tabela service_details, migração 0021) */
  priceFrom?: boolean;
  /** o que está incluso, embaixo do nome no link (tabela service_details, migração 0021) */
  about?: string;
  durationMin: number;
  materials: MaterialUse[];
  aftercare?: string; // cuidados pós, enviados depois do atendimento
  /** dias para chamar de volta; null = não chamar; ausente = sugestão da categoria (tabela service_returns, migração 0020) */
  returnDays?: number | null;
  active: boolean; // serviço "excluído" fica inativo para não quebrar o histórico
}

export interface Client {
  id: ID;
  name: string;
  phone: string;
  instagram?: string;
  birthday?: ISODate;
  notes?: string;
  tags?: string[]; // etiquetas que a dona criou (tabela client_tags, migração 0016)
  /** última vez que a dona chamou de volta, e quantas seguidas (tabela client_calls, migração 0020) */
  called?: { date: ISODate; times: number };
  allergies?: string; // dado sensível (LGPD): só aparece na ficha
  isMinor?: boolean;
  guardianName?: string;
  createdAt: ISODate;
  // Regra do produto: cliente NUNCA é apagada, só inativada com o histórico guardado.
  active: boolean;
  inactivatedAt?: ISODate;
  inactivationReason?: string;
  // Vindos do link de agendamento (só a cliente muda; o app só lê)
  source?: 'link';
  marketingOptIn?: boolean; // aceitou promoções pelo WhatsApp
  photoOptIn?: boolean; // autorizou fotos do resultado nas redes
  healthConsent?: boolean; // aceitou guardar alergias (dado sensível)
  consentAt?: string; // quando respondeu (ISO)
}

export type Place = 'salao' | 'domicilio';

export type AppointmentStatus =
  | 'agendado'
  | 'confirmado'
  | 'chegou'
  | 'concluido'
  | 'desmarcado'
  | 'faltou';

export type DepositStatus = 'sem_sinal' | 'aguardando' | 'pago' | 'devolvido' | 'retido';

export type PayMethod = 'pix' | 'dinheiro' | 'credito' | 'debito';

/** Serviço "a partir de" num atendimento. Sem finalCents, o valor ainda não foi combinado. */
export interface AppointmentPrice {
  serviceId: ID;
  minCents: Cents; // o preço da tabela quando foi marcado
  finalCents?: Cents;
}

export interface Appointment {
  id: ID;
  clientId: ID;
  serviceIds: ID[];
  date: ISODate;
  startMin: number;
  durationMin: number; // soma dos serviços (sem deslocamento)
  place: Place;
  address?: string;
  travelMin: number; // ida (a volta é igual) — só domicílio
  servicesCents: Cents;
  /** só os serviços "a partir de" (tabela appointment_prices, migração 0021) */
  prices?: AppointmentPrice[];
  travelFeeCents: Cents;
  discountCents: Cents;
  depositCents: Cents;
  depositStatus: DepositStatus;
  status: AppointmentStatus;
  arrivedAtMin?: number;
  finishedAtMin?: number;
  notes?: string;
  createdAt: ISODate;
  /** 'link' = a cliente pediu pelo link de agendamento (o app só lê) */
  source?: 'link';
  /** dia e hora para os quais ela já abriu o lembrete (tabela appointment_reminders, migração 0018) */
  remindedFor?: { date: ISODate; startMin: number };
  /** quando a cliente avisou que pagou o sinal (tabela deposit_claims, migração 0019) */
  depositClaimedAt?: string;
}

export type TxKind = 'entrada' | 'saida';

export interface Transaction {
  id: ID;
  date: ISODate;
  kind: TxKind;
  category: string; // 'atendimento', 'sinal', 'material', 'custo fixo', ...
  description: string;
  amountCents: Cents;
  method?: PayMethod;
  appointmentId?: ID;
}

export interface FixedCost {
  id: ID;
  name: string; // ex.: aluguel, internet, DAS do MEI
  amountCents: Cents;
  dueDay: number; // 1..31
  remind: boolean;
}

export interface StockItem {
  id: ID;
  name: string;
  /** como ela conta: 'doses', 'folhas', 'pares', 'ml', 'g', 'un'... */
  unit: string;
  packQty: number; // quanto vem na embalagem (na unidade do item)
  packPriceCents: Cents; // quanto pagou na embalagem (última compra)
  qty: number; // quanto tem agora
  minQty: number; // avisa quando ficar abaixo
  /** "excluir" material = inativar: o histórico de baixas continua */
  active?: boolean;
}

export type StockMoveKind = 'baixa' | 'compra' | 'ajuste';

/** Toda entrada ou saída de material fica registrada (aba Baixas). */
export interface StockMove {
  id: ID;
  itemId: ID;
  date: ISODate;
  kind: StockMoveKind;
  /** positivo entra, negativo sai (na unidade do item) */
  qty: number;
  /** ajuste manual: perda, vencido, contagem... */
  reason?: string;
  /** compra: quanto pagou */
  cents?: Cents;
  appointmentId?: ID;
}

export interface DayHours {
  openMin: number;
  closeMin: number;
  lunchStartMin?: number;
  lunchEndMin?: number;
}

export interface Block {
  id: ID;
  date: ISODate;
  startMin: number;
  endMin: number;
  reason?: string;
}

/** Respostas prontas: pedido aceito, recusado, desmarque, mudança de horário e lembrete. */
export type ReplyKind = 'accepted' | 'declined' | 'cancelled' | 'moved' | 'reminder';

export interface Settings {
  businessName: string;
  ownerName: string;
  hours: Partial<Record<Weekday, DayHours>>; // dia sem entrada = fechado
  slotStepMin: number;
  /** minutos que o último atendimento pode passar do fechamento (migração 0011; ausente = 0) */
  overtimeMin?: number;
  depositPercent: number; // sinal opcional, descontado no final
  refundNoticeHours: number; // desmarcou com essa antecedência: devolve o sinal
  pixKey?: string;
  /** desconta os materiais ao finalizar um atendimento (padrão: ligado) */
  autoStock?: boolean;
  /** modelo da mensagem de confirmação do horário (vazio: texto padrão) */
  msgConfirm?: string;
  /** modelo da mensagem de pós-atendimento (vazio: texto padrão) */
  msgAftercare?: string;
  /** modelo da mensagem de retorno (tabela return_messages, migração 0020) */
  msgWinback?: string;
  /** modelos das outras mensagens (tabela message_templates, migração 0018) */
  messages?: Partial<Record<ReplyKind, string>>;

  // Tabela business_extras (migração 0008)
  /** WhatsApp do espaço, para a cliente falar com ela pelas páginas públicas */
  whatsapp?: string;
  worksAt?: WorksAt;
  /** cartão fidelidade: um selo por visita concluída a partir de `loyaltySince` */
  loyaltyOn?: boolean;
  loyaltyGoal?: number;
  loyaltyReward?: string;
  loyaltySince?: ISODate;
  /** validade sugerida do Vale-mimo, em meses */
  voucherMonths?: number;
}

export type WorksAt = 'espaco' | 'domicilio' | 'ambos';

/** Vale-mimo: presente pago agora e usado depois, em um serviço ou em um valor. */
export interface Voucher {
  id: ID;
  /** código curto que a pessoa fala ou mostra, ex.: MIMO-7K2F */
  code: string;
  kind: 'servico' | 'valor';
  serviceId?: ID;
  /** nome do serviço na hora da venda (o serviço pode mudar depois) */
  serviceName?: string;
  amountCents: Cents;
  toName: string;
  fromName: string;
  message?: string;
  color: 'vinho' | 'batom' | 'noite';
  soldAt: ISODate;
  expiresAt: ISODate;
  method: PayMethod;
  status: 'ativo' | 'cancelado';
}

/** Cada vez que um vale paga (parte de) um atendimento. */
export interface VoucherUse {
  id: ID;
  voucherId: ID;
  appointmentId?: ID;
  date: ISODate;
  amountCents: Cents;
}

/** Prêmio do cartão fidelidade já entregue. */
export interface LoyaltyReward {
  id: ID;
  clientId: ID;
  date: ISODate;
  /** quantos selos o prêmio gastou (a meta daquele dia) */
  stamps: number;
  reward: string;
}

/** Cupom de desconto que a cliente usa no link ou fala na hora de marcar. */
export interface Coupon {
  id: ID;
  /** letras maiúsculas e números, ex.: VOLTA10 */
  code: string;
  kind: 'percentual' | 'valor';
  percent?: number; // 1..100
  amountCents?: Cents;
  /** último dia para marcar com ele; sem isso, não vence */
  expiresAt?: ISODate;
  /** quantos horários ao todo; sem isso, não tem limite */
  maxUses?: number;
  oncePerClient: boolean;
  firstVisit: boolean;
  /** vai na mensagem de "quem chamar hoje" (um cupom por vez) */
  winBack: boolean;
  /** cupom nunca é apagado, só pausado: o histórico aponta para ele */
  active: boolean;
  createdAt: ISODate;
}

/** O desconto de um atendimento que veio de um cupom. */
export interface CouponUse {
  id: ID;
  couponId: ID;
  appointmentId: ID;
  date: ISODate;
  amountCents: Cents;
}
