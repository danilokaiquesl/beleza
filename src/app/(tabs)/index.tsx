import { router } from 'expo-router';
import { Linking, Text, View } from 'react-native';

import { blockRange, blockTitle } from '@/domain/blocks';
import { amountDue } from '@/domain/booking';
import { whatsappLink, whoToCall, winBackMessage } from '@/domain/clients';
import { dayMonth, longDay, monthKey, nowMin, today } from '@/domain/dates';
import { monthSummary } from '@/domain/finance';
import { brl } from '@/domain/money';
import { needsOutcome } from '@/domain/outcome';
import { useMimo } from '@/store/useMimo';
import { byTime, DEPOSIT, serviceNames, statusOf, timeRange } from '@/ui/appt';
import { Avatar, Button, Card, Empty, IconBox, Kpis, List, Row, Section, Status, TabScreen } from '@/ui/kit';
import { T } from '@/ui/theme';

export default function Hoje() {
  const { appointments, clients, services, transactions, settings, blocks } = useMimo();
  const day = today();
  const todays = appointments.filter((a) => a.date === day && a.status !== 'desmarcado').sort(byTime);
  const todayBlocks = blocks.filter((b) => b.date === day).sort((a, b) => a.startMin - b.startMin);
  const toReceive = todays
    .filter((a) => a.status !== 'concluido' && a.status !== 'faltou')
    .reduce((s, a) => s + amountDue(a), 0);
  const month = monthSummary(transactions, monthKey(day));
  // quem recusou promoções pelo link não entra na reconquista (LGPD)
  const calls = whoToCall(clients.filter((c) => !c.consentAt || c.marketingOptIn), appointments, day, 3);
  const name = (id: string) => clients.find((c) => c.id === id)?.name ?? 'Cliente';
  const firstSteps = clients.length === 0;
  // pedidos que chegaram pelo link e ainda não foram confirmados
  const requests = appointments
    .filter((a) => a.source === 'link' && a.status === 'agendado' && a.date >= day)
    .sort(byTime);

  // horários que já passaram e ela ainda não contou como foram (mais recentes primeiro)
  const pending = appointments.filter((a) => needsOutcome(a, day, nowMin())).sort(byTime).reverse();

  return (
    <TabScreen
      title={`Oi, ${settings.ownerName}`}
      subtitle={longDay(day)}
      action={<Button small icon="plus" label="Novo horário" onPress={() => router.push('/novo-horario')} />}
    >
      <Kpis
        items={[
          { label: 'atendimentos hoje', value: String(todays.length) },
          { label: 'a receber hoje', value: brl(toReceive) },
          { label: 'lucro no mês', value: brl(month.profitCents) },
        ]}
      />

      {firstSteps ? (
        <Section title="Primeiros passos">
          <List>
            <Row first left={<IconBox name="tag" />} title="Confira seus serviços" sub="Preço, tempo e material de cada um" onPress={() => router.push('/servicos')} />
            <Row left={<IconBox name="user" />} title="Cadastre a primeira cliente" sub="Só nome e WhatsApp já bastam" onPress={() => router.push('/cliente/editar')} />
            <Row left={<IconBox name="cal" />} title="Marque um horário" sub="O app só mostra horários que cabem" onPress={() => router.push('/novo-horario')} />
          </List>
        </Section>
      ) : null}

      {requests.length ? (
        <Section title="Pedidos pelo link">
          <List>
            {requests.map((a, i) => (
              <Row
                key={a.id}
                first={i === 0}
                left={<Avatar name={name(a.clientId)} />}
                title={`${name(a.clientId)} · ${dayMonth(a.date)} ${timeRange(a)}`}
                sub={`${serviceNames(a, services)}${a.place === 'domicilio' ? ' · domicílio' : ''}${a.depositCents > 0 ? ` · ${DEPOSIT[a.depositStatus].toLowerCase()}` : ''}`}
                onPress={() => router.push(`/atendimento/${a.id}`)}
              />
            ))}
          </List>
          <Text style={T.sub}>Confirme com a cliente pelo WhatsApp no atendimento.</Text>
        </Section>
      ) : null}

      {pending.length ? (
        <Section title="Como foi?">
          <List>
            {pending.slice(0, 5).map((a, i) => (
              <Row
                key={a.id}
                first={i === 0}
                left={<Avatar name={name(a.clientId)} />}
                title={`${name(a.clientId)} · ${a.date === day ? 'hoje' : dayMonth(a.date)} ${timeRange(a)}`}
                sub={serviceNames(a, services)}
                onPress={() => router.push(`/atendimento/${a.id}`)}
              />
            ))}
          </List>
          <Text style={T.sub}>
            {pending.length > 5 ? `E mais ${pending.length - 5}. ` : ''}Conte quando puder se atendeu, não veio ou remarcou. Não conta como atraso.
          </Text>
        </Section>
      ) : null}

      <Section title="Agenda de hoje" link="Ver agenda" onLink={() => router.navigate('/agenda')}>
        {todays.length === 0 && todayBlocks.length === 0 ? (
          <Empty icon="cal" text="Nenhum horário hoje. Que tal chamar alguém da lista abaixo?" />
        ) : (
          <List>
            {[
              ...todays.map((a) => ({ at: a.startMin, key: a.id, el: (first: boolean) => (
                <Row
                  key={a.id}
                  first={first}
                  left={<Avatar name={name(a.clientId)} />}
                  title={`${timeRange(a)} · ${name(a.clientId)}`}
                  sub={`${serviceNames(a, services)}${a.place === 'domicilio' ? ' · domicílio' : ''}`}
                  onPress={() => router.push(`/atendimento/${a.id}`)}
                  chevron={false}
                />
              ) })),
              ...todayBlocks.map((b) => ({ at: b.startMin, key: b.id, el: (first: boolean) => (
                <Row key={b.id} first={first} left={<IconBox name="ban" />} title={`${blockRange(b)} · ${blockTitle(b)}`} sub="Compromisso seu" />
              ) })),
            ]
              .sort((x, y) => x.at - y.at)
              .map((x, i) => x.el(i === 0))}
          </List>
        )}
        {todays.length > 0 ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {todays.map((a) => (
              <Status key={a.id} label={`${name(a.clientId).split(' ')[0]}: ${statusOf(a).label}`} tone={statusOf(a).tone} />
            ))}
          </View>
        ) : null}
        <Button small kind="secondary" icon="check" label="Já atendi (fora da agenda)" onPress={() => router.push('/ja-atendi')} />
      </Section>

      <Section title="Quem chamar hoje">
        {calls.length === 0 ? (
          <Empty icon="users" text="Ninguém passou do tempo de voltar. Quando alguém passar, aparece aqui." />
        ) : (
          calls.map((c) => (
            <Card key={c.client.id} style={{ gap: 12 }}>
              <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
                <Avatar name={c.client.name} />
                <View style={{ flex: 1 }}>
                  <Text style={T.title}>{c.client.name}</Text>
                  <Text style={T.sub}>{c.reason} · já gastou {brl(c.stats.ltvCents)}</Text>
                </View>
              </View>
              <Button
                kind="secondary"
                small
                icon="wa"
                label="Chamar no WhatsApp"
                onPress={() => Linking.openURL(whatsappLink(c.client.phone, winBackMessage(c.client, settings.businessName)))}
              />
            </Card>
          ))
        )}
      </Section>
    </TabScreen>
  );
}
