import { router } from 'expo-router';
import { useState } from 'react';
import { Linking, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { clientStats, plural, whatsappLink } from '@/domain/clients';
import { dayMonth, daysBetween, hhmm, today } from '@/domain/dates';
import { brl } from '@/domain/money';
import { plain } from '@/domain/text';
import { canImport } from '@/lib/contacts';
import { useMimo } from '@/store/useMimo';
import { Icon } from '@/ui/Icon';
import { Avatar, Button, dk, Segmented, st, TabScreen } from '@/ui/kit';
import { TagChip, useTagFilter } from '@/ui/tags';
import { Text } from '@/ui/Text';
import { C, F, T } from '@/ui/theme';

import { IconButton, p } from './parts';

type Key = 'nome' | 'visitas' | 'ultima' | 'proximo' | 'media' | 'total';
type Filter = 'ativas' | 'inativas';

/** Clientes, no computador: tabela que ordena clicando no título da coluna. */
export function ClientesDesk() {
  const { clients, appointments } = useMimo();
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<Filter>('ativas');
  const [sort, setSort] = useState<{ key: Key; down: boolean }>({ key: 'nome', down: false });
  const [hover, setHover] = useState<string | null>(null);
  const day = today();
  const digits = q.replace(/\D/g, '');

  const value = (r: { name: string; s: ReturnType<typeof clientStats> }): string | number =>
    ({
      nome: plain(r.name),
      visitas: r.s.visits,
      ultima: r.s.lastVisit ?? '',
      proximo: r.s.next ? `${r.s.next.date}${String(r.s.next.startMin).padStart(4, '0')}` : '',
      media: r.s.ticketCents,
      total: r.s.ltvCents,
    })[sort.key];
  const { shown, bar: byTag, on: tagged } = useTagFilter(clients.filter((c) => (filter === 'ativas' ? c.active : !c.active)));
  const rows = shown
    .filter((c) => !q || plain(c.name).includes(plain(q)) || (digits.length > 2 && c.phone.replace(/\D/g, '').includes(digits)))
    .map((c) => ({ c, name: c.name, s: clientStats(c.id, appointments, day) }))
    .sort((a, b) => {
      const [x, y] = [value(a), value(b)];
      // sem valor fica sempre no fim, qualquer que seja a ordem
      if (!x !== !y) return x ? -1 : 1;
      const n = typeof x === 'number' ? x - (y as number) : x.localeCompare(y as string);
      return (sort.down ? -n : n) || a.name.localeCompare(b.name);
    });

  const head = (key: Key, label: string, style: object, right?: boolean) => {
    const on = sort.key === key;
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Ordenar por ${label.toLowerCase()}`}
        // texto começa de A a Z; número e data, do maior ou mais recente
        onPress={() => setSort({ key, down: on ? !sort.down : key !== 'nome' && key !== 'proximo' })}
        style={[style, s.th, right && { flexDirection: 'row-reverse' }]}
      >
        <Text style={[p.thT, on && { color: C.ink }]}>{label}</Text>
        <View style={{ opacity: on ? 1 : 0, transform: [{ rotate: sort.down ? '90deg' : '-90deg' }] }}>
          <Icon name="chev" size={12} color={C.ink} stroke={2.4} />
        </View>
      </Pressable>
    );
  };

  return (
    <TabScreen
      title="Clientes"
      subtitle={plural(clients.filter((c) => c.active).length, 'cliente ativa', 'clientes ativas')}
      action={
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {canImport ? <Button small kind="secondary" icon="download" label="Importar" onPress={() => router.push('/cliente/importar')} /> : null}
          <Button small kind="secondary" icon="plus" label="Nova cliente" onPress={() => router.push('/cliente/editar')} />
        </View>
      }
    >
      <View style={p.panel}>
        <View style={s.bar}>
          <View style={{ width: 320 }}>
            <View style={s.lens} pointerEvents="none">
              <Icon name="search" size={16} color={C.muted} />
            </View>
            <TextInput
              value={q}
              onChangeText={setQ}
              accessibilityLabel="Buscar por nome ou telefone"
              placeholder="Buscar por nome ou telefone"
              placeholderTextColor={C.muted}
              style={[st.input, dk.input, { minHeight: 38, paddingLeft: 36 }]}
            />
          </View>
          <Segmented<Filter>
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'ativas', label: 'Ativas' },
              { value: 'inativas', label: 'Inativas' },
            ]}
          />
          <Text style={[T.sub, { marginLeft: 'auto' }]}>{q || tagged ? plural(rows.length, 'encontrada', 'encontradas') : ''}</Text>
        </View>
        <View style={{ paddingHorizontal: 18, paddingBottom: 14 }}>{byTag}</View>

        <View style={p.th}>
          {head('nome', 'Nome', s.name)}
          <Text style={[p.thT, s.phone]}>WhatsApp</Text>
          {head('visitas', 'Visitas', s.num, true)}
          {head('ultima', 'Última visita', s.date, true)}
          {head('proximo', 'Próximo horário', s.date, true)}
          {head('media', 'Gasto médio', s.date, true)}
          {head('total', 'Já gastou', s.date, true)}
          <View style={{ width: 36 }} />
        </View>

        {rows.length === 0 ? (
          <Text style={[T.sub, { padding: 28, textAlign: 'center' }]}>
            {q ? `Ninguém com "${q}" em ${tagged ? 'clientes desta etiqueta' : filter}. Confira o nome ou limpe a busca.` : filter === 'ativas' ? 'Nenhuma cliente ainda. Clique em Nova cliente para cadastrar.' : 'Nenhuma cliente inativa.'}
          </Text>
        ) : null}
        {rows.map(({ c, s: x }, i) => (
          <View
            key={c.id}
            onPointerEnter={() => setHover(c.id)}
            onPointerLeave={() => setHover(null)}
            style={[p.tr, i > 0 && p.trLine, i === rows.length - 1 && p.last, hover === c.id && { backgroundColor: C.press }]}
          >
            <Pressable accessibilityRole="link" onPress={() => router.push(`/cliente/${c.id}`)} style={s.link}>
              <View style={[s.name, { flexDirection: 'row', alignItems: 'center', gap: 10 }]}>
                <Avatar name={c.name} />
                <Text style={[p.tdName, { flexShrink: 1 }]} numberOfLines={1}>{c.name}</Text>
                {c.tags?.length ? (
                  <View style={{ flexShrink: 0, maxWidth: '50%', flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                    <View style={{ flexShrink: 1 }}><TagChip label={c.tags[0]} /></View>
                    {c.tags.length > 1 ? <Text style={T.sub} accessibilityLabel={c.tags.slice(1).join(', ')}>+{c.tags.length - 1}</Text> : null}
                  </View>
                ) : null}
              </View>
              <Text style={[p.tdSoft, s.phone]} numberOfLines={1}>{c.phone}</Text>
              <Text style={[p.tdNum, s.num]}>{x.visits || '–'}</Text>
              <View style={s.date}>
                <Text style={[p.tdNum, { textAlign: 'right' }]}>{x.lastVisit ? dayMonth(x.lastVisit) : '–'}</Text>
                {x.lastVisit ? <Text style={s.ago}>{ago(daysBetween(x.lastVisit, day))}</Text> : null}
              </View>
              <Text style={[p.tdNum, s.date, !x.next && { color: C.faint }]}>{x.next ? `${dayMonth(x.next.date)}, ${hhmm(x.next.startMin)}` : '–'}</Text>
              <Text style={[p.tdNum, s.date]}>{x.ticketCents ? brl(x.ticketCents) : '–'}</Text>
              <Text style={[p.tdNum, s.date, { fontFamily: F.semi }]}>{x.ltvCents ? brl(x.ltvCents) : '–'}</Text>
            </Pressable>
            <IconButton bare icon="wa" label="Abrir no WhatsApp" onPress={() => Linking.openURL(whatsappLink(c.phone, `Oi, ${c.name.split(' ')[0]}!`))} />
          </View>
        ))}
      </View>
    </TabScreen>
  );
}

const ago = (n: number) => (n === 0 ? 'hoje' : n === 1 ? 'ontem' : `há ${n} dias`);

const s = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, paddingHorizontal: 18 },
  lens: { position: 'absolute', left: 12, top: 11, zIndex: 1 },
  th: { flexDirection: 'row', alignItems: 'center', gap: 3, minHeight: 28, borderRadius: 6 },
  link: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 16, alignSelf: 'stretch' },
  name: { flex: 5, minWidth: 0 },
  phone: { flex: 3, minWidth: 0 },
  num: { width: 66, textAlign: 'right' },
  date: { width: 116, textAlign: 'right' },
  ago: { fontSize: 12.5, lineHeight: 16, color: C.muted, textAlign: 'right' },
});
