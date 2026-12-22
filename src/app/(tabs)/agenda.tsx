import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { ScrollView, Text, type ScrollViewInstance } from 'react-native';

import { blockRange, blockTitle } from '@/domain/blocks';
import { addDays, dayMonth, hhmm, longDay, shortWeekday, today, weekday } from '@/domain/dates';
import { brl } from '@/domain/money';
import { receivedFor } from '@/domain/outcome';
import { freeSlots } from '@/domain/slots';
import { useMimo } from '@/store/useMimo';
import { byTime, serviceNames, statusOf, timeRange } from '@/ui/appt';
import type { Appointment, Block } from '@/domain/types';
import { BlockSheet } from '@/ui/BlockSheet';
import { Avatar, Button, Card, Empty, IconBox, List, Row, Section, TabScreen, Tap } from '@/ui/kit';
import { C, F, T } from '@/ui/theme';

const PAST_DAYS = 30;
const DAY_W = 56;
const DAY_GAP = 8;

export default function Agenda() {
  const { appointments, clients, services, settings, blocks, transactions } = useMimo();
  const [day, setDay] = useState(today());
  // undefined = fechada; null = novo bloqueio; Block = editar/liberar
  const [sheet, setSheet] = useState<Block | null | undefined>(undefined);
  // 30 dias para trás, para ver e acertar o que já aconteceu; a fila abre em hoje
  const days = Array.from({ length: PAST_DAYS + 14 }, (_, i) => addDays(today(), i - PAST_DAYS));
  const strip = useRef<ScrollViewInstance>(null);
  const placed = useRef(false);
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

  return (
    <TabScreen
      title="Agenda"
      subtitle={longDay(day)}
      action={<Button small icon="plus" label="Novo" onPress={() => router.push({ pathname: '/novo-horario', params: day >= today() ? { date: day } : {} })} />}
    >
      <ScrollView
        ref={strip}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: DAY_GAP }}
        onContentSizeChange={() => {
          if (placed.current) return;
          placed.current = true;
          strip.current?.scrollTo({ x: PAST_DAYS * (DAY_W + DAY_GAP), animated: false });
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
                backgroundColor: sel ? C.ink : C.surface,
                borderWidth: 1,
                borderColor: sel ? C.ink : C.line,
              }}
            >
              <Text style={{ fontSize: 12, color: sel ? C.surface : C.muted }}>{shortWeekday(d)}</Text>
              <Text style={{ fontFamily: F.serif, fontSize: 19, color: sel ? C.surface : C.ink }}>{d.slice(8)}</Text>
              <Text style={{ fontSize: 11, color: sel ? C.surface : C.faint }}>{count ? `${count}` : ' '}</Text>
            </Tap>
          );
        })}
      </ScrollView>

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
        {day <= today() ? (
          <Button small kind="secondary" icon="check" label="Já atendi (fora da agenda)" onPress={() => router.push({ pathname: '/ja-atendi', params: { date: day } })} />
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
      </Section>

      {off.length ? (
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
