import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';

import { plural } from '@/domain/clients';
import { buildCandidates, dddOf, searchable, type Candidate, type CandidateStatus, type RawContact } from '@/domain/contacts';
import { hasContactPicker, openContactsFile, openInChrome, phoneKind, pickContacts } from '@/lib/contacts';
import { useMimo } from '@/store/useMimo';
import { Icon } from '@/ui/Icon';
import { useDense } from '@/ui/desktop';
import { Avatar, BigTitle, Button, Card, dk, Empty, Field, IconBox, List, Option, Page, Pill, Row, Section, st, Status } from '@/ui/kit';
import { Text } from '@/ui/Text';
import { toast } from '@/ui/Toast';
import { C, T } from '@/ui/theme';

const STEP = 60; // agenda grande: mostra aos poucos

const WHY: Record<Exclude<CandidateStatus, 'nova'>, string> = {
  cliente: 'Já é cliente',
  inativa: 'Nas inativas',
  sem_ddd: 'Sem DDD',
  sem_telefone: 'Sem telefone',
};

const HOW = {
  iphone: [
    'Abra o app Contatos e toque em Listas, no canto de cima.',
    'Segure o dedo na lista e toque em Exportar.',
    'Deixe marcados só nome e telefone e salve em Arquivos.',
    'Volte aqui e toque em Abrir o arquivo.',
  ],
  android: [
    'Abra o app Contatos e procure Exportar (costuma ficar em Ajustes ou em Organizar).',
    'Salve o arquivo no celular. O nome dele termina em .vcf.',
    'Volte aqui, toque em Abrir o arquivo e escolha esse .vcf.',
  ],
  outro: [
    'Exporte seus contatos para um arquivo que termina em .vcf. No Google Contatos, a opção se chama vCard.',
    'Volte aqui e toque em Abrir o arquivo.',
  ],
};

