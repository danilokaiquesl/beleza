import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { lateness, totalCents } from '@/domain/booking';
import { hhmm, longDay, nowMin, today } from '@/domain/dates';
import { aftercareTips, messageTemplate, usesVar } from '@/domain/messages';
import { brl } from '@/domain/money';
import { codeInNotes, normalizeCode, voucherBalance, voucherState, voucherTitle } from '@/domain/vouchers';
import { dueNow, isOpen, isRescheduled, LOST_DAY, needsOutcome, receivedFor, voucherPaid } from '@/domain/outcome';
import { isRequest } from '@/domain/reminders';
import { awaitsPrice, fromBrl, priceIn } from '@/domain/prices';
import type { Appointment, PayMethod } from '@/domain/types';
import { useMimo } from '@/store/useMimo';
import { useAccount } from '@/sync/engine';
import { confirmAction } from '@/ui/confirm';
import { DEPOSIT, METHODS, statusOf, timeRange } from '@/ui/appt';
import { ApplyCoupon } from '@/ui/coupons';
import { ClientSnapshot } from '@/ui/desk/ClientSnapshot';
import { useDense } from '@/ui/desktop';
import { FinalPriceFields, FinalPriceSheet, useFinalFields, useWithFinals } from '@/ui/FinalPrices';
import { Icon } from '@/ui/Icon';
import { BigTitle, Button, Card, Columns, Empty, Field, Page, Pill, Section, Side, Status, SumLine, st } from '@/ui/kit';
import { DepositSheets, type DepositStep } from '@/ui/DepositSheets';
import { ReplySheets, type Reply } from '@/ui/ReplySheets';
import { Text } from '@/ui/Text';
import { toast } from '@/ui/Toast';
import { C, T } from '@/ui/theme';
import { useClientMessages } from '@/ui/useClientMessages';

