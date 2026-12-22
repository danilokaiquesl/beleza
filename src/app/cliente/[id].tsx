import { router, useLocalSearchParams } from 'expo-router';
import { Linking, Text, View } from 'react-native';

import { clientStats, whatsappLink } from '@/domain/clients';
import { dayMonth, today } from '@/domain/dates';
import { brl } from '@/domain/money';
import { receivedFor } from '@/domain/outcome';
import { useMimo } from '@/store/useMimo';
import { byTime, serviceNames, statusOf } from '@/ui/appt';
import { Button, Card, Empty, Kpis, List, Row, Section, Status, Page } from '@/ui/kit';
import { C, T } from '@/ui/theme';

export default function ClienteFicha() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { clients, appointments, services, transactions, inactivateClient, reactivateClient } = useMimo();
  const c = clients.find((x) => x.id === id);
  if (!c) return <Page><Empty text="Cliente não encontrada." /></Page>;

  const s = clientStats(c.id, appointments, today());
  const hist = appointments.filter((a) => a.clientId === c.id).sort(byTime).reverse();

  return (
    <Page>
      <View style={{ gap: 24 }}>
        <View style={{ gap: 6 }}>
          <Text style={T.display}>{c.name}</Text>
          <Text style={T.sub}>
            {c.phone}
            {c.instagram ? ` · @${c.instagram.replace(/^@/, '')}` : ''}
          </Text>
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
            { label: 'visitas', value: String(s.visits) },
            { label: 'ticket médio', value: brl(s.ticketCents) },
          ]}
        />

        <Card style={{ gap: 6 }}>
          <Text style={T.body}>
            {s.lastVisit ? `Última visita ${dayMonth(s.lastVisit)}` : 'Ainda sem atendimento concluído'}
            {s.avgIntervalDays ? ` · volta a cada ~${Math.round(s.avgIntervalDays)} dias` : ''}
          </Text>
          {s.noShows ? <Text style={T.sub}>Faltou {s.noShows}x</Text> : null}
          {c.allergies ? <Text style={[T.sub, { color: C.bad.fg }]}>Alergias/sensibilidade: {c.allergies}</Text> : null}
          {c.notes ? <Text style={T.sub}>{c.notes}</Text> : null}
        </Card>

        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={{ flex: 1 }}>
            <Button kind="secondary" icon="wa" label="WhatsApp" onPress={() => Linking.openURL(whatsappLink(c.phone, `Oi, ${c.name.split(' ')[0]}!`))} />
          </View>
          <View style={{ flex: 1 }}>
            <Button icon="plus" label="Novo horário" disabled={!c.active} onPress={() => router.push({ pathname: '/novo-horario', params: { clientId: c.id } })} />
          </View>
        </View>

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

        <View style={{ gap: 8 }}>
          <Button kind="ghost" icon="edit" label="Editar dados" onPress={() => router.push({ pathname: '/cliente/editar', params: { id: c.id } })} />
          {c.active ? (
            <Button kind="danger" label="Inativar cliente" onPress={() => inactivateClient(c.id)} />
          ) : (
            <Button kind="secondary" label="Reativar cliente" onPress={() => reactivateClient(c.id)} />
          )}
          <Text style={T.sub}>Clientes nunca são apagadas: inativar esconde da lista e guarda todo o histórico.</Text>
        </View>
      </View>
    </Page>
  );
}
