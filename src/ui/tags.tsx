import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { plural } from '@/domain/clients';
import { today } from '@/domain/dates';
import { lateClients } from '@/domain/returns';
import { allTags, cleanTag, matchTag, TAG_MAX, TAG_SUGGESTIONS, toggleTag } from '@/domain/tags';
import { plain } from '@/domain/text';
import type { Client } from '@/domain/types';
import { useMimo } from '@/store/useMimo';

import { confirmAction } from './confirm';
import { useDesktop } from './desktop';
import { Button, dk, Field, Option, Pill, Sheet, st } from './kit';
import { Text } from './Text';
import { toast } from './Toast';
import { C, T } from './theme';

// Etiquetas de clientes: a dona cria, marca e filtra. "Sumidas" não é etiqueta
// guardada: sai da mesma conta do "Quem chamar hoje", com quem já foi chamada.

/** Começa com espaço: nenhuma etiqueta de verdade pode ter esse nome. */
const AWAY = ' sumidas';

export function TagChip({ label }: { label: string }) {
  return (
    <View style={s.chip}>
      <Text style={s.chipT} numberOfLines={1}>{label}</Text>
    </View>
  );
}

/** Filtro por etiqueta para a lista de clientes: quem aparece e a fila de botões. */
export function useTagFilter(base: Client[]) {
  const appointments = useMimo((x) => x.appointments);
  const services = useMimo((x) => x.services);
  const [picked, setPicked] = useState<string | null>(null);
  const [sheet, setSheet] = useState<{ tag?: string } | null>(null);
  const [open, setOpen] = useState(false);

  const away = new Set(lateClients(base, appointments, services, today()).map((x) => x.client.id));
  const tags = allTags(base);
  // a etiqueta escolhida pode ter sido apagada ou não ter ninguém nesta lista
  const on = picked === AWAY ? (away.size ? AWAY : null) : picked && tags.includes(picked) ? picked : null;
  const shown = !on ? base : base.filter((c) => (on === AWAY ? away.has(c.id) : c.tags?.includes(on)));
  const pick = (t: string) => setPicked(on === t ? null : t);
  const edit = (tag?: string) => {
    setSheet({ tag });
    setOpen(true);
  };

  const bar = (
    <View style={{ gap: 10 }}>
      <View style={s.wrap}>
        {away.size ? <Pill label={`Sumidas ${away.size}`} selected={on === AWAY} onPress={() => pick(AWAY)} /> : null}
        {tags.map((t) => (
          <Pill key={t} label={`${t} ${base.filter((c) => c.tags?.includes(t)).length}`} selected={on === t} onPress={() => pick(t)} />
        ))}
        <Pill label="+ Etiqueta" onPress={() => edit()} />
      </View>
      {on === AWAY ? <Text style={T.sub}>Passaram do tempo normal de voltar e não têm horário marcado.</Text> : null}
      {on && on !== AWAY ? (
        <View style={{ flexDirection: 'row' }}>
          <TextLink label={`Mudar a etiqueta ${on}`} onPress={() => edit(on)} />
        </View>
      ) : null}
      <Sheet
        visible={open}
        onClose={() => setOpen(false)}
        title={sheet?.tag ? 'Mudar etiqueta' : 'Nova etiqueta'}
        sub="Só você vê. A cliente não fica sabendo."
      >
        {open ? (
          <TagForm
            tag={sheet?.tag}
            onDone={(name) => {
              setPicked(name);
              setOpen(false);
            }}
          />
        ) : null}
      </Sheet>
    </View>
  );
  return { shown, bar, on: on !== null };
}

function TextLink({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} hitSlop={12} style={({ pressed }) => pressed && { opacity: 0.5 }}>
      <Text style={s.link}>{label}</Text>
    </Pressable>
  );
}

const MAX_ROWS = 40;

