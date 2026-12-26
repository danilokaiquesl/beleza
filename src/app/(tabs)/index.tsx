import { router } from 'expo-router';
import { Linking, Pressable, StyleSheet, View } from 'react-native';

import { blockRange, blockTitle } from '@/domain/blocks';
import { whatsappLink, whoToCall, winBackMessage } from '@/domain/clients';
import { dayMonth, dayTitle, hhmm, inMinutes, longDay, nowMin, today, weekday } from '@/domain/dates';
import { awaitsDeposit } from '@/domain/deposits';
import { brl } from '@/domain/money';
import { dueNow, needsOutcome } from '@/domain/outcome';
import { isRequest } from '@/domain/reminders';
import { freeSlots } from '@/domain/slots';
import { requestServices } from '@/domain/special';
import type { Appointment } from '@/domain/types';
import { useInstallInvite } from '@/lib/install';
import { usePushInvite } from '@/lib/push';
import { useSpecials } from '@/lib/special';
import { useMimo } from '@/store/useMimo';
import { byTime, DEPOSIT, serviceNames, statusOf } from '@/ui/appt';
import { HojeDesk } from '@/ui/desk/Hoje';
import { useDesktop } from '@/ui/desktop';
import { FirstSteps } from '@/ui/FirstSteps';
import { Avatar, Button, Card, Hero, IconBox, List, Row, Section, Side, Status, TabScreen } from '@/ui/kit';
import { InstallInvite } from '@/ui/InstallInvite';
import { OpenDeposits } from '@/ui/OpenDeposits';
import { PasskeyInvite } from '@/ui/PasskeyInvite';
import { PushInvite } from '@/ui/PushInvite';
import { Reminders } from '@/ui/Reminders';
import { Text } from '@/ui/Text';
import { C, F, HAIR, T } from '@/ui/theme';
import { TourInvite, useTourInvite } from '@/ui/Tour';
import { spot } from '@/ui/tourSpots';
import { useWinBackOffer } from '@/ui/coupons';
import { useClientMessages } from '@/ui/useClientMessages';

export default function Hoje() {
  return useDesktop() ? <HojeDesk /> : <HojeMobile />;
}

