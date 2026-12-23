import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { ScrollView, View, type ScrollViewInstance } from 'react-native';

import { blockRange, blockTitle } from '@/domain/blocks';
import { addDays, dayMonth, hhmm, longDay, shortWeekday, today, weekday } from '@/domain/dates';
import { brl } from '@/domain/money';
import { receivedFor } from '@/domain/outcome';
import { weekOf } from '@/domain/week';
import { freeSlots } from '@/domain/slots';
import { useMimo } from '@/store/useMimo';
import { byTime, serviceNames, statusOf, timeRange } from '@/ui/appt';
import type { Appointment, Block } from '@/domain/types';
import { BlockSheet } from '@/ui/BlockSheet';
import { Avatar, Button, Card, Empty, IconBox, List, Row, Section, Segmented, Side, TabScreen, Tap } from '@/ui/kit';
import { isDesktop, useDesktop } from '@/ui/desktop';
import { MonthGrid } from '@/ui/MonthGrid';
import { WeekGrid } from '@/ui/WeekGrid';
import { Text } from '@/ui/Text';
import { C, F, T } from '@/ui/theme';

const PAST_DAYS = 30;
const DAY_W = 56;
const DAY_GAP = 8;

export default function Agenda() {
  const { appointments, clients, services, settings, blocks, transactions } = useMimo();
  const [day, setDay] = useState(today());
  const [view, setView] = useState<'dia' | 'semana'>(() => (isDesktop() ? 'semana' : 'dia'));
  const desktop = useDesktop();
  // undefined = fechada; null = novo bloqueio; Block = editar/liberar
  const [sheet, setSheet] = useState<Block | null | undefined>(undefined);
  // 30 dias para trás, para ver e acertar o que já aconteceu; a fila abre em hoje
  const days = Array.from({ length: PAST_DAYS + 14 }, (_, i) => addDays(today(), i - PAST_DAYS));
  const strip = useRef<ScrollViewInstance>(null);
  const list = appointments.filter((a) => a.date === day && a.status !== 'desmarcado').sort(byTime);
  // desmarcados e remarcados que já passaram ou deixaram dinheiro: para lembrar o que houve
  const off = appointments
    .filter((a) => a.date === day && a.status === 'desmarcado' && (day <= today() || receivedFor(a.id, transactions) > 0))
    .sort(byTime);
  const dayBlocks = blocks.filter((b) => b.date === day);
  // atendimentos e compromissos dela na mesma lista, por horário
  const items: ({ kind: 'appt'; at: number; a: Appointment } | { kind: 'block'; at: number; b: Block })[] = [
    ...list.map((a) => ({ kind: 'appt' as const, at: a.startMin, a })),
    ...dayBlocks.map((b) => ({ kind: 'block' as const, at: b.startMin, b })),
  ].sort((x, y) => x.at - y.at);
  const hours = settings.hours[weekday(day)];
  const free = freeSlots({ date: day, durationMin: 30, place: 'salao', travelMin: 0, settings, appointments, blocks });
  const name = (id: string) => clients.find((c) => c.id === id)?.name ?? 'Cliente';

  const week = weekOf(day);

  const picker = (
      <Segmented<'dia' | 'semana'>
        value={view}
        onChange={setView}
        options={[
          { value: 'dia', label: 'Dia' },
          { value: 'semana', label: 'Semana' },
        ]}
      />
  );
  const tools = (
    <>
        {day === today() ? <Button small kind="secondary" icon="tv" label="Abrir painel de atendimento" onPress={() => router.push('/painel')} /> : null}
        {day <= today() ? (
          <Button small kind="secondary" icon="check" label="Atendi sem marcar" onPress={() => router.push({ pathname: '/ja-atendi', params: { date: day } })} />
        ) : null}
        {hours && day >= today() ? (
          <>
          <Button small kind="secondary" icon="ban" label="Bloquear horário" onPress={() => setSheet(null)} />
          <Card style={{ gap: 8 }}>
            <Text style={T.label}>
              Expediente {hhmm(hours.openMin)}–{hhmm(hours.closeMin)}
              {hours.lunchStartMin != null ? ` · almoço ${hhmm(hours.lunchStartMin)}–${hhmm(hours.lunchEndMin ?? hours.lunchStartMin)}` : ''}
            </Text>
            <Text style={T.sub}>
              {free.length ? `Livre para 30 min: ${free.map(hhmm).join(', ')}` : 'Dia cheio.'}
            </Text>
          </Card>
          </>
        ) : null}
    </>
  );
  const add = <Button small kind="secondary" icon="plus" label="Novo" onPress={() => router.push({ pathname: '/novo-horario', params: day >= today() ? { date: day } : {} })} />;

  return (
    <TabScreen
      title="Agenda"
      subtitle={view === 'dia' ? longDay(day) : `${dayMonth(week[0])} a ${dayMonth(week[6])}`}
      action={
        desktop ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ width: 220 }}>{picker}</View>
            {add}
          </View>
        ) : (
          add
        )
      }
    >
      {desktop ? null : picker}

      {view === 'semana' ? (
        <View style={{ gap: 16 }}>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button small kind="ghost" label="Semana anterior" onPress={() => setDay(addDays(day, -7))} />
            {desktop && !week.includes(today()) ? <Button small kind="ghost" label="Esta semana" onPress={() => setDay(today())} /> : null}
            <Button small kind="ghost" label="Próxima semana" onPress={() => setDay(addDays(day, 7))} />
          </View>
          <WeekGrid
            days={week}
            appointments={appointments}
            blocks={blocks}
            hours={settings.hours}
            name={name}
            detail={desktop ? (a) => serviceNames(a, services) : undefined}
            onDay={(d) => {
              setDay(d);
              setView('dia');
            }}
            onAppt={(id) => router.push(`/atendimento/${id}`)}
          />
        </View>
      ) : null}

      {view === 'dia' && !desktop ? (
      <ScrollView
        ref={strip}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: DAY_GAP }}
        onContentSizeChange={() => {
          const at = days.indexOf(day); // volta da semana no dia escolhido
          strip.current?.scrollTo({ x: (at < 0 ? PAST_DAYS : at) * (DAY_W + DAY_GAP), animated: false });
        }}
      >
        {days.map((d) => {
          const sel = d === day;
          const count = appointments.filter((a) => a.date === d && a.status !== 'desmarcado').length;
          return (
            <Tap
              key={d}
              accessibilityRole="button"
              accessibilityState={{ selected: sel }}
              accessibilityLabel={`${shortWeekday(d)} ${d.slice(8)}${count ? `, ${count} atendimento${count > 1 ? 's' : ''}` : ''}`}
              onPress={() => setDay(d)}
              style={{
                width: DAY_W,
                paddingVertical: 10,
                borderRadius: 28,
                alignItems: 'center',
                gap: 2,
                backgroundColor: sel ? C.wine : C.surface,
                borderWidth: 1,
                borderColor: sel ? C.wine : C.line,
              }}
            >
              <Text style={{ fontSize: 12, color: sel ? C.onWine : C.muted }}>{shortWeekday(d)}</Text>
              <Text style={{ fontFamily: F.title, fontSize: 19, color: sel ? C.onWine : C.ink }}>{d.slice(8)}</Text>
              <Text style={{ fontSize: 11, color: sel ? C.onWine : C.faint }}>{count ? `${count}` : ' '}</Text>
            </Tap>
          );
        })}
      </ScrollView>
      ) : null}

      {view === 'dia' ? (
      <Section title="Horários">
        {items.length === 0 ? (
          <Empty
            icon={hours ? 'cal' : 'ban'}
            text={hours ? 'Nenhum atendimento neste dia.' : `Fechado neste dia (${dayMonth(day)}). Ajuste os dias de trabalho em Ajustes.`}
          />
        ) : (
          <List>
            {items.map((it, i) =>
              it.kind === 'block' ? (
                <Row
                  key={it.b.id}
                  first={i === 0}
                  left={<IconBox name="ban" />}
                  title={`${blockRange(it.b)} · ${blockTitle(it.b)}`}
                  sub="Bloqueado · fora do link de agendamento"
                  onPress={() => setSheet(it.b)}
                />
              ) : (
                <Row
                  key={it.a.id}
                  first={i === 0}
                  left={<Avatar name={name(it.a.clientId)} />}
                  title={`${timeRange(it.a)} · ${name(it.a.clientId)}`}
                  sub={`${it.a.source === 'link' ? 'Pelo link · ' : ''}${serviceNames(it.a, services)} · ${statusOf(it.a).label}${it.a.place === 'domicilio' ? ` · domicílio${it.a.travelMin ? ` (+${it.a.travelMin} min ida e volta)` : ''}` : ''}`}
                  onPress={() => router.push(`/atendimento/${it.a.id}`)}
                />
              ),
            )}
          </List>
        )}
        {desktop ? null : tools}
      </Section>
      ) : null}

      {view === 'dia' && desktop ? (
        <Side>
          <MonthGrid value={day} onChange={setDay} count={(d) => appointments.filter((a) => a.date === d && a.status !== 'desmarcado').length} />
          <View style={{ gap: 12, marginTop: 20 }}>{tools}</View>
        </Side>
      ) : null}

      {view === 'dia' && off.length ? (
        <Section title="Não aconteceram">
          <List>
            {off.map((a, i) => {
              const got = receivedFor(a.id, transactions);
              return (
                <Row
                  key={a.id}
                  first={i === 0}
                  left={<Avatar name={name(a.clientId)} />}
                  title={`${timeRange(a)} · ${name(a.clientId)}`}
                  sub={`${statusOf(a).label}${got > 0 ? ` · recebeu ${brl(got)}` : ''}`}
                  onPress={() => router.push(`/atendimento/${a.id}`)}
                />
              );
            })}
          </List>
        </Section>
      ) : null}

      {hours ? (
        <BlockSheet
          visible={sheet !== undefined}
          onClose={() => setSheet(undefined)}
          date={day}
          hours={hours}
          editing={sheet ?? undefined}
        />
      ) : null}
    </TabScreen>
  );
}
