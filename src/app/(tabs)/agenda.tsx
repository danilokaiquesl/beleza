import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { addDays, dayMonth, hhmm, longDay, shortWeekday, today, weekday } from '@/domain/dates';
import { freeSlots } from '@/domain/slots';
import { useMimo } from '@/store/useMimo';
import { byTime, serviceNames, STATUS, timeRange } from '@/ui/appt';
import { Avatar, Button, Card, Empty, List, Row, Section, Status, TabScreen } from '@/ui/kit';
import { C, T } from '@/ui/theme';

export default function Agenda() {
  const { appointments, clients, services, settings, blocks, addBlock, removeBlock } = useMimo();
  const [day, setDay] = useState(today());
  const days = Array.from({ length: 14 }, (_, i) => addDays(today(), i));
  const list = appointments.filter((a) => a.date === day && a.status !== 'desmarcado').sort(byTime);
  const dayBlocks = blocks.filter((b) => b.date === day);
  const hours = settings.hours[weekday(day)];
  const free = freeSlots({ date: day, durationMin: 30, place: 'salao', travelMin: 0, settings, appointments, blocks });
  const name = (id: string) => clients.find((c) => c.id === id)?.name ?? 'Cliente';

  return (
    <TabScreen
      title="Agenda"
      subtitle={longDay(day)}
      action={<Button small icon="plus" label="Novo" onPress={() => router.push({ pathname: '/novo-horario', params: { date: day } })} />}
    >
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {days.map((d) => {
          const sel = d === day;
          const count = appointments.filter((a) => a.date === d && a.status !== 'desmarcado').length;
          return (
            <Pressable
              key={d}
              onPress={() => setDay(d)}
              style={{
                width: 56,
                paddingVertical: 10,
                borderRadius: 14,
                alignItems: 'center',
                gap: 2,
                backgroundColor: sel ? C.ink : C.surface,
                borderWidth: 1,
                borderColor: sel ? C.ink : C.line,
              }}
            >
              <Text style={{ fontSize: 12, color: sel ? '#fff' : C.muted }}>{shortWeekday(d)}</Text>
              <Text style={{ fontSize: 17, fontWeight: '600', color: sel ? '#fff' : C.ink }}>{d.slice(8)}</Text>
              <Text style={{ fontSize: 11, color: sel ? '#fff' : C.faint }}>{count ? `${count}` : ' '}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {!hours ? (
        <Empty text={`Fechado neste dia (${dayMonth(day)}). Ajuste os dias de trabalho em Ajustes.`} />
      ) : (
        <Section title="Horários">
          {list.length === 0 ? (
            <Empty text="Nenhum atendimento neste dia." />
          ) : (
            <List>
              {list.map((a, i) => (
                <Row
                  key={a.id}
                  first={i === 0}
                  left={<Avatar name={name(a.clientId)} />}
                  title={`${timeRange(a)} · ${name(a.clientId)}`}
                  sub={`${a.source === 'link' ? 'Pelo link · ' : ''}${serviceNames(a, services)} · ${STATUS[a.status].label}${a.place === 'domicilio' ? ` · domicílio (+${a.travelMin} min ida e volta)` : ''}`}
                  onPress={() => router.push(`/atendimento/${a.id}`)}
                />
              ))}
            </List>
          )}
          <Card style={{ gap: 8 }}>
            <Text style={T.label}>
              Expediente {hhmm(hours.openMin)}–{hhmm(hours.closeMin)}
              {hours.lunchStartMin != null ? ` · almoço ${hhmm(hours.lunchStartMin)}–${hhmm(hours.lunchEndMin ?? hours.lunchStartMin)}` : ''}
            </Text>
            <Text style={T.sub}>
              {free.length ? `Livre para 30 min: ${free.map(hhmm).join(', ')}` : 'Dia cheio.'}
            </Text>
          </Card>
        </Section>
      )}

      {hours ? (
        <Section title="Bloqueios">
          {dayBlocks.map((b) => (
            <Card key={b.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={{ flex: 1 }}>
                <Status label={`${hhmm(b.startMin)}–${hhmm(b.endMin)} bloqueado`} tone="warn" />
              </View>
              <Button small kind="ghost" label="Liberar" onPress={() => removeBlock(b.id)} />
            </Card>
          ))}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button
              small
              kind="secondary"
              label="Bloquear manhã"
              onPress={() => addBlock({ date: day, startMin: hours.openMin, endMin: hours.lunchStartMin ?? 12 * 60, reason: 'manhã' })}
            />
            <Button
              small
              kind="secondary"
              label="Bloquear tarde"
              onPress={() => addBlock({ date: day, startMin: hours.lunchEndMin ?? 13 * 60, endMin: hours.closeMin, reason: 'tarde' })}
            />
          </View>
        </Section>
      ) : null}
    </TabScreen>
  );
}
