import { router } from 'expo-router';
import { Linking, Pressable, StyleSheet, View } from 'react-native';

import { blockRange, blockTitle } from '@/domain/blocks';
import { plural, whatsappLink, whoToCall, winBackMessage } from '@/domain/clients';
import { dayMonth, hhmm, inMinutes, longDay, nowMin, today, weekday } from '@/domain/dates';
import { awaitsDeposit } from '@/domain/deposits';
import { brl } from '@/domain/money';
import { dueNow, needsOutcome } from '@/domain/outcome';
import { totalCents } from '@/domain/booking';
import { isRequest } from '@/domain/reminders';
import { freeSlots } from '@/domain/slots';
import { requestServices } from '@/domain/special';
import type { Appointment, Block } from '@/domain/types';
import { usePushInvite } from '@/lib/push';
import { useSpecials } from '@/lib/special';
import { useMimo } from '@/store/useMimo';
import { byTime, serviceNames, statusOf, timeRange } from '@/ui/appt';
import { FirstSteps } from '@/ui/FirstSteps';
import { Avatar, Button, Columns, Side, Status, TabScreen, Wide } from '@/ui/kit';
import { OpenDeposits } from '@/ui/OpenDeposits';
import { PasskeyInvite } from '@/ui/PasskeyInvite';
import { PushInvite } from '@/ui/PushInvite';
import { Reminders } from '@/ui/Reminders';
import { Text } from '@/ui/Text';
import { C, F, T } from '@/ui/theme';
import { TourInvite, useTourInvite } from '@/ui/Tour';
import { useWinBackOffer } from '@/ui/coupons';
import { useClientMessages } from '@/ui/useClientMessages';

import { DayRibbon } from './DayRibbon';
import { IconButton, p, Panel, PanelLink } from './parts';