export default function Atendimento() {
  const { id, avisar } = useLocalSearchParams<{ id: string; avisar?: string }>();
  const s = useMimo();
  const a = s.appointments.find((x) => x.id === id);
  const { send, remind } = useClientMessages();
  const dense = useDense();
  const [pricing, setPricing] = useState(false);
  const [reply, setReply] = useState<Reply | null>(null);
  const [deposit, setDeposit] = useState<DepositStep | null>(null);
  // aberto pela notificação: o pedido pode ainda não ter chegado neste aparelho
  const loading = useAccount((x) => !x.ready || (!!x.session && (x.status === 'syncing' || (!x.lastSyncAt && x.status === 'off'))));
  const [allergyOpen, setAllergyOpen] = useState(false);
  if (!a) return <Page><Empty text={loading ? 'Buscando o atendimento…' : 'Atendimento não encontrado.'} /></Page>;

  const client = s.clients.find((c) => c.id === a.clientId);
  const open = isOpen(a);
  // falta combinar o valor final de algum serviço "a partir de"
  const loose = awaitsPrice(a);
  const past = needsOutcome(a, today(), nowMin());
  // pedido do link: primeiro ela responde, depois vêm as ações do atendimento
  const request = isRequest(a) && !past;
  // ela avisou pela página do horário; falta conferir no banco
  const claimed = a.depositStatus === 'aguardando' && !!a.depositClaimedAt;
  const allergies = client?.allergies?.trim();
  const status = statusOf(a);
  const due = dueNow(a, s.transactions, s.voucherUses);
  const byVoucher = voucherPaid(a.id, s.voucherUses);
  const lost = receivedFor(a.id, s.transactions.filter((t) => t.category === LOST_DAY));
  // tocou em "chegou" bem depois do horário: pergunta a hora em vez de supor atraso
  const arrivedLate = a.date === today() && nowMin() - a.startMin > 5;
  const adjust = () => router.push({ pathname: '/acertar', params: { id: a.id } });
  const didNotCome = () => router.push({ pathname: '/nao-veio', params: { id: a.id } });
  const late = lateness(a);
  // o desconto do cupom aparece com o código; o que sobrar é ajuste dela
  const couponUse = s.couponUses.find((u) => u.appointmentId === a.id);
  const coupon = s.coupons.find((c) => c.id === couponUse?.couponId);
  const otherDiscount = a.discountCents - (couponUse?.amountCents ?? 0);
  const chosen = s.services.filter((x) => a.serviceIds.includes(x.id));

  // Textos vêm de Ajustes > Mensagens (ou o padrão, se ela não mudou).
  // Se o texto depende dos cuidados e nenhum serviço tem cuidados, não há o que mandar.
  const canAftercare = !!aftercareTips(a, s.services) || !usesVar(messageTemplate(s.settings, 'aftercare'), 'cuidados');

  const chips = (
          <View style={st.wrap}>
            <Status label={status.label} tone={status.tone} />
            {a.source === 'link' ? <Status label="Pedido pelo link" tone="info" /> : null}
            {a.depositCents > 0 ? <Status label={claimed ? `Avisou que pagou ${brl(a.depositCents)}` : `${DEPOSIT[a.depositStatus]} ${brl(a.depositCents)}`} tone={a.depositStatus === 'pago' ? 'ok' : 'warn'} /> : null}
            {late > 0 ? <Status label={`Chegou ${late} min atrasada`} tone="warn" /> : null}
            {allergies && !dense ? (
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded: allergyOpen }}
                hitSlop={10}
                onPress={() => setAllergyOpen(!allergyOpen)}
                style={({ pressed }) => [local.allergy, pressed && { opacity: 0.6 }]}
              >
                <Text style={{ fontSize: 12.5, fontWeight: '600', color: C.warn.fg }}>Tem alergia</Text>
                <View style={allergyOpen && { transform: [{ rotate: '90deg' }] }}>
                  <Icon name="chev" size={13} color={C.warn.fg} />
                </View>
              </Pressable>
            ) : null}
          </View>
  );

  return (
    <Page wide title={client?.name}>
      <Columns gap={dense ? 20 : 24}>
        {dense ? null : (
        <View style={{ gap: 8 }}>
          <Text style={T.display}>{client?.name ?? 'Cliente'}</Text>
          <Text style={T.sub}>
            {longDay(a.date)} · {timeRange(a)}
            {a.place === 'domicilio' ? ` · domicílio${a.address ? ` (${a.address})` : ''}` : ''}
          </Text>
          {chips}
          {allergies && allergyOpen ? (
            <View style={local.allergyBox}>
              <Text style={{ fontSize: 15, lineHeight: 22, color: C.warn.fg }}>{allergies}</Text>
            </View>
          ) : null}
        </View>
        )}

        <Card style={dense ? { gap: 8, padding: 20 } : { gap: 8 }}>
          {dense ? (
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 16, paddingBottom: 14, marginBottom: 6, borderBottomWidth: 1, borderBottomColor: C.lineSoft }}>
              <View style={{ flex: 1, gap: 2 }}>
                <BigTitle>{longDay(a.date).replace(/^./, (l) => l.toUpperCase())}, {timeRange(a)}</BigTitle>
                <Text style={T.sub}>{a.place === 'domicilio' ? `Na casa dela${a.address ? `, ${a.address}` : ''}` : 'No seu espaço'}</Text>
              </View>
              {chips}
            </View>
          ) : null}
          {chosen.map((x) => (
            <SumLine key={x.id} label={x.name} value={fromBrl(priceIn(a, x), loose && a.prices?.some((p) => p.serviceId === x.id && p.finalCents == null))} />
          ))}
          {a.travelFeeCents > 0 ? <SumLine label="Deslocamento" value={brl(a.travelFeeCents)} /> : null}
          {couponUse ? <SumLine label={`Cupom ${coupon?.code ?? ''}`.trim()} value={`−${brl(couponUse.amountCents)}`} /> : null}
          {otherDiscount < 0 ? <SumLine label="Acréscimo" value={brl(-otherDiscount)} /> : null}
          {otherDiscount > 0 ? <SumLine label="Desconto" value={`−${brl(otherDiscount)}`} /> : null}
          <SumLine bold label="Total" value={fromBrl(totalCents(a), loose)} />
          {a.depositStatus === 'pago' ? <SumLine label="Sinal já pago" value={`−${brl(a.depositCents)}`} /> : null}
          {lost > 0 ? <SumLine label={a.status === 'concluido' ? 'Já tinha pago' : 'Recebido pelo horário perdido'} value={brl(lost)} /> : null}
          {byVoucher > 0 ? <SumLine label="Pago com vale" value={`−${brl(byVoucher)}`} /> : null}
          {open ? <SumLine bold label="Falta receber" value={fromBrl(due, loose)} /> : null}
          {open && a.prices?.length && !(loose && a.status === 'chegou') ? (
            <View style={{ marginTop: 6 }}>
              <Button small kind="secondary" label={loose ? 'Combinar valor final' : 'Mudar valor final'} onPress={() => setPricing(true)} />
            </View>
          ) : null}
          {a.notes ? <Text style={[T.sub, { marginTop: 4 }]}>{a.notes}</Text> : null}
        </Card>

        {a.status === 'desmarcado' && a.depositStatus === 'pago' ? (
          <Card style={{ gap: 12 }}>
            <Text style={T.title}>Sinal de {brl(a.depositCents)} a resolver</Text>
            <Text style={T.sub}>Ela desmarcou dentro do prazo combinado para receber de volta. Marque o que você fez para o Financeiro ficar certo.</Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1 }}><Button label="Devolvi o Pix" onPress={() => s.resolveDeposit(a.id, 'devolvido')} /></View>
              <View style={{ flex: 1 }}><Button kind="secondary" label="Ficou comigo" onPress={() => s.resolveDeposit(a.id, 'retido')} /></View>
            </View>
          </Card>
        ) : null}

        {dense && client ? <ClientSnapshot client={client} except={a.id} /> : null}

        <Side>
        {open && !dense ? <ApplyCoupon appt={a} /> : null}
        {open && !dense ? <PayWithVoucher id={a.id} suggested={codeInNotes(a.notes)} /> : null}
        </Side>

        <Side>
        {open ? (
          <Section title={past ? 'Como foi?' : request ? 'Responder ao pedido' : 'Ações'}>
            {a.depositStatus === 'aguardando' ? (
              <Button
                kind={claimed && !past ? 'primary' : 'secondary'}
                icon="check"
                label={`Recebi o Pix do sinal (${brl(a.depositCents)})`}
                onPress={() => {
                  if (past) return s.depositReceived(a.id, 'pix');
                  s.depositArrived(a.id);
                  if (a.status === 'agendado') setReply('aceito');
                }}
              />
            ) : null}
            {claimed && !past ? (
              <Button kind="secondary" label="O Pix ainda não caiu" onPress={() => setDeposit('faltou')} />
            ) : null}
            {request ? (
              <>
                <Button
                  kind={claimed ? 'secondary' : 'primary'}
                  icon="check"
                  label="Aceitar pedido"
                  onPress={() => {
                    s.confirm(a.id);
                    setReply('aceito');
                  }}
                />
                <Button kind="secondary" label="Não consigo atender" onPress={() => setReply('recusar')} />
              </>
            ) : null}
            {a.status === 'agendado' && !past && !request ? (
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <View style={{ flex: 1 }}><Button kind="secondary" icon="wa" label="Lembrar" onPress={() => remind(a)} /></View>
                <View style={{ flex: 1 }}><Button kind="secondary" icon="check" label="Confirmou" onPress={() => s.confirm(a.id)} /></View>
              </View>
            ) : null}
            {past ? (
              <>
                <Text style={T.sub}>O horário marcado já passou. Conte o que aconteceu; dá para colocar as horas certas.</Text>
                <Button label="Atendi" icon="check" onPress={adjust} />
              </>
            ) : null}
            {!past && !request && a.status !== 'chegou' ? (
              arrivedLate ? (
                <Card style={{ gap: 12 }}>
                  <Text style={T.title}>Que horas ela chegou?</Text>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <View style={{ flex: 1 }}><Button kind="secondary" label={`Às ${hhmm(a.startMin)}`} onPress={() => s.checkIn(a.id, a.startMin)} /></View>
                    <View style={{ flex: 1 }}><Button kind="secondary" label={`Agora, ${hhmm(nowMin())}`} onPress={() => s.checkIn(a.id)} /></View>
                  </View>
                </Card>
              ) : (
                <Button label="Cliente chegou" onPress={() => s.checkIn(a.id)} />
              )
            ) : null}
            {!past && a.status === 'chegou' ? <Closing a={a} onAdjust={adjust} /> : null}
            <Button kind={past ? 'secondary' : 'ghost'} label={request || a.date > today() ? 'Remarcar' : 'Não veio ou remarcou'} onPress={didNotCome} />
            {request ? null : <Button kind="danger" label="Desmarcar" onPress={() => setReply('desmarcar')} />}
          </Section>
        ) : null}
        </Side>

        <Side>
        {a.status === 'concluido' ? (
          <Section title="Depois do atendimento">
            {a.arrivedAtMin != null && a.finishedAtMin != null ? (
              <Text style={T.sub}>Chegou {hhmm(a.arrivedAtMin)} · terminou {hhmm(a.finishedAtMin)}</Text>
            ) : null}
            <Button kind="ghost" icon="clock" label="Corrigir dia ou horas" onPress={adjust} />
            {canAftercare ? <Button kind="secondary" icon="wa" label="Enviar mensagem pós-atendimento" onPress={() => send('aftercare', a)} /> : null}
            <Button kind="secondary" icon="star" label="Post de antes e depois" onPress={() => router.push({ pathname: '/criar/antes-depois', params: { appt: a.id } })} />
            <Button kind="secondary" icon="plus" label="Marcar a próxima" onPress={() => router.push({ pathname: '/novo-horario', params: { clientId: a.clientId } })} />
          </Section>
        ) : null}
        </Side>

        <Side>
        {a.status === 'faltou' || a.status === 'desmarcado' ? (
          <Section title={isRescheduled(a) ? 'Remarcado' : 'Não aconteceu'}>
            {a.status === 'faltou' ? <Button kind="secondary" label="Na verdade, ela veio" onPress={adjust} /> : null}
            <Button
              kind="secondary"
              label={a.status === 'faltou' ? 'Remarcou ou pagou algum valor' : 'Lançar valor recebido'}
              onPress={didNotCome}
            />
          </Section>
        ) : null}
        </Side>

        <Side>
        {open && dense ? <ApplyCoupon appt={a} /> : null}
        {open && dense ? <PayWithVoucher id={a.id} suggested={codeInNotes(a.notes)} /> : null}
        {client && !dense ? <Button kind="ghost" label="Ver ficha da cliente" onPress={() => router.push(`/cliente/${client.id}`)} /> : null}
        </Side>
      </Columns>
      {a.depositStatus === 'aguardando' ? <DepositSheets appt={a} step={deposit} onStep={(x) => setDeposit(x === 'conferir' ? null : x)} /> : null}
      {a.prices?.length ? <FinalPriceSheet appt={a} visible={pricing} onClose={() => setPricing(false)} /> : null}
      <ReplySheets
        appt={a}
        name={client?.name ?? 'cliente'}
        open={reply ?? (avisar === 'mudou' && open ? 'mudou' : null)}
        onClose={() => {
          setReply(null);
          if (avisar) router.setParams({ avisar: undefined });
        }}
      />
    </Page>
  );
}

