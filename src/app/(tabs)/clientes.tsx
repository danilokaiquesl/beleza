import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { clientStats, plural } from '@/domain/clients';
import { dayMonth, today } from '@/domain/dates';
import { brl } from '@/domain/money';
import { canImport } from '@/lib/contacts';
import type { Client } from '@/domain/types';
import { useMimo } from '@/store/useMimo';
import { Avatar, Button, Empty, List, Row, Segmented, TabScreen, st } from '@/ui/kit';
import { useDesktop } from '@/ui/desktop';
import { Text } from '@/ui/Text';
import { C, F, HAIR, T } from '@/ui/theme';

type Filter = 'ativas' | 'inativas';
type Sort = 'nome' | 'ltv' | 'recentes';

export default function Clientes() {
  const { clients, appointments } = useMimo();
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<Filter>('ativas');
  const [sort, setSort] = useState<Sort>('nome');
  const day = today();
  const desktop = useDesktop();

  const rows = clients
    .filter((c) => (filter === 'ativas' ? c.active : !c.active))
    .filter((c) => !q || c.name.toLowerCase().includes(q.toLowerCase()) || c.phone.includes(q))
    .map((c) => ({ c, s: clientStats(c.id, appointments, day) }))
    .sort((a, b) =>
      sort === 'ltv'
        ? b.s.ltvCents - a.s.ltvCents
        : sort === 'recentes'
          ? (b.s.lastVisit ?? '').localeCompare(a.s.lastVisit ?? '')
          : a.c.name.localeCompare(b.c.name),
    );

  const search = (
      <TextInput
        value={q}
        onChangeText={setQ}
        placeholder="Buscar por nome ou telefone"
        placeholderTextColor={C.faint}
        style={st.input}
      />
  );
  const byState = (
      <Segmented<Filter>
        value={filter}
        onChange={setFilter}
        options={[
          { value: 'ativas', label: 'Ativas' },
          { value: 'inativas', label: 'Inativas' },
        ]}
      />
  );
  const bySort = (
      <Segmented<Sort>
        value={sort}
        onChange={setSort}
        options={[
          { value: 'nome', label: 'A–Z' },
          { value: 'ltv', label: 'Mais gastaram' },
          { value: 'recentes', label: 'Recentes' },
        ]}
      />
  );

  return (
    <TabScreen
      title="Clientes"
      subtitle={plural(clients.filter((c) => c.active).length, 'ativa', 'ativas')}
      action={
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {canImport ? <Button small kind="secondary" icon="download" label="Importar" onPress={() => router.push('/cliente/importar')} /> : null}
          <Button small kind="secondary" icon="plus" label="Nova" onPress={() => router.push('/cliente/editar')} />
        </View>
      }
    >
      {desktop ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ flex: 1 }}>{search}</View>
          <View style={{ width: 210 }}>{byState}</View>
          <View style={{ width: 340 }}>{bySort}</View>
        </View>
      ) : null}
      {desktop ? null : search}
      {desktop ? null : byState}
      {desktop ? null : bySort}
      {rows.length === 0 ? (
        <Empty icon="users" text={filter === 'ativas' ? 'Nenhuma cliente ainda. Toque em Nova para cadastrar.' : 'Nenhuma cliente inativa.'} />
      ) : desktop ? (
        <ClientTable rows={rows} />
      ) : (
        <List>
          {rows.map(({ c, s }, i) => (
            <Row
              key={c.id}
              first={i === 0}
              left={<Avatar name={c.name} />}
              title={c.name}
              sub={s.lastVisit ? `${plural(s.visits, 'visita', 'visitas')} · última ${dayMonth(s.lastVisit)}` : 'Ainda sem atendimento'}
              value={s.ltvCents ? brl(s.ltvCents) : undefined}
              onPress={() => router.push(`/cliente/${c.id}`)}
            />
          ))}
        </List>
      )}
    </TabScreen>
  );
}

/** No computador, a lista vira uma tabela com o que cabe a mais. */
function ClientTable({ rows }: { rows: { c: Client; s: ReturnType<typeof clientStats> }[] }) {
  return (
    <List>
      <View style={[tb.row, { minHeight: 44, backgroundColor: C.soft }]}>
        <Text style={[tb.head, tb.name]}>Nome</Text>
        <Text style={[tb.head, tb.phone]}>WhatsApp</Text>
        <Text style={[tb.head, tb.num]}>Visitas</Text>
        <Text style={[tb.head, tb.num]}>Última visita</Text>
        <Text style={[tb.head, tb.num]}>Já gastou</Text>
      </View>
      {rows.map(({ c, s }) => (
        <Pressable key={c.id} accessibilityRole="link" onPress={() => router.push(`/cliente/${c.id}`)} style={[tb.row, tb.line]}>
          <View style={[tb.name, { flexDirection: 'row', alignItems: 'center', gap: 12 }]}>
            <Avatar name={c.name} />
            <Text style={{ flex: 1, fontSize: 15.5, fontWeight: '600', color: C.ink }} numberOfLines={1}>{c.name}</Text>
          </View>
          <Text style={[T.body, tb.phone]} numberOfLines={1}>{c.phone}</Text>
          <Text style={[T.body, tb.num]}>{s.visits || '–'}</Text>
          <Text style={[T.body, tb.num]}>{s.lastVisit ? dayMonth(s.lastVisit) : '–'}</Text>
          <Text style={[T.body, tb.num, { fontFamily: F.title2 }]}>{s.ltvCents ? brl(s.ltvCents) : '–'}</Text>
        </Pressable>
      ))}
    </List>
  );
}

const tb = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 64, paddingHorizontal: 18, backgroundColor: C.surface },
  line: { borderTopWidth: HAIR, borderTopColor: C.lineSoft },
  head: { fontSize: 13, fontWeight: '600', color: C.muted },
  name: { flex: 3, minWidth: 0 },
  phone: { flex: 2 },
  num: { flex: 1, minWidth: 96, textAlign: 'right' },
});