/** Hoje, no computador: o dia inteiro de uma vez, como no balcão do salão. */
export function HojeDesk() {
  const s = useMimo();
  const { appointments, clients, services, transactions, voucherUses, settings, blocks } = s;
  const offer = useWinBackOffer();
  const { remind } = useClientMessages();
  const invite = useTourInvite();
  const push = usePushInvite();
  const day = today();
  const now = nowMin();
  const todays = appointments.filter((a) => a.date === day && a.status !== 'desmarcado').sort(byTime);
  const todayBlocks = blocks.filter((b) => b.date === day).sort((a, b) => a.startMin - b.startMin);
  const toReceive = todays
    .filter((a) => a.status !== 'concluido' && a.status !== 'faltou')
    .reduce((sum, a) => sum + dueNow(a, transactions, voucherUses), 0);
  const received = transactions.filter((t) => t.date === day && t.kind === 'entrada').reduce((sum, t) => sum + t.amountCents, 0);
  const current = todays.find((a) => a.status === 'chegou');
  const next = current ?? todays.find((a) => (a.status === 'agendado' || a.status === 'confirmado') && !needsOutcome(a, day, now));
  // quem recusou promoções pelo link não entra na reconquista (LGPD)
  const calls = whoToCall(clients.filter((c) => !c.consentAt || c.marketingOptIn), appointments, day, 4);
  const name = (id: string) => clients.find((c) => c.id === id)?.name ?? 'Cliente';
  const requests = appointments.filter((a) => isRequest(a) && a.date >= day && !awaitsDeposit(a, day, now)).sort(byTime);
  const specials = useSpecials((x) => x.items).filter((r) => r.status === 'aberto' && r.date >= day);
  const pending = appointments.filter((a) => needsOutcome(a, day, now)).sort(byTime).reverse();
  const free = freeSlots({ date: day, durationMin: 30, place: 'salao', travelMin: 0, settings, appointments, blocks, notBeforeMin: now });
  const hours = settings.hours[weekday(day)];
  const when = (date: string, at: number) => `${date === day ? 'hoje' : dayMonth(date)} às ${hhmm(at)}`;

  const todo = [
    ...requests.map((a) => ({ id: a.id, who: name(a.clientId), what: `Pedido pelo link, ${when(a.date, a.startMin)}`, more: serviceNames(a, services), go: () => router.push(`/atendimento/${a.id}`) })),
    ...specials.map((r) => ({ id: r.id, who: r.client_name, what: `Quer um horário especial, ${when(r.date, r.start_min)}`, more: requestServices(r, services), go: () => router.push(`/pedido/${r.id}`) })),
    ...pending.map((a) => ({ id: a.id, who: name(a.clientId), what: `Como foi? Era ${when(a.date, a.startMin)}`, more: serviceNames(a, services), go: () => router.push(`/atendimento/${a.id}`) })),
  ];

  return (
    <TabScreen
      title={settings.ownerName ? `Oi, ${settings.ownerName.split(' ')[0]}` : 'Oi'}
      subtitle={longDay(day)}
      action={
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Button small kind="secondary" icon="tv" label="Painel de atendimento" onPress={() => router.push('/painel')} />
          <Button small kind="secondary" icon="cal" label="Novo horário" onPress={() => router.push('/novo-horario')} />
        </View>
      }
    >
      <View style={[p.panel, st.top]}>
        <View style={st.lead}>
          {next ? (
            <Lead
              a={next}
              who={name(next.clientId)}
              what={serviceNames(next, services)}
              now={now}
              onArrived={() => {
                if (now - next.startMin > 5) router.push(`/atendimento/${next.id}`);
                else s.checkIn(next.id);
              }}
              onWarn={() => remind(next)}
            />
          ) : (
            <Quiet open={!!hours} had={todays.length} free={free.length} />
          )}
        </View>
        <View style={st.day}>
          <View style={st.stats}>
            <Stat value={String(todays.length)} label={todays.length === 1 ? 'atendimento' : 'atendimentos'} />
            <Stat value={brl(received)} label="recebido hoje" />
            <Stat value={brl(toReceive)} label="a receber" />
            <Stat value={free.length ? hhmm(free[0]) : '–'} label={free.length ? 'próxima hora livre' : 'sem hora livre'} />
          </View>
          {hours || todays.length || todayBlocks.length ? (
            <DayRibbon hours={hours} appts={todays} blocks={todayBlocks} now={now} name={name} onAppt={(id) => router.push(`/atendimento/${id}`)} />
          ) : (
            <Text style={T.sub}>Você não abre neste dia. Para mudar, vá em Ajustes e abra Dias e horários.</Text>
          )}
        </View>
      </View>

      <Columns gap={20} sideWidth={360}>
        {clients.length && appointments.length ? null : <FirstSteps />}

        <DayTable
          items={[...todays.map((a) => ({ at: a.startMin, a })), ...todayBlocks.map((b) => ({ at: b.startMin, b }))].sort((x, y) => x.at - y.at)}
          name={name}
        />

        <Side>
          {invite ? <TourInvite /> : push ? <PushInvite /> : <PasskeyInvite />}
          <OpenDeposits />
          {todo.length ? (
            <Panel title="Para resolver" note={String(todo.length)}>
              {todo.slice(0, 6).map((x) => (
                <Pressable key={x.id} accessibilityRole="link" onPress={x.go} style={[p.tr, p.trLine, st.todo]}>
                  <Avatar name={x.who} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={p.tdName} numberOfLines={1}>{x.who}</Text>
                    <Text style={st.small} numberOfLines={1}>{x.what}</Text>
                    <Text style={st.small} numberOfLines={1}>{x.more}</Text>
                  </View>
                </Pressable>
              ))}
              {todo.length > 6 ? (
                <View style={[p.tr, p.trLine, p.last, { minHeight: 40 }]}>
                  <Text style={st.small}>E mais {todo.length - 6}. Vão aparecendo conforme você resolve.</Text>
                </View>
              ) : (
                <View style={{ height: 6 }} />
              )}
            </Panel>
          ) : null}

          <Reminders />

          <Panel title="Quem chamar hoje">
            {calls.length === 0 ? (
              <Text style={[T.sub, { paddingHorizontal: 18, paddingBottom: 18 }]}>Todas as clientes estão em dia. Quando uma demorar a voltar, ela aparece aqui.</Text>
            ) : (
              <>
                {calls.map((c) => (
                  <View key={c.client.id} style={[p.tr, p.trLine, st.todo]}>
                    <Avatar name={c.client.name} />
                    <Pressable accessibilityRole="link" onPress={() => router.push(`/cliente/${c.client.id}`)} style={{ flex: 1, minWidth: 0 }}>
                      <Text style={p.tdName} numberOfLines={1}>{c.client.name}</Text>
                      <Text style={st.small} numberOfLines={2}>{c.reason}</Text>
                    </Pressable>
                    <IconButton
                      icon="wa"
                      label="Chamar no WhatsApp"
                      onPress={() => Linking.openURL(whatsappLink(c.client.phone, winBackMessage(c.client, settings.businessName, offer(c.client.id))))}
                    />
                  </View>
                ))}
                <View style={{ height: 6 }} />
              </>
            )}
          </Panel>
        </Side>
      </Columns>
    </TabScreen>
  );
}