const local = StyleSheet.create({
  allergy: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 8, backgroundColor: C.warn.bg },
  allergyBox: { paddingHorizontal: 14, paddingVertical: 12, borderRadius: 14, backgroundColor: C.warn.bg },
});

/** Terminar e receber. Se falta o valor final de algum serviço, ele é dito aqui, já com o mínimo. */
function Closing({ a, onAdjust }: { a: Appointment; onAdjust: () => void }) {
  const finish = useMimo((s) => s.finish);
  const [method, setMethod] = useState<PayMethod>('pix');
  const loose = awaitsPrice(a);
  const fields = useFinalFields((a.prices ?? []).filter((p) => p.finalCents == null));
  const { appt, due } = useWithFinals(a, fields.finals);
  return (
    <Card style={{ gap: 12 }}>
      <Text style={T.title}>{loose ? 'Terminar e receber' : due > 0 ? `Terminar e receber ${brl(due)}` : 'Já está tudo pago'}</Text>
      {loose ? (
        <>
          <FinalPriceFields fields={fields} />
          <View style={{ gap: 4 }}>
            <SumLine label="Total" value={brl(totalCents(appt))} />
            {a.depositStatus === 'pago' ? <SumLine label="Sinal já pago" value={`−${brl(a.depositCents)}`} /> : null}
          </View>
        </>
      ) : null}
      {due > 0 ? (
        <View style={st.wrap}>
          {METHODS.map((m) => (
            <Pill key={m.value} label={m.label} selected={method === m.value} onPress={() => setMethod(m.value)} />
          ))}
        </View>
      ) : null}
      <Button
        label={loose && due > 0 ? `Terminou, recebi ${brl(due)}` : 'Terminou'}
        icon="check"
        disabled={!fields.finals}
        onPress={() => finish(a.id, method, fields.finals ?? {})}
      />
      <Button kind="ghost" label="Acertar horas ou valor" onPress={onAdjust} />
    </Card>
  );
}

