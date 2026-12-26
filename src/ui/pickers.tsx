import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, TextInput, View } from 'react-native';

import { addDays, dayMonth, formatDateBR, hhmm, parseDateBR, shortWeekday, today } from '@/domain/dates';
import { fromBrl } from '@/domain/prices';
import type { ISODate, PayMethod } from '@/domain/types';
import { useMimo } from '@/store/useMimo';

import { METHODS } from './appt';
import { useDense, useDesktop } from './desktop';
import { Button, dk, Field, Option, OptionGrid, Pill, Section, st, TimeField } from './kit';
import { MonthGrid } from './MonthGrid';
import { Text } from './Text';
import { C, T } from './theme';

// Escolhas que se repetem nas telas de marcar, registrar e acertar atendimentos.

export function ClientPicker({ clientId, onChange }: { clientId: string; onChange: (id: string) => void }) {
  const clients = useMimo((s) => s.clients);
  const [q, setQ] = useState('');
  const dense = useDense();
  const client = clients.find((c) => c.id === clientId);
  const found = clients
    .filter((c) => c.active)
    .filter((c) => !q || c.name.toLowerCase().includes(q.toLowerCase()))
    .slice(0, q ? 20 : 6);
  return (
    <Section title="Cliente">
      {client ? (
        <Option label={client.name} sub={client.phone} selected onPress={() => onChange('')} />
      ) : (
        <>
          <TextInput value={q} onChangeText={setQ} placeholder="Buscar cliente" placeholderTextColor={C.faint} style={[st.input, dense && dk.input]} />
          <OptionGrid>
            {found.map((c) => (
              <Option key={c.id} label={c.name} sub={c.phone} selected={false} onPress={() => onChange(c.id)} />
            ))}
          </OptionGrid>
          <Button kind="secondary" small icon="plus" label="Cadastrar nova cliente" onPress={() => router.push('/cliente/editar')} />
        </>
      )}
    </Section>
  );
}

export function ServicePicker({ serviceIds, onToggle }: { serviceIds: string[]; onToggle: (id: string) => void }) {
  const services = useMimo((s) => s.services);
  return (
    <Section title="Serviços">
      <OptionGrid>
      {services
        .filter((s) => s.active)
        .map((s) => (
          <Option
            key={s.id}
            multi
            label={s.name}
            sub={`${fromBrl(s.priceCents, s.priceFrom)} · ${s.durationMin} min`}
            selected={serviceIds.includes(s.id)}
            onPress={() => onToggle(s.id)}
          />
        ))}
      </OptionGrid>
    </Section>
  );
}

/** Próximos dias em fila, para marcar um horário. */
export function NextDays({ date, onChange }: { date: ISODate; onChange: (d: ISODate) => void }) {
  const desktop = useDesktop();
  const last = addDays(today(), 29);
  if (desktop) return <MonthGrid value={date} onChange={onChange} canPick={(d) => d >= today() && d <= last} />;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
      {Array.from({ length: 30 }, (_, i) => addDays(today(), i)).map((d) => (
        <Pill key={d} label={`${shortWeekday(d)} ${dayMonth(d)}`} selected={d === date} onPress={() => onChange(d)} />
      ))}
    </ScrollView>
  );
}

export function SlotPills({ slots, value, onChange, durationMin }: { slots: number[]; value: number | null; onChange: (m: number) => void; durationMin: number }) {
  if (!slots.length) return <Text style={T.sub}>Nenhum horário livre de {durationMin} min neste dia. Tente outro dia.</Text>;
  return (
    <View style={st.wrap}>
      {slots.map((m) => (
        <Pill key={m} label={hhmm(m)} selected={value === m} onPress={() => onChange(m)} />
      ))}
    </View>
  );
}

/** Lê o texto do campo de dia; sem ano, usa o ano atual (ou o passado, se cairia no futuro). */
export function readPastDay(text: string): ISODate | undefined {
  const y = new Date().getFullYear();
  const d = parseDateBR(text, y);
  if (d && d > today() && /^\d{1,2}[/.-]\d{1,2}$/.test(text.trim())) return parseDateBR(text, y - 1);
  return d;
}

/** Dia que já passou: atalhos Hoje e Ontem ou a data digitada. */
export function PastDayField({ label = 'Dia', text, onChange }: { label?: string; text: string; onChange: (t: string) => void }) {
  const day = readPastDay(text);
  return (
    <View style={{ gap: 8 }}>
      <Field
        label={label}
        value={text}
        onChangeText={onChange}
        placeholder="dd/mm"
        keyboardType="numbers-and-punctuation"
        error={day ? undefined : 'Use dia/mês, como 18/12.'}
      />
      <View style={st.wrap}>
        {[
          { l: 'Hoje', d: today() },
          { l: 'Ontem', d: addDays(today(), -1) },
        ].map((o) => (
          <Pill key={o.l} label={o.l} selected={day === o.d} onPress={() => onChange(formatDateBR(o.d))} />
        ))}
      </View>
    </View>
  );
}

export function LabeledTime({ label, value, onChange }: { label: string; value: string; onChange: (t: string) => void }) {
  return (
    <View style={{ flex: 1, gap: 6 }}>
      <Text style={T.label}>{label}</Text>
      {/* a caixa de hora cresce na horizontal */}
      <View style={{ flexDirection: 'row' }}>
        <TimeField label={label} value={value} onChange={onChange} />
      </View>
    </View>
  );
}

export function MethodPills({ value, onChange }: { value: PayMethod; onChange: (m: PayMethod) => void }) {
  return (
    <View style={{ gap: 8 }}>
      <Text style={T.label}>Forma</Text>
      <View style={st.wrap}>
        {METHODS.map((m) => (
          <Pill key={m.value} label={m.label} selected={value === m.value} onPress={() => onChange(m.value)} />
        ))}
      </View>
    </View>
  );
}

/** Centavos no formato do campo de valor: "45,00". */
export function moneyText(cents: number): string {
  return (cents / 100).toFixed(2).replace('.', ',');
}
