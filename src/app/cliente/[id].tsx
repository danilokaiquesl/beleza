import { router, useLocalSearchParams } from 'expo-router';
import { Linking, View } from 'react-native';

import { clientStats, plural, whatsappLink } from '@/domain/clients';
import { addDays, dayMonth, today } from '@/domain/dates';
import { brl } from '@/domain/money';
import { loyaltyCard, loyaltyMessage } from '@/domain/loyalty';
import { CALL_PAUSE_DAYS, clientReturns, MAX_CALLS, openCall } from '@/domain/returns';
import { receivedFor } from '@/domain/outcome';
import { useMimo } from '@/store/useMimo';
import { byTime, serviceNames, statusOf } from '@/ui/appt';
import { useDense } from '@/ui/desktop';
import { Button, Card, Columns, Empty, Kpis, List, Page, Row, Section, Side, Status } from '@/ui/kit';
import { StampCard } from '@/ui/StampCard';
import { ClientTags } from '@/ui/tags';
import { Text } from '@/ui/Text';
import { C, T } from '@/ui/theme';

export default function ClienteFicha() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { clients, appointments, services, transactions, settings, loyaltyRewards, giveReward, inactivateClient, reactivateClient } = useMimo();
  const dense = useDense();
  const c = clients.find((x) => x.id === id);
  if (!c) return <Page><Empty text="Cliente não encontrada." /></Page>;

  const s = clientStats(c.id, appointments, today());
  const card = loyaltyCard(c.id, settings, appointments, loyaltyRewards);
  const returns = clientReturns(c.id, appointments, services);
  const call = openCall(c, appointments);
  const hist = appointments.filter((a) => a.clientId === c.id).sort(byTime).reverse();

  return (
    <Page wide title={c.name}>
      <Columns gap={dense ? 20 : 24}>
        <View style={{ gap: 6 }}>
          {dense ? null : <Text style={T.display}>{c.name}</Text>}
          <Text style={T.sub}>
            {c.phone}
            {c.instagram ? ` · @${c.instagram.replace(/^@/, '')}` : ''}
          </Text>
          <ClientTags client={c} />
          {!c.active ? <Status label={`Inativa desde ${dayMonth(c.inactivatedAt ?? today())}`} tone="bad" /> : null}
          {c.consentAt ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              <Status label={c.marketingOptIn ? 'Aceita promoções' : 'Não quer promoções'} tone={c.marketingOptIn ? 'ok' : 'neutral'} />
              <Status label={c.photoOptIn ? 'Autorizou fotos' : 'Sem fotos nas redes'} tone={c.photoOptIn ? 'ok' : 'neutral'} />
            </View>
          ) : null}
          {c.consentAt ? <Text style={T.sub}>Escolhas feitas pela cliente no link em {dayMonth(c.consentAt.slice(0, 10))}</Text> : null}
          {c.isMinor ? <Status label={`Menor de idade · responsável: ${c.guardianName || 'não informado'}`} tone="warn" /> : null}
        </View>

        <Kpis
          items={[
            { label: 'já gastou', value: brl(s.ltvCents) },
            { label: s.visits === 1 ? 'visita' : 'visitas', value: String(s.visits) },
            { label: 'ticket médio', value: brl(s.ticketCents) },
          ]}
        />

        <Card style={{ gap: 6 }}>
          <Text style={T.body}>
            {s.lastVisit ? `Última visita ${dayMonth(s.lastVisit)}` : 'Ainda sem atendimento concluído'}
          </Text>
          {s.noShows ? <Text style={T.sub}>Faltou {s.noShows}x</Text> : null}
          {c.allergies ? <Text style={[T.sub, { color: C.bad.fg }]}>Alergias/sensibilidade: {c.allergies}</Text> : null}
          {c.notes ? <Text style={T.sub}>{c.notes}</Text> : null}
        </Card>

        {returns.length ? (
          <Section title="Retorno">
            <List>
              {returns.map((r, i) => (
                <Row
                  key={r.service.id}
                  first={i === 0}
                  title={r.service.name}
                  sub={`${r.own ? 'Ritmo dela' : 'Prazo do serviço'}: ${plural(r.days, 'dia', 'dias')} · ${r.due < today() ? 'era para' : 'volta em'} ${dayMonth(r.due)}`}
                />
              ))}
            </List>
            {call ? (
              <Text style={T.sub}>
                {call.times >= MAX_CALLS
                  ? `Você chamou ${call.times} vezes, a última em ${dayMonth(call.date)}. Enquanto ela não voltar, fica só no filtro Sumidas.`
                  : `Você chamou em ${dayMonth(call.date)}. Se ela não marcar, volta para o Hoje em ${dayMonth(addDays(call.date, CALL_PAUSE_DAYS))}.`}
              </Text>
            ) : null}
          </Section>
        ) : null}

        <Side>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={{ flex: 1 }}>
            <Button kind="secondary" icon="wa" label="WhatsApp" onPress={() => Linking.openURL(whatsappLink(c.phone, `Oi, ${c.name.split(' ')[0]}!`))} />
          </View>
          <View style={{ flex: 1 }}>
            <Button icon="plus" label="Novo horário" disabled={!c.active} onPress={() => router.push({ pathname: '/novo-horario', params: { clientId: c.id } })} />
          </View>
        </View>
        </Side>

        <Side>
        {card ? (
          <Section title="Cartão fidelidade">
            <StampCard
              stamps={card.stamps}
              goal={card.goal}
              title={card.ready ? 'Cartão completo' : `Faltam ${card.left}`}
              text={`${card.ready ? 'Ela ganhou' : 'Ao completar, ganha'} ${card.reward}.${card.delivered ? ` Já recebeu ${plural(card.delivered, 'prêmio', 'prêmios')}.` : ''}`}
            />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Button kind="secondary" icon="wa" label="Mandar o cartão" onPress={() => Linking.openURL(whatsappLink(c.phone, loyaltyMessage(c.name.split(' ')[0], card)))} />
              </View>
              {card.ready ? (
                <View style={{ flex: 1 }}>
                  <Button icon="gift" label="Entreguei" onPress={() => giveReward({ clientId: c.id, reward: card.reward, stamps: card.goal })} />
                </View>
              ) : null}
            </View>
          </Section>
        ) : null}
        </Side>

        <Section title="Histórico">
          {hist.length === 0 ? (
            <Empty icon="cal" text="Nenhum atendimento ainda." />
          ) : (
            <List>
              {hist.map((a, i) => (
                <Row
                  key={a.id}
                  first={i === 0}
                  title={`${dayMonth(a.date)} · ${serviceNames(a, services)}`}
                  sub={`${statusOf(a).label}${receivedFor(a.id, transactions) > 0 ? ` · recebeu ${brl(receivedFor(a.id, transactions))}` : ''}`}
                  onPress={() => router.push(`/atendimento/${a.id}`)}
                />
              ))}
            </List>
          )}
        </Section>

        <Side>
        <View style={{ gap: 8 }}>
          <Button kind="ghost" icon="edit" label="Editar dados" onPress={() => router.push({ pathname: '/cliente/editar', params: { id: c.id } })} />
          {c.active ? (
            <Button kind="danger" label="Inativar cliente" onPress={() => inactivateClient(c.id)} />
          ) : (
            <Button kind="secondary" label="Reativar cliente" onPress={() => reactivateClient(c.id)} />
          )}
          <Text style={T.sub}>Clientes nunca são apagadas: inativar esconde da lista e guarda todo o histórico.</Text>
        </View>
        </Side>
      </Columns>
    </Page>
  );
}
