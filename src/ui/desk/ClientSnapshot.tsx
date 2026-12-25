import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { clientStats, plural } from '@/domain/clients';
import { dayMonth, today } from '@/domain/dates';
import { brl } from '@/domain/money';
import { totalCents } from '@/domain/booking';
import type { Client } from '@/domain/types';
import { useMimo } from '@/store/useMimo';
import { byTime, serviceNames, statusOf } from '@/ui/appt';
import { Status } from '@/ui/kit';
import { Text } from '@/ui/Text';
import { C, F, T } from '@/ui/theme';

import { p, Panel, PanelLink } from './parts';

/** Quem é a cliente, ao lado do atendimento dela (só no computador). */
export function ClientSnapshot({ client, except }: { client: Client; except: string }) {
  const { appointments, services } = useMimo();
  const s = clientStats(client.id, appointments, today());
  const others = appointments.filter((a) => a.clientId === client.id && a.id !== except).sort(byTime).reverse().slice(0, 5);
  const facts = [
    { v: String(s.visits), l: s.visits === 1 ? 'visita' : 'visitas' },
    { v: brl(s.ltvCents), l: 'já gastou' },
    { v: s.lastVisit ? dayMonth(s.lastVisit) : '–', l: 'última visita' },
    { v: s.avgIntervalDays ? plural(Math.round(s.avgIntervalDays), 'dia', 'dias') : '–', l: 'entre as visitas' },
    { v: String(s.noShows), l: s.noShows === 1 ? 'falta' : 'faltas' },
  ];
  return (
    <Panel title={`Sobre ${client.name.split(' ')[0]}`} note={client.phone} right={<PanelLink label="Abrir ficha" onPress={() => router.push(`/cliente/${client.id}`)} />}>
      <View style={st.facts}>
        {facts.map((f) => (
          <View key={f.l}>
            <Text style={st.v}>{f.v}</Text>
            <Text style={st.l}>{f.l}</Text>
          </View>
        ))}
      </View>
      {client.allergies || client.notes ? (
        <View style={{ paddingHorizontal: 18, paddingBottom: 16, gap: 4 }}>
          {client.allergies ? <Text style={[T.sub, { color: C.bad.fg }]}>Alergias ou sensibilidade: {client.allergies}</Text> : null}
          {client.notes ? <Text style={T.sub}>{client.notes}</Text> : null}
        </View>
      ) : null}
      {others.map((a, i) => (
        <Pressable key={a.id} accessibilityRole="link" onPress={() => router.push(`/atendimento/${a.id}`)} style={[p.tr, p.trLine, { minHeight: 46 }, i === others.length - 1 && p.last]}>
          <Text style={[p.tdNum, { width: 48 }]}>{dayMonth(a.date)}</Text>
          <Text style={[p.td, { flex: 1 }]} numberOfLines={1}>{serviceNames(a, services)}</Text>
          <Text style={p.tdNum}>{brl(totalCents(a))}</Text>
          <View style={{ width: 104 }}>
            <Status label={statusOf(a).label} tone={statusOf(a).tone} />
          </View>
        </Pressable>
      ))}
    </Panel>
  );
}

const st = StyleSheet.create({
  facts: { flexDirection: 'row', gap: 36, paddingHorizontal: 18, paddingTop: 2, paddingBottom: 16 },
  v: { fontFamily: F.title2, fontSize: 17, lineHeight: 23, color: C.ink },
  l: { fontSize: 13, lineHeight: 18, color: C.muted },
});