export default function ImportarContatos() {
  const { clients, addClients, settings } = useMimo();
  // false também quando o navegador diz que tem a lista, mas falha ao abrir
  const dense = useDense();
  const [picker, setPicker] = useState(hasContactPicker);
  const [byFile, setByFile] = useState(!picker);
  const [kind] = useState(phoneKind);
  const [raw, setRaw] = useState<RawContact[] | null>(null);
  const [ddd, setDdd] = useState(() => dddOf(settings.whatsapp));
  // por contato: o telefone escolhido
  const [chosen, setChosen] = useState<Record<string, string>>({});
  const [q, setQ] = useState('');
  const [limit, setLimit] = useState(STEP);
  const [err, setErr] = useState('');

  const list = useMemo(() => (raw ? buildCandidates(raw, clients, ddd) : []), [raw, clients, ddd]);
  // o DDD só aparece se algum contato precisar dele
  const needsDdd = useMemo(() => !!raw && buildCandidates(raw, clients).some((c) => c.status === 'sem_ddd'), [raw, clients]);
  const picked = list.filter((c) => c.status === 'nova' && chosen[c.key]);
  const digits = /[a-z]/i.test(q) ? '' : q.replace(/\D/g, '');
  const shown = list.filter(
    (c) => !q.trim() || searchable(c.name).includes(searchable(q.trim())) || (!!digits && c.phones.some((p) => p.replace(/\D/g, '').includes(digits))),
  );
  const free = shown.filter((c) => c.status === 'nova');
  const allOn = free.length > 0 && free.every((c) => chosen[c.key]);

  const load = async (from: 'contatos' | 'arquivo') => {
    setErr('');
    try {
      const got = from === 'contatos' ? await pickContacts() : await openContactsFile();
      if (!got || (from === 'contatos' && !got.length)) return; // desistiu
      if (!got.length) {
        setErr('Não achei contatos nesse arquivo. Ele precisa terminar em .vcf.');
        return;
      }
      if (from === 'contatos') {
        // na lista do celular ela já escolheu: chegam marcadas, junto com as de antes
        const all = [...(raw ?? []), ...got];
        const now = buildCandidates(got, clients, ddd);
        setRaw(all);
        setChosen((old) => ({ ...old, ...Object.fromEntries(now.filter((c) => c.status === 'nova').map((c) => [c.key, c.phones[0]])) }));
      } else {
        setRaw(got);
        setChosen({});
      }
      setQ('');
      setLimit(STEP);
    } catch {
      if (from === 'contatos') {
        setPicker(false);
        setByFile(true);
        setErr('Este navegador não abriu seus contatos. Veja outro jeito acima.');
      } else setErr('Não deu para ler esse arquivo. Tente outro.');
    }
  };

  const toggle = (c: Candidate) =>
    setChosen((old) => {
      const { [c.key]: on, ...rest } = old;
      return on ? rest : { ...old, [c.key]: c.phones[0] };
    });
  const toggleAll = () =>
    setChosen((old) => {
      const next = { ...old };
      for (const c of free) {
        if (allOn) delete next[c.key];
        else next[c.key] ??= c.phones[0];
      }
      return next;
    });

  const save = () => {
    addClients(picked.map((c) => ({ name: c.name, phone: chosen[c.key] })));
    toast(picked.length === 1 ? 'Cliente importada' : `${picked.length} clientes importadas`);
    if (router.canGoBack()) router.back();
    else router.replace('/clientes');
  };

  if (!raw) {
    const toChrome = kind === 'android' && !picker;
    return (
      <Page panel
        footer={
          <>
            {err ? <Text accessibilityRole="alert" style={[T.sub, { color: C.bad.fg }]}>{err}</Text> : null}
            {!byFile ? (
              <>
                <Button label="Escolher nos contatos" onPress={() => load('contatos')} />
                <Button kind="ghost" label="Usar um arquivo" onPress={() => setByFile(true)} />
              </>
            ) : (
              <>
                {toChrome ? <Button label="Abrir no Chrome" onPress={openInChrome} /> : null}
                <Button kind={toChrome ? 'ghost' : 'primary'} label="Abrir o arquivo" onPress={() => load('arquivo')} />
              </>
            )}
          </>
        }
      >
        <View style={{ gap: 24 }}>
          <View style={{ gap: 12 }}>
            <IconBox name="users" />
            <BigTitle>Traga suas clientes dos contatos</BigTitle>
            <Text style={T.body}>
              {!byFile
                ? 'Seu celular abre a lista de contatos e você marca quem é cliente.'
                : toChrome
                  ? 'Este navegador não deixa abrir a lista de contatos. No Chrome, dá.'
                  : 'Seus contatos chegam por um arquivo. Depois você marca quem é cliente.'}
            </Text>
          </View>
          <View style={{ gap: 14 }}>
            {['Você escolhe quem; ninguém entra sem você marcar.', 'Os outros contatos não saem do seu celular.', 'Ninguém recebe mensagem.'].map((t) => (
              <View key={t} style={{ flexDirection: 'row', gap: 12 }}>
                <Icon name="check" size={20} color={C.ok.fg} />
                <Text style={[T.body, { flex: 1 }]}>{t}</Text>
              </View>
            ))}
          </View>
          {byFile && toChrome ? (
            <Section title="Pelo Chrome, mais fácil">
              <Steps items={['Toque em Abrir no Chrome.', 'Entre na sua conta do Me Mimei, se ele pedir.', 'Em Clientes, toque em Importar e escolha nos contatos.']} />
            </Section>
          ) : null}
          {byFile ? (
            <Section title={toChrome ? 'Ou por um arquivo' : 'Como fazer'}>
              <Steps items={HOW[kind]} />
            </Section>
          ) : null}
        </View>
      </Page>
    );
  }

  return (
    <Page draft
      footer={
        <>
          {err ? <Text accessibilityRole="alert" style={[T.sub, { color: C.bad.fg }]}>{err}</Text> : null}
          <Button label={picked.length ? `Importar ${plural(picked.length, 'cliente', 'clientes')}` : 'Marque quem é cliente'} onPress={save} disabled={!picked.length} />
        </>
      }
    >
      <View style={{ gap: 16 }}>
        <View style={{ gap: 4 }}>
          <Text style={T.title}>Quem é cliente?</Text>
          <Text style={T.sub}>
            {plural(list.length, 'contato', 'contatos')}. Só quem estiver marcado entra no Me Mimei.
          </Text>
        </View>
        {needsDdd ? (
          <Field
            label="DDD dos contatos salvos sem DDD"
            value={ddd}
            onChangeText={(v) => setDdd(v.replace(/\D/g, '').slice(0, 2))}
            placeholder="11"
            keyboardType="number-pad"
            maxLength={2}
            hint="Usado só nos números que estão sem."
          />
        ) : null}
        {list.length > 6 ? (
          <TextInput
            value={q}
            onChangeText={(v) => {
              setQ(v);
              setLimit(STEP);
            }}
            accessibilityLabel="Buscar nos contatos"
            placeholder="Buscar por nome ou telefone"
            placeholderTextColor={C.faint}
            style={[st.input, dense && dk.input]}
          />
        ) : null}
        <View style={[st.secH, { minHeight: 24 }]}>
          <Text style={T.sub}>{plural(picked.length, 'marcada', 'marcadas')}</Text>
          {free.length > 1 ? (
            <Pressable accessibilityRole="button" onPress={toggleAll} hitSlop={12}>
              <Text style={st.link}>{allOn ? 'Desmarcar' : 'Marcar'} {q.trim() ? `${free.length} da busca` : 'todas'}</Text>
            </Pressable>
          ) : null}
        </View>
        {shown.length === 0 ? <Empty icon="users" text="Nenhum contato com esse nome ou telefone." /> : null}
        <View style={{ gap: 8 }}>
          {shown.slice(0, limit).map((c) =>
            c.status === 'nova' ? (
              <View key={c.key} style={{ gap: 8 }}>
                <Option multi label={c.name} sub={chosen[c.key] ?? c.phones[0]} selected={!!chosen[c.key]} onPress={() => toggle(c)} />
                {chosen[c.key] && c.phones.length > 1 ? (
                  <View style={st.wrap}>
                    {c.phones.map((p) => (
                      <Pill key={p} label={p} selected={chosen[c.key] === p} onPress={() => setChosen((old) => ({ ...old, [c.key]: p }))} />
                    ))}
                  </View>
                ) : null}
              </View>
            ) : (
              <List key={c.key}>
                <View style={{ flexDirection: 'row', alignItems: 'center', paddingRight: 14 }}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Row first left={<Avatar name={c.name} />} title={c.name} sub={c.phones[0]} />
                  </View>
                  <View>
                    <Status label={WHY[c.status]} tone={c.status === 'cliente' ? 'ok' : 'neutral'} />
                  </View>
                </View>
              </List>
            ),
          )}
        </View>
        {shown.length > limit ? <Button kind="ghost" label={`Mostrar mais (${shown.length - limit})`} onPress={() => setLimit((n) => n + STEP)} /> : null}
        <Button kind="secondary" label={!byFile ? 'Escolher mais contatos' : 'Abrir outro arquivo'} onPress={() => load(byFile ? 'arquivo' : 'contatos')} />
      </View>
    </Page>
  );
}

function Steps({ items }: { items: string[] }) {
  return (
    <Card style={{ gap: 12 }}>
      {items.map((t, i) => (
        <View key={t} style={{ flexDirection: 'row', gap: 12 }}>
          <Text style={[T.body, { fontWeight: '700', color: C.lipText, width: 14 }]}>{i + 1}</Text>
          <Text style={[T.body, { flex: 1 }]}>{t}</Text>
        </View>
      ))}
    </Card>
  );
}
