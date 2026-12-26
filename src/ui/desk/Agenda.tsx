import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { addDays, dayMonth, fromISODate, hhmm, longDay, monthName, nowMin, today, weekday } from '@/domain/dates';
import { brl } from '@/domain/money';
import { receivedFor } from '@/domain/outcome';
import { totalCents } from '@/domain/booking';
import { freeSlots } from '@/domain/slots';
import type { Block } from '@/domain/types';
import { weekOf } from '@/domain/week';
import { useMimo } from '@/store/useMimo';
import { byTime, serviceNames, statusOf, timeRange } from '@/ui/appt';
import { BlockSheet } from '@/ui/BlockSheet';
import { Button, Columns, Segmented, Side, SumLine, TabScreen } from '@/ui/kit';
import { MonthGrid } from '@/ui/MonthGrid';
import { Text } from '@/ui/Text';
import { T } from '@/ui/theme';

import { p, Panel, Stepper } from './parts';
import { TimeGrid } from './TimeGrid';

const cap = (t: string) => t.replace(/^./, (l) => l.toUpperCase());

/** "21 a 27 de dezembro de 2026" */
function weekTitle(week: string[]): string {
  const [a, b] = [week[0], week[6]];
  const n = (d: string) => fromISODate(d).getDate();
  const month = (d: string) => monthName(d.slice(0, 7));
  return a.slice(0, 7) === b.slice(0, 7) ? `${n(a)} a ${n(b)} de ${month(b)}` : `${n(a)} de ${month(a).split(' ')[0]} a ${n(b)} de ${month(b)}`;
}

/** Agenda, no computador: a grade de horas e, no dia, o mês ao lado. */
export function AgendaDesk() {
  const { appointments, clients, services, settings, blocks, transactions } = useMimo();
  const [day, setDay] = useState(today());
  const [view, setView] = useState<'dia' | 'semana'>('semana');
  // undefined = fechada; null = novo bloqueio; Block = editar/liberar
  const [sheet, setSheet] = useState<Block | null | undefined>(undefined);
  const name = (id: string) => clients.find((c) => c.id === id)?.name ?? 'Cliente';
  const onDate = (d: string) => appointments.filter((a) => a.date === d && a.status !== 'desmarcado');
  const list = onDate(day);
  // desmarcados e remarcados que já passaram ou deixaram dinheiro: para lembrar o que houve
  const off = appointments
    .filter((a) => a.date === day && a.status === 'desmarcado' && (day <= today() || receivedFor(a.id, transactions) > 0))
    .sort(byTime);
  const hours = settings.hours[weekday(day)];
  const free = freeSlots({ date: day, durationMin: 30, place: 'salao', travelMin: 0, settings, appointments, blocks, notBeforeMin: day === today() ? nowMin() : undefined });
  const step = view === 'semana' ? 7 : 1;
  const week = weekOf(day);

  const grid = (days: string[]) => (
    <TimeGrid
      days={days}
      appointments={appointments}
      blocks={blocks}
      hours={settings.hours}
      name={name}
      detail={(a) => `${serviceNames(a, services)}${a.place === 'domicilio' ? ', na casa dela' : ''}`}
      onDay={(d) => {
        setDay(d);
        setView('dia');
      }}
      onAppt={(id) => router.push(`/atendimento/${id}`)}
      onBlock={(b) => {
        setDay(b.date);
        setSheet(b);
      }}
      onSlot={(d, start) => router.push({ pathname: '/novo-horario', params: { date: d, start: String(start) } })}
    />
  );

  return (
    <TabScreen
      title="Agenda"
      subtitle={view === 'semana' ? weekTitle(week) : cap(longDay(day))}
      action={
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Stepper
            label="Hoje"
            prev={view === 'semana' ? 'Semana anterior' : 'Dia anterior'}
            next={view === 'semana' ? 'Próxima semana' : 'Próximo dia'}
            onPrev={() => setDay(addDays(day, -step))}
            onNext={() => setDay(addDays(day, step))}
            onLabel={() => setDay(today())}
          />
          <Segmented<'dia' | 'semana'>
            value={view}
            onChange={setView}
            options={[
              { value: 'dia', label: 'Dia' },
              { value: 'semana', label: 'Semana' },
            ]}
          />
          <Button small kind="secondary" icon="plus" label="Novo horário" onPress={() => router.push({ pathname: '/novo-horario', params: view === 'dia' && day >= today() ? { date: day } : {} })} />
        </View>
      }
    >
      {view === 'semana' ? (
        grid(week)
      ) : (
        <Columns gap={20} sideWidth={300}>
          {grid([day])}
          {off.length ? (
            <Panel title="Não aconteceram">
              {off.map((a) => {
                const got = receivedFor(a.id, transactions);
                return (
                  <View key={a.id} style={[p.tr, p.trLine]}>
                    <Text style={[p.tdNum, { width: 104 }]}>{timeRange(a)}</Text>
                    <Text style={[p.tdName, { flex: 1 }]} numberOfLines={1}>{name(a.clientId)}</Text>
                    <Text style={p.tdSoft}>{statusOf(a).label}{got > 0 ? `, recebeu ${brl(got)}` : ''}</Text>
                    <Button small kind="secondary" label="Abrir" onPress={() => router.push(`/atendimento/${a.id}`)} />
                  </View>
                );
              })}
            </Panel>
          ) : null}
          <Side>
            <MonthGrid value={day} onChange={setDay} count={(d) => onDate(d).length} />
            <Panel title="Resumo do dia">
              <View style={{ paddingHorizontal: 18, paddingBottom: 16, gap: 6 }}>
                <SumLine label="Atendimentos" value={String(list.length)} />
                <SumLine label="Valor marcado" value={brl(list.reduce((n, a) => n + totalCents(a), 0))} />
                <SumLine label="Expediente" value={hours ? `${hhmm(hours.openMin)} às ${hhmm(hours.closeMin)}` : 'Fechado'} />
                {hours && day >= today() ? (
                  <Text style={[T.sub, { marginTop: 4 }]}>{free.length ? `Livre para 30 min: ${free.map(hhmm).join(', ')}` : day === today() ? 'Sem mais horário livre hoje.' : 'Dia cheio.'}</Text>
                ) : null}
                {hours ? null : <Text style={T.sub}>Dia {dayMonth(day)} sem expediente. Os dias de trabalho ficam em Ajustes.</Text>}
              </View>
            </Panel>
            <View style={{ gap: 8, marginTop: -8 }}>
              {hours && day >= today() ? <Button small kind="secondary" icon="ban" label="Bloquear horário" onPress={() => setSheet(null)} /> : null}
              {day <= today() ? <Button small kind="secondary" icon="check" label="Atendi sem marcar" onPress={() => router.push({ pathname: '/ja-atendi', params: { date: day } })} /> : null}
              {day === today() ? <Button small kind="secondary" icon="tv" label="Painel de atendimento" onPress={() => router.push('/painel')} /> : null}
            </View>
          </Side>
        </Columns>
      )}

      {hours ? <BlockSheet visible={sheet !== undefined} onClose={() => setSheet(undefined)} date={day} hours={hours} editing={sheet ?? undefined} /> : null}
    </TabScreen>
  );
}