/** Usar um Vale-mimo neste atendimento: escolhe pelo código ou aceita o que veio no pedido. */
function PayWithVoucher({ id, suggested }: { id: string; suggested?: string }) {
  const { vouchers, voucherUses, payWithVoucher, releaseVouchers } = useMimo();
  const [asking, setAsking] = useState(!!suggested);
  const [code, setCode] = useState(suggested ?? '');
  const [err, setErr] = useState('');
  const uses = voucherUses.filter((u) => u.appointmentId === id);
  const v = code.trim() ? vouchers.find((x) => x.code === normalizeCode(code)) : undefined;

  if (uses.length) {
    const used = vouchers.find((x) => x.id === uses[0].voucherId);
    return (
      <Card style={{ gap: 10 }}>
        <Text style={T.title}>Vale-mimo aplicado</Text>
        <Text style={T.sub}>{used ? `${used.code}, ${voucherTitle(used)}` : 'Vale'}: cobre {brl(uses.reduce((n, u) => n + u.amountCents, 0))}.</Text>
        <Button small kind="ghost" label="Tirar o vale" onPress={() => releaseVouchers(id)} />
      </Card>
    );
  }
  if (!vouchers.length && !suggested) return null;
  if (!asking) return <Button kind="ghost" icon="gift" label="Ela vai usar um vale" onPress={() => setAsking(true)} />;

  const apply = () => {
    if (!v) return setErr('Não achei esse código. Confira com a cliente.');
    const state = voucherState(v, voucherUses, today());
    if (state === 'cancelado') return setErr('Esse vale foi cancelado.');
    if (state === 'usado') return setErr('Esse vale já foi usado por completo.');
    const accept = () => {
      const cents = payWithVoucher(v.id, id);
      if (cents) toast(`Vale aplicado: ${brl(cents)}`);
      else setErr('Este atendimento já está pago.');
    };
    // vencido: quem decide se aceita é ela
    if (state === 'vencido') return confirmAction('Vale vencido', 'A validade já passou. Quer aceitar mesmo assim?', 'Aceitar', accept);
    accept();
  };

  return (
    <Card style={{ gap: 12 }}>
      <Field
        label="Código do vale"
        value={code}
        onChangeText={(t) => {
          setCode(t);
          setErr('');
        }}
        placeholder="MIMO-7K2F"
        autoCapitalize="characters"
        autoCorrect={false}
        error={err || undefined}
        hint={v ? `${voucherTitle(v)}, para ${v.toName || 'quem recebeu'}. Saldo de ${brl(voucherBalance(v, voucherUses))}.` : undefined}
      />
      <Button kind="secondary" icon="gift" label="Usar este vale" onPress={apply} disabled={!code.trim()} />
    </Card>
  );
}