function HojeMobile() {
  const s = useMimo();
  const { appointments, clients, services, transactions, voucherUses, settings, blocks } = s;
  const offer = useWinBackOffer();
  const { remind } = useClientMessages();
  const invite = useTourInvite();
  const push = usePushInvite();
  const install = useInstallInvite();
  const day = today();
  const now = nowMin();
  const todays = appointments.filter((a) => a.date === day && a.status !== 'desmarcado').sort(byTime);
  const todayBlocks = blocks.filter((b) => b.date === day).sort((a, b) => a.startMin - b.startMin);
  const toReceive = todays
    .filter((a) => a.status !== 'concluido' && a.status !== 'faltou')
    .reduce((sum, a) => sum + dueNow(a, transactions, voucherUses), 0);
  // quem está na cadeira vem primeiro; senão, o próximo que ainda não passou
  const current = todays.find((a) => a.status === 'chegou');
  const next = current ?? todays.find((a) => (a.status === 'agendado' || a.status === 'confirmado') && !needsOutcome(a, day, now));
  // quem recusou promoções pelo link não entra na reconquista (LGPD)
  const calls = whoToCall(clients.filter((c) => !c.consentAt || c.marketingOptIn), appointments, day, 3);
  const name = (id: string) => clients.find((c) => c.id === id)?.name ?? 'Cliente';
  // pedidos que chegaram pelo link e ainda não foram confirmados
  const requests = appointments.filter((a) => isRequest(a) && a.date >= day && !awaitsDeposit(a, day, now)).sort(byTime);
  // sugestões de horário fora da agenda, ainda a combinar
  const specials = useSpecials((x) => x.items).filter((r) => r.status === 'aberto' && r.date >= day);
  // horários que já passaram e ela ainda não contou como foram (mais recentes primeiro)
  const pending = appointments.filter((a) => needsOutcome(a, day, now)).sort(byTime).reverse();
  const free = freeSlots({ date: day, durationMin: 30, place: 'salao', travelMin: 0, settings, appointments, blocks, notBeforeMin: now });

  return (
    <TabScreen title={settings.ownerName ? `Oi, ${settings.ownerName.split(' ')[0]}` : 'Oi'} subtitle={longDay(day)} avatarRef={spot('avatar')}>
      {next ? (
        <NextUp
          a={next}
          who={name(next.clientId)}
          what={serviceNames(next, services)}
          count={todays.length}
          toReceive={toReceive}
          now={now}
          onArrived={() => {
            // bem depois do horário, a tela do atendimento pergunta que horas ela chegou
            if (now - next.startMin > 5) router.push(`/atendimento/${next.id}`);
            else s.checkIn(next.id);
          }}
          onWarn={() => remind(next)}
        />
      ) : (
        <Quiet open={!!settings.hours[weekday(day)]} had={todays.length} free={free} />
      )}

      <Side>{invite ? <TourInvite /> : install ? <InstallInvite /> : push ? <PushInvite /> : <PasskeyInvite />}</Side>

      {clients.length && appointments.length ? null : <FirstSteps />}

      <OpenDeposits />

      {requests.length ? (
        <Section title="Pedidos pelo link">
          <List>
            {requests.map((a, i) => (
              <Row
                key={a.id}
                first={i === 0}
                left={<Avatar name={name(a.clientId)} />}
                title={name(a.clientId)}
                sub={`${a.date === day ? 'hoje' : dayMonth(a.date)} às ${hhmm(a.startMin)} · ${serviceNames(a, services)}${a.place === 'domicilio' ? ' · domicílio' : ''}${a.depositCents > 0 ? ` · ${DEPOSIT[a.depositStatus].toLowerCase()}` : ''}`}
                onPress={() => router.push(`/atendimento/${a.id}`)}
              />
            ))}
          </List>
        </Section>
      ) : null}

      {specials.length ? (
        <Section title="Horário especial, a combinar">
          <List>
            {specials.map((r, i) => (
              <Row
                key={r.id}
                first={i === 0}
                left={<Avatar name={r.client_name} />}
                title={r.client_name}
                sub={`${r.date === day ? 'hoje' : dayMonth(r.date)} às ${hhmm(r.start_min)} · ${requestServices(r, services)}${r.place === 'domicilio' ? ' · domicílio' : ''}`}
                onPress={() => router.push(`/pedido/${r.id}`)}
              />
            ))}
          </List>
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
                title={name(a.clientId)}
                sub={`${a.date === day ? 'hoje' : dayMonth(a.date)} às ${hhmm(a.startMin)} · ${serviceNames(a, services)}`}
                onPress={() => router.push(`/atendimento/${a.id}`)}
              />
            ))}
          </List>
          <Text style={T.sub}>
            Marque o que aconteceu: atendeu, faltou ou remarcou.{pending.length > 5 ? ` Tem mais ${pending.length - 5}.` : ''}
          </Text>
        </Section>
      ) : null}

      {todays.length || todayBlocks.length ? (
        <Section title={dayTitle(day)} link="Ver agenda" onLink={() => router.navigate('/agenda')}>
          <List>
            {[
              ...todays.map((a) => ({
                at: a.startMin,
                key: a.id,
                el: (first: boolean) => (
                  <Pressable
                    key={a.id}
                    accessibilityRole="button"
                    onPress={() => router.push(`/atendimento/${a.id}`)}
                    style={({ pressed }) => [st.line, !first && st.lineTop, pressed && { backgroundColor: C.press }]}
                  >
                    <Text style={st.hour}>{hhmm(a.startMin)}</Text>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={st.name} numberOfLines={1}>{name(a.clientId)}</Text>
                      <Text style={T.sub} numberOfLines={1}>{serviceNames(a, services)}{a.place === 'domicilio' ? ' · domicílio' : ''}</Text>
                    </View>
                    <Status label={statusOf(a).label} tone={statusOf(a).tone} />
                  </Pressable>
                ),
              })),
              ...todayBlocks.map((b) => ({
                at: b.startMin,
                key: b.id,
                el: (first: boolean) => (
                  <View key={b.id} style={[st.line, !first && st.lineTop]}>
                    <Text style={[st.hour, { color: C.muted }]}>{hhmm(b.startMin)}</Text>
                    <View style={{ flex: 1 }}>
                      <Text style={[st.name, { color: C.muted }]}>{blockTitle(b)}</Text>
                      <Text style={T.sub}>{blockRange(b)}</Text>
                    </View>
                  </View>
                ),
              })),
            ]
              .sort((x, y) => x.at - y.at)
              .map((x, i) => x.el(i === 0))}
          </List>
        </Section>
      ) : null}

      <Reminders />

      <Side>
      <Section title="Quem chamar hoje">
        {calls.length === 0 ? (
          <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <IconBox name="users" />
            <Text style={[T.sub, { flex: 1 }]}>Todas as clientes estão em dia. Quando uma demorar a voltar, ela aparece aqui.</Text>
          </Card>
        ) : (
          calls.map((c) => (
            <Card key={c.client.id} style={{ gap: 12 }}>
              <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
                <Avatar name={c.client.name} />
                <View style={{ flex: 1 }}>
                  <Text style={st.name}>{c.client.name}</Text>
                  <Text style={T.sub}>{c.reason} · já gastou {brl(c.stats.ltvCents)}</Text>
                </View>
              </View>
              <Button
                kind="secondary"
                small
                icon="wa"
                label="Chamar no WhatsApp"
                onPress={() => Linking.openURL(whatsappLink(c.client.phone, winBackMessage(c.client, settings.businessName, offer(c.client.id))))}
              />
            </Card>
          ))
        )}
      </Section>
      </Side>
    </TabScreen>
  );
}