function DayTable({ items, name }: { items: { at: number; a?: Appointment; b?: Block }[]; name: (id: string) => string }) {
  const services = useMimo((s) => s.services);
  return (
    <Panel title="Agenda de hoje" right={<PanelLink label="Abrir agenda" onPress={() => router.navigate('/agenda')} />}>
      {items.length === 0 ? (
        <Text style={[T.sub, { paddingHorizontal: 18, paddingBottom: 20 }]}>Nenhum horário marcado para hoje.</Text>
      ) : (
        <>
          <View style={p.th}>
            <Text style={[p.thT, st.cHour]}>Horário</Text>
            <Text style={[p.thT, st.cName]}>Cliente</Text>
            <Text style={[p.thT, st.cWhat]}>Serviço</Text>
            <Text style={[p.thT, st.cValue]}>Valor</Text>
            <Text style={[p.thT, st.cState]}>Situação</Text>
          </View>
          {items.map(({ a, b }, i) =>
            a ? (
              <Pressable key={a.id} accessibilityRole="link" onPress={() => router.push(`/atendimento/${a.id}`)} style={[p.tr, i > 0 && p.trLine, i === items.length - 1 && p.last]}>
                <Text style={[p.tdNum, st.cHour, { fontFamily: F.semi }]}>{timeRange(a)}</Text>
                <View style={[st.cName, { flexDirection: 'row', alignItems: 'center', gap: 10 }]}>
                  <Avatar name={name(a.clientId)} />
                  <Text style={[p.tdName, { flex: 1 }]} numberOfLines={1}>{name(a.clientId)}</Text>
                </View>
                <Text style={[p.tdSoft, st.cWhat]} numberOfLines={1}>{serviceNames(a, services)}{a.place === 'domicilio' ? ', na casa dela' : ''}</Text>
                <Text style={[p.tdNum, st.cValue]}>{brl(totalCents(a))}</Text>
                <View style={st.cState}>
                  <Status label={statusOf(a).label} tone={statusOf(a).tone} />
                </View>
              </Pressable>
            ) : b ? (
              <View key={b.id} style={[p.tr, i > 0 && p.trLine, i === items.length - 1 && p.last]}>
                <Text style={[p.tdNum, st.cHour, { color: C.muted }]}>{blockRange(b)}</Text>
                <Text style={[p.tdSoft, { flex: 1 }]} numberOfLines={1}>{blockTitle(b)}, bloqueado por você</Text>
              </View>
            ) : null,
          )}
        </>
      )}
    </Panel>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <View style={{ flexShrink: 0 }}>
      <Text style={st.statV}>{value}</Text>
      <Text style={st.small}>{label}</Text>
    </View>
  );
}

function Lead({ a, who, what, now, onArrived, onWarn }: { a: Appointment; who: string; what: string; now: number; onArrived: () => void; onWarn: () => void }) {
  const here = a.status === 'chegou';
  const wait = a.startMin - now;
  const open = () => router.push(`/atendimento/${a.id}`);
  return (
    <>
      <Pressable accessibilityRole="link" onPress={open} style={{ gap: 2, borderRadius: 8 }}>
        <Text style={st.leadTop}>{here ? 'Em atendimento agora' : wait > 0 ? `Próxima, daqui a ${inMinutes(wait)}` : 'Próxima, está na hora'}</Text>
        <Text style={st.leadName} numberOfLines={1}>{who}</Text>
        <Text style={st.leadSub} numberOfLines={2}>{timeRange(a)}, {what}{a.place === 'domicilio' ? ', na casa dela' : ''}</Text>
      </Pressable>
      <Wide>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={{ flex: 1 }}>
            <Button label={here ? 'Terminar e receber' : 'Ela chegou'} onPress={here ? open : onArrived} />
          </View>
          {here ? null : <Button kind="secondary" icon="wa" label="Avisar" onPress={onWarn} />}
        </View>
      </Wide>
    </>
  );
}

function Quiet({ open, had, free }: { open: boolean; had: number; free: number }) {
  return (
    <>
      <View style={{ gap: 2 }}>
        <Text style={st.leadName}>{!open && !had ? 'Hoje você não atende' : had || !free ? 'Por hoje, é só' : 'Seu dia está livre'}</Text>
        <Text style={st.leadSub}>{free ? `Ainda ${free === 1 ? 'cabe' : 'cabem'} ${plural(free, 'horário', 'horários')} hoje.` : 'Aproveite para divulgar os próximos dias.'}</Text>
      </View>
      <Wide>
        <Button icon="spark" label="Postar horários livres" onPress={() => router.push('/criar/horarios')} />
      </Wide>
    </>
  );
}

const st = StyleSheet.create({
  top: { flexDirection: 'row', overflow: 'hidden' },
  lead: { width: 340, backgroundColor: C.wine, padding: 20, gap: 18, justifyContent: 'space-between' },
  leadTop: { fontSize: 13.5, fontWeight: '600', color: C.onWine2 },
  leadName: { fontFamily: F.title, fontSize: 26, lineHeight: 32, letterSpacing: -0.6, color: C.onWine },
  leadSub: { fontSize: 14, lineHeight: 20, color: C.onWine2 },
  day: { flex: 1, minWidth: 0, paddingHorizontal: 24, paddingTop: 18, paddingBottom: 14, gap: 20, justifyContent: 'space-between' },
  stats: { flexDirection: 'row', gap: 40 },
  statV: { fontFamily: F.title, fontSize: 20, lineHeight: 25, letterSpacing: -0.4, color: C.ink },
  small: { fontSize: 13, lineHeight: 18, color: C.muted },
  todo: { gap: 12, paddingVertical: 10 },
  cHour: { width: 104 },
  cName: { flex: 6, minWidth: 0 },
  cWhat: { flex: 5, minWidth: 0 },
  cValue: { width: 74, textAlign: 'right' },
  cState: { width: 116 },
});
