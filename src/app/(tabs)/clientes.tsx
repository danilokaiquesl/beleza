import { router } from 'expo-router';
import { useState } from 'react';
import { TextInput, View } from 'react-native';

import { clientStats, plural } from '@/domain/clients';
import { dayMonth, today } from '@/domain/dates';
import { brl } from '@/domain/money';
import { canImport } from '@/lib/contacts';
import { useMimo } from '@/store/useMimo';
import { Avatar, Button, Empty, List, Row, Segmented, TabScreen, st } from '@/ui/kit';
import { ClientesDesk } from '@/ui/desk/Clientes';
import { useDesktop } from '@/ui/desktop';
import { useTagFilter } from '@/ui/tags';
import { C } from '@/ui/theme';

type Filter = 'ativas' | 'inativas';
type Sort = 'nome' | 'ltv' | 'recentes';

export default function Clientes() {
  return useDesktop() ? <ClientesDesk /> : <ClientesMobile />;
}

function ClientesMobile() {
  const { clients, appointments } = useMimo();
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<Filter>('ativas');
  const [sort, setSort] = useState<Sort>('nome');
  const day = today();

  const { shown, bar: byTag, on: tagged } = useTagFilter(clients.filter((c) => (filter === 'ativas' ? c.active : !c.active)));
  const rows = shown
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
      {search}
      {byState}
      {bySort}
      {byTag}
      {rows.length === 0 ? (
        <Empty icon="users" text={q ? `Ninguém com "${q}"${tagged ? ' nesta etiqueta' : ''}.` : filter === 'ativas' ? 'Nenhuma cliente ainda. Toque em Nova para cadastrar.' : 'Nenhuma cliente inativa.'} />
      ) : (
        <List>
          {rows.map(({ c, s }, i) => (
            <Row
              key={c.id}
              first={i === 0}
              left={<Avatar name={c.name} />}
              title={c.name}
              sub={`${s.lastVisit ? `${plural(s.visits, 'visita', 'visitas')} · última ${dayMonth(s.lastVisit)}` : 'Ainda sem atendimento'}${c.tags?.length ? `\n${c.tags.join(' · ')}` : ''}`}
              value={s.ltvCents ? brl(s.ltvCents) : undefined}
              onPress={() => router.push(`/cliente/${c.id}`)}
            />
          ))}
        </List>
      )}
    </TabScreen>
  );
}