function NextUp({ a, who, what, count, toReceive, now, onArrived, onWarn }: {
  a: Appointment;
  who: string;
  what: string;
  count: number;
  toReceive: number;
  now: number;
  onArrived: () => void;
  onWarn: () => void;
}) {
  const here = a.status === 'chegou';
  const wait = a.startMin - now;
  return (
    <Hero style={{ padding: 0, gap: 0, overflow: 'hidden' }}>
      <Pressable accessibilityRole="button" onPress={() => router.push(`/atendimento/${a.id}`)} style={{ padding: 18, paddingBottom: 14 }}>
        <Text style={{ fontSize: 14, fontWeight: '600', color: C.onWine2 }}>
          {here ? 'Em atendimento agora' : wait > 0 ? `Próxima, daqui a ${inMinutes(wait)}` : 'Próxima, está na hora'}
        </Text>
        <Text style={st.heroName} numberOfLines={2}>{who.split(' ')[0]}, {hhmm(a.startMin)}</Text>
        <Text style={{ fontSize: 15, lineHeight: 21, color: C.onWine2 }}>
          {what}, {inMinutes(a.durationMin)}{a.place === 'domicilio' ? ', na casa dela' : ''}
        </Text>
      </Pressable>
      <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 18, paddingBottom: 16 }}>
        <View style={{ flex: 1 }}>
          <Button label={here ? 'Terminar e receber' : 'Ela chegou'} onPress={here ? () => router.push(`/atendimento/${a.id}`) : onArrived} />
        </View>
        {here ? null : (
          <View style={{ flex: 1 }}>
            <Button kind="secondary" icon="wa" label="Avisar" onPress={onWarn} />
          </View>
        )}
      </View>
      <View style={st.strip}>
        <Text style={st.stripT}>{count} {count === 1 ? 'atendimento' : 'atendimentos'} hoje</Text>
        <Text style={st.stripT}>{brl(toReceive)} a receber</Text>
      </View>
    </Hero>
  );
}

/** Dia sem próximo horário: mostra o que dá para fazer, não um zero grande. */
function Quiet({ open, had, free }: { open: boolean; had: number; free: number[] }) {
  // prefere horas cheias, que são mais fáceis de combinar
  const some = [...new Set([...free.filter((m) => m % 60 === 0), ...free])].slice(0, 3).sort((a, b) => a - b);
  const title = !open && !had ? 'Hoje você não atende' : had || !free.length ? 'Por hoje, é só' : 'Seu dia está livre';
  return (
    <Hero>
      <View style={{ gap: 4 }}>
        <Text style={st.heroName}>{title}</Text>
        <Text style={{ fontSize: 15, lineHeight: 21, color: C.onWine2 }}>
          {some.length
            ? `Ainda cabe gente às ${some.map(hhmm).join(', ')}.`
            : 'Aproveite para divulgar os próximos dias.'}
        </Text>
      </View>
      <Button icon="spark" label="Postar horários livres" onPress={() => router.push('/criar/horarios')} />
    </Hero>
  );
}

const st = StyleSheet.create({
  heroName: { fontFamily: F.title, fontSize: 28, lineHeight: 34, letterSpacing: -0.7, color: C.onWine },
  strip: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingHorizontal: 18, paddingVertical: 12, backgroundColor: C.wine2 },
  stripT: { fontSize: 14, fontWeight: '600', color: C.onWine },
  line: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, paddingHorizontal: 14, paddingVertical: 11 },
  lineTop: { borderTopWidth: HAIR, borderTopColor: C.lineSoft },
  hour: { width: 48, fontFamily: F.title2, fontSize: 16, color: C.ink },
  name: { fontSize: 15.5, fontWeight: '600', color: C.ink },
});