/** Nome da etiqueta e quem fica com ela, várias clientes de uma vez. */
function TagForm({ tag, onDone }: { tag?: string; onDone: (name: string | null) => void }) {
  const { clients, saveTag, removeTag } = useMimo();
  const known = allTags(clients).filter((t) => t !== tag);
  const desktop = useDesktop();
  const [name, setName] = useState(tag ?? '');
  const [q, setQ] = useState('');
  const [ids, setIds] = useState(() => new Set(tag ? clients.filter((c) => c.tags?.includes(tag)).map((c) => c.id) : []));
  // quem já tinha vem primeiro; a ordem não muda enquanto ela marca
  const [first] = useState(ids);
  const list = clients
    .filter((c) => c.active || first.has(c.id))
    .sort((a, b) => Number(first.has(b.id)) - Number(first.has(a.id)) || a.name.localeCompare(b.name));
  const found = list.filter((c) => !q || plain(c.name).includes(plain(q.trim())));
  const final = matchTag(name, known);
  const joins = !!final && known.includes(final);
  const ideas = tag ? [] : TAG_SUGGESTIONS.filter((t) => matchTag(t, known) === t && !known.includes(t));

  return (
    <>
      <Field
        label="Nome"
        value={name}
        onChangeText={setName}
        placeholder="Ex.: Noiva"
        maxLength={TAG_MAX}
        hint={joins ? (tag ? `Já existe ${final}: as duas viram uma só.` : `Já existe ${final}: quem você marcar entra nela.`) : undefined}
      />
      {ideas.length ? (
        <View style={s.wrap}>
          {ideas.map((t) => <Pill key={t} label={t} selected={name === t} onPress={() => setName(name === t ? '' : t)} />)}
        </View>
      ) : null}

      <View style={{ gap: 8 }}>
        <Text style={T.label}>{ids.size ? `Clientes · ${plural(ids.size, 'marcada', 'marcadas')}` : 'Quem tem essa etiqueta?'}</Text>
        {list.length > 6 ? <TextInput value={q} onChangeText={setQ} accessibilityLabel="Buscar cliente" placeholder="Buscar pelo nome" placeholderTextColor={C.muted} style={[st.input, desktop && dk.input]} /> : null}
        <ScrollView style={{ maxHeight: desktop ? 264 : 176 }} contentContainerStyle={{ gap: 8 }} nestedScrollEnabled keyboardShouldPersistTaps="handled">
          {found.slice(0, MAX_ROWS).map((c) => (
            <Option
              key={c.id}
              multi
              label={c.name}
              sub={c.active ? undefined : 'Inativa'}
              selected={ids.has(c.id)}
              onPress={() =>
                setIds((old) => {
                  const next = new Set(old);
                  if (!next.delete(c.id)) next.add(c.id);
                  return next;
                })
              }
            />
          ))}
          {found.length > MAX_ROWS ? <Text style={T.sub}>Mais {found.length - MAX_ROWS}. Busque pelo nome para achar.</Text> : null}
          {!found.length ? <Text style={T.sub}>{list.length ? 'Ninguém com esse nome.' : 'Cadastre uma cliente primeiro.'}</Text> : null}
        </ScrollView>
      </View>

      <Button
        label="Salvar"
        disabled={!final || !ids.size}
        onPress={() => {
          saveTag(tag, name, [...ids]);
          toast('Etiqueta salva');
          onDone(final);
        }}
      />
      {tag ? (
        <Button
          kind="danger"
          label="Apagar etiqueta"
          onPress={() =>
            confirmAction(`Apagar a etiqueta ${tag}?`, 'Ela sai de todas as clientes. As clientes e o histórico continuam.', 'Apagar', () => {
              removeTag(tag);
              toast('Etiqueta apagada');
              onDone(null);
            })
          }
        />
      ) : null}
    </>
  );
}

/** Etiquetas de uma cliente: toca para pôr ou tirar, ou escreve uma nova. */
export function TagPicker({ value, onChange }: { value: string[]; onChange: (tags: string[]) => void }) {
  const clients = useMimo((x) => x.clients);
  const [text, setText] = useState('');
  const known = [...new Set([...allTags(clients), ...value])];
  const options = [...known, ...TAG_SUGGESTIONS.filter((t) => matchTag(t, known) === t && !known.includes(t))];
  const add = () => {
    const t = matchTag(text, options);
    setText('');
    if (t && !value.includes(t)) onChange(toggleTag(value, t));
  };
  return (
    <View style={{ gap: 12 }}>
      <View style={s.wrap}>
        {options.map((t) => <Pill key={t} label={t} selected={value.includes(t)} onPress={() => onChange(toggleTag(value, t))} />)}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
        <View style={{ flex: 1 }}>
          {/* sair do campo também guarda: o que ela escreveu não se perde ao salvar */}
          <Field label="Criar outra" value={text} onChangeText={setText} placeholder="Ex.: Formanda" maxLength={TAG_MAX} onSubmitEditing={add} onBlur={add} />
        </View>
        <Button kind="secondary" label="Adicionar" disabled={!cleanTag(text)} onPress={add} />
      </View>
    </View>
  );
}

/** Na ficha: as etiquetas dela e o atalho para mudar. */
export function ClientTags({ client }: { client: Client }) {
  const saveClient = useMimo((x) => x.saveClient);
  const [open, setOpen] = useState(false);
  const tags = client.tags ?? [];
  return (
    <View style={[s.wrap, { alignItems: 'center' }]}>
      {tags.map((t) => <TagChip key={t} label={t} />)}
      <TextLink label={tags.length ? 'Mudar etiquetas' : '+ Etiqueta'} onPress={() => setOpen(true)} />
      <Sheet visible={open} onClose={() => setOpen(false)} title={`Etiquetas de ${client.name.split(' ')[0]}`} sub="Só você vê. Toque para pôr ou tirar.">
        <TagPicker value={tags} onChange={(next) => saveClient({ ...client, tags: next.length ? next : undefined })} />
        <Button label="Pronto" onPress={() => setOpen(false)} />
      </Sheet>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingVertical: 4, paddingHorizontal: 9, borderRadius: 8, backgroundColor: C.blush, maxWidth: '100%' },
  chipT: { fontSize: 12.5, fontWeight: '600', color: C.onBlush },
  link: { fontSize: 14, fontWeight: '600', color: C.lipText },
});
