import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Linking, Text, View } from 'react-native';

import { amountDue, lateness, totalCents } from '@/domain/booking';
import { whatsappLink } from '@/domain/clients';
import { hhmm, longDay } from '@/domain/dates';
import { aftercareTips, buildMessage, messageTemplate, usesVar } from '@/domain/messages';
import { brl } from '@/domain/money';
import type { PayMethod } from '@/domain/types';
import { useMimo } from '@/store/useMimo';
import { DEPOSIT, METHODS, STATUS, timeRange } from '@/ui/appt';
import { Button, Card, Empty, Page, Pill, Section, Status, SumLine, st } from '@/ui/kit';
import { T } from '@/ui/theme';

export default function Atendimento() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const s = useMimo();
  const a = s.appointments.find((x) => x.id === id);
  const [method, setMethod] = useState<PayMethod>('pix');
  if (!a) return <Page><Empty text="Atendimento não encontrado." /></Page>;

  const client = s.clients.find((c) => c.id === a.clientId);
  const open = a.status === 'agendado' || a.status === 'confirmado' || a.status === 'chegou';
  const due = amountDue(a);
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
            <Status label={STATUS[a.status].label} tone={STATUS[a.status].tone} />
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
          {a.discountCents > 0 ? <SumLine label="Desconto" value={`−${brl(a.discountCents)}`} /> : null}
          <SumLine bold label="Total" value={brl(totalCents(a))} />
          {a.depositStatus === 'pago' ? <SumLine label="Sinal já pago" value={`−${brl(a.depositCents)}`} /> : null}
          {open ? <SumLine bold label="Falta receber" value={brl(due)} /> : null}
          {a.notes ? <Text style={[T.sub, { marginTop: 4 }]}>{a.notes}</Text> : null}
        </Card>

        {open ? (
          <Section title="Ações">
            {a.depositStatus === 'aguardando' ? (
              <Button kind="secondary" icon="check" label={`Recebi o Pix do sinal (${brl(a.depositCents)})`} onPress={() => s.depositReceived(a.id, 'pix')} />
            ) : null}
            {a.status === 'agendado' ? (
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <View style={{ flex: 1 }}><Button kind="secondary" icon="wa" label="Lembrar" onPress={remind} /></View>
                <View style={{ flex: 1 }}><Button kind="secondary" icon="check" label="Confirmou" onPress={() => s.confirm(a.id)} /></View>
              </View>
            ) : null}
            {a.status !== 'chegou' ? <Button label="Cliente chegou" onPress={() => s.checkIn(a.id)} /> : null}
            {a.status === 'chegou' ? (
              <Card style={{ gap: 12 }}>
                <Text style={T.title}>Terminar e receber {brl(due)}</Text>
                <View style={st.wrap}>
                  {METHODS.map((m) => (
                    <Pill key={m.value} label={m.label} selected={method === m.value} onPress={() => setMethod(m.value)} />
                  ))}
                </View>
                <Button label="Terminou" icon="check" onPress={() => s.finish(a.id, method)} />
              </Card>
            ) : null}
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1 }}><Button kind="ghost" label="Faltou" onPress={() => s.markNoShow(a.id)} /></View>
              <View style={{ flex: 1 }}><Button kind="danger" label="Desmarcar" onPress={() => s.cancel(a.id)} /></View>
            </View>
          </Section>
        ) : null}

        {a.status === 'concluido' ? (
          <Section title="Depois do atendimento">
            {a.arrivedAtMin != null && a.finishedAtMin != null ? (
              <Text style={T.sub}>Chegou {hhmm(a.arrivedAtMin)} · terminou {hhmm(a.finishedAtMin)}</Text>
            ) : null}
            {canAftercare ? <Button kind="secondary" icon="wa" label="Enviar mensagem pós-atendimento" onPress={sendAftercare} /> : null}
            <Button kind="secondary" icon="star" label="Post de antes e depois" onPress={() => router.push({ pathname: '/criar/antes-depois', params: { appt: a.id } })} />
            <Button kind="secondary" icon="plus" label="Marcar a próxima" onPress={() => router.push({ pathname: '/novo-horario', params: { clientId: a.clientId } })} />
          </Section>
        ) : null}

        {client ? <Button kind="ghost" label="Ver ficha da cliente" onPress={() => router.push(`/cliente/${client.id}`)} /> : null}
      </View>
    </Page>
  );
}
