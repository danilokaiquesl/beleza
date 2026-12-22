import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Linking, Text, View } from 'react-native';

import { lateness, totalCents } from '@/domain/booking';
import { whatsappLink } from '@/domain/clients';
import { hhmm, longDay, nowMin, today } from '@/domain/dates';
import { aftercareTips, buildMessage, messageTemplate, usesVar } from '@/domain/messages';
import { brl } from '@/domain/money';
import { dueNow, isOpen, isRescheduled, LOST_DAY, needsOutcome, receivedFor } from '@/domain/outcome';
import type { PayMethod } from '@/domain/types';
import { useMimo } from '@/store/useMimo';
import { DEPOSIT, METHODS, statusOf, timeRange } from '@/ui/appt';
import { Button, Card, Empty, Page, Pill, Section, Status, SumLine, st } from '@/ui/kit';
import { T } from '@/ui/theme';

export default function Atendimento() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const s = useMimo();
  const a = s.appointments.find((x) => x.id === id);
  const [method, setMethod] = useState<PayMethod>('pix');
  if (!a) return <Page><Empty text="Atendimento não encontrado." /></Page>;

  const client = s.clients.find((c) => c.id === a.clientId);
  const open = isOpen(a);
  const past = needsOutcome(a, today(), nowMin());
  const status = statusOf(a);
  const due = dueNow(a, s.transactions);
  const lost = receivedFor(a.id, s.transactions.filter((t) => t.category === LOST_DAY));
  // tocou em "chegou" bem depois do horário: pergunta a hora em vez de supor atraso
  const arrivedLate = a.date === today() && nowMin() - a.startMin > 5;
  const adjust = () => router.push({ pathname: '/acertar', params: { id: a.id } });
  const didNotCome = () => router.push({ pathname: '/nao-veio', params: { id: a.id } });
  const late = lateness(a);
  const chosen = s.services.filter((x) => a.serviceIds.includes(x.id));

  // Textos vêm de Ajustes > Mensagens (ou o padrão, se ela não mudou).
  const remind = () => {
    if (!client) return;
    Linking.openURL(whatsappLink(client.phone, buildMessage('confirm', a, client, s.services, s.settings)));
  };

  const sendAftercare = () => {
    if (!client) return;
    Linking.openURL(whatsappLink(client.phone, buildMessage('aftercare', a, client, s.services, s.settings)));
  };
  // Se o texto depende dos cuidados e nenhum serviço tem cuidados, não há o que mandar.
  const canAftercare = !!aftercareTips(a, s.services) || !usesVar(messageTemplate(s.settings, 'aftercare'), 'cuidados');

  return (
    <Page>
      <View style={{ gap: 24 }}>
        <View style={{ gap: 8 }}>
          <Text style={T.display}>{client?.name ?? 'Cliente'}</Text>
          <Text style={T.sub}>
            {longDay(a.date)} · {timeRange(a)}
            {a.place === 'domicilio' ? ` · domicílio${a.address ? ` (${a.address})` : ''}` : ''}
          </Text>
          <View style={st.wrap}>
            <Status label={status.label} tone={status.tone} />
            {a.source === 'link' ? <Status label="Pedido pelo link" tone="info" /> : null}
            {a.depositCents > 0 ? <Status label={`${DEPOSIT[a.depositStatus]} ${brl(a.depositCents)}`} tone={a.depositStatus === 'pago' ? 'ok' : 'warn'} /> : null}
            {late > 0 ? <Status label={`Chegou ${late} min atrasada`} tone="warn" /> : null}
          </View>
        </View>

        <Card style={{ gap: 8 }}>
          {chosen.map((x) => (
            <SumLine key={x.id} label={x.name} value={brl(x.priceCents)} />
          ))}
          {a.travelFeeCents > 0 ? <SumLine label="Deslocamento" value={brl(a.travelFeeCents)} /> : null}
          {a.discountCents < 0 ? <SumLine label="Acréscimo" value={brl(-a.discountCents)} /> : null}
          {a.discountCents > 0 ? <SumLine label="Desconto" value={`−${brl(a.discountCents)}`} /> : null}
          <SumLine bold label="Total" value={brl(totalCents(a))} />
          {a.depositStatus === 'pago' ? <SumLine label="Sinal já pago" value={`−${brl(a.depositCents)}`} /> : null}
          {lost > 0 ? <SumLine label={a.status === 'concluido' ? 'Já tinha pago' : 'Recebido pelo horário perdido'} value={brl(lost)} /> : null}
          {open ? <SumLine bold label="Falta receber" value={brl(due)} /> : null}
          {a.notes ? <Text style={[T.sub, { marginTop: 4 }]}>{a.notes}</Text> : null}
        </Card>

        {open ? (
          <Section title={past ? 'Como foi?' : 'Ações'}>
            {a.depositStatus === 'aguardando' ? (
              <Button kind="secondary" icon="check" label={`Recebi o Pix do sinal (${brl(a.depositCents)})`} onPress={() => s.depositReceived(a.id, 'pix')} />
            ) : null}
            {a.status === 'agendado' && !past ? (
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <View style={{ flex: 1 }}><Button kind="secondary" icon="wa" label="Lembrar" onPress={remind} /></View>
                <View style={{ flex: 1 }}><Button kind="secondary" icon="check" label="Confirmou" onPress={() => s.confirm(a.id)} /></View>
              </View>
            ) : null}
            {past ? (
              <>
                <Text style={T.sub}>O horário marcado já passou. Conte o que aconteceu; dá para colocar as horas certas.</Text>
                <Button label="Atendi" icon="check" onPress={adjust} />
              </>
            ) : null}
            {!past && a.status !== 'chegou' ? (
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
            {!past && a.status === 'chegou' ? (
              <Card style={{ gap: 12 }}>
                <Text style={T.title}>Terminar e receber {brl(due)}</Text>
                <View style={st.wrap}>
                  {METHODS.map((m) => (
                    <Pill key={m.value} label={m.label} selected={method === m.value} onPress={() => setMethod(m.value)} />
                  ))}
                </View>
                <Button label="Terminou" icon="check" onPress={() => s.finish(a.id, method)} />
                <Button kind="ghost" label="Acertar horas ou valor" onPress={adjust} />
              </Card>
            ) : null}
            <Button kind={past ? 'secondary' : 'ghost'} label={a.date > today() ? 'Remarcar' : 'Não veio ou remarcou'} onPress={didNotCome} />
            <Button kind="danger" label="Desmarcar" onPress={() => s.cancel(a.id)} />
          </Section>
        ) : null}

        {a.status === 'concluido' ? (
          <Section title="Depois do atendimento">
            {a.arrivedAtMin != null && a.finishedAtMin != null ? (
              <Text style={T.sub}>Chegou {hhmm(a.arrivedAtMin)} · terminou {hhmm(a.finishedAtMin)}</Text>
            ) : null}
            <Button kind="ghost" icon="clock" label="Corrigir dia ou horas" onPress={adjust} />
            {canAftercare ? <Button kind="secondary" icon="wa" label="Enviar mensagem pós-atendimento" onPress={sendAftercare} /> : null}
            <Button kind="secondary" icon="star" label="Post de antes e depois" onPress={() => router.push({ pathname: '/criar/antes-depois', params: { appt: a.id } })} />
            <Button kind="secondary" icon="plus" label="Marcar a próxima" onPress={() => router.push({ pathname: '/novo-horario', params: { clientId: a.clientId } })} />
          </Section>
        ) : null}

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

        {client ? <Button kind="ghost" label="Ver ficha da cliente" onPress={() => router.push(`/cliente/${client.id}`)} /> : null}
      </View>
    </Page>
  );
}
