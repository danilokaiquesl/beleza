import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';

import { plural } from '@/domain/clients';
import { buildCandidates, dddOf, searchable, type Candidate, type CandidateStatus, type RawContact } from '@/domain/contacts';
import { hasContactPicker, openContactsFile, phoneKind, pickContacts } from '@/lib/contacts';
import { useMimo } from '@/store/useMimo';
import { Icon } from '@/ui/Icon';
import { Avatar, Button, Card, Empty, Field, IconBox, List, Option, Page, Pill, Row, Section, Status, st } from '@/ui/kit';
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
    'Volte aqui e abra o arquivo.',
  ],
  android: [
    'O jeito mais fácil é abrir o Mimo no Chrome: lá dá para escolher direto na lista do celular.',
    'Se preferir ficar aqui, exporte os contatos pelo app Contatos (o arquivo termina em .vcf).',
    'Volte aqui e abra o arquivo.',
  ],
  outro: [
    'Exporte seus contatos para um arquivo que termina em .vcf. No Google Contatos, a opção se chama vCard.',
    'Volte aqui e abra o arquivo.',
  ],
};

export default function ImportarContatos() {
  const { clients, addClients, settings } = useMimo();
  const [picker] = useState(hasContactPicker);
  const [raw, setRaw] = useState<RawContact[] | null>(null);
  const [ddd, setDdd] = useState(() => dddOf(settings.whatsapp));
  // por contato: o telefone escolhido
  const [chosen, setChosen] = useState<Record<string, string>>({});
  const [q, setQ] = useState('');
  const [limit, setLimit] = useState(STEP);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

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
    // o seletor de arquivo nem sempre avisa que foi fechado: ele não trava os botões
    setBusy(from === 'contatos');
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
      setErr(from === 'contatos' ? 'Não deu para abrir seus contatos. Tente de novo ou use um arquivo.' : 'Não deu para ler esse arquivo. Tente outro.');
    } finally {
      setBusy(false);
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
    return (
      <Page
        footer={
          <>
            {err ? <Text accessibilityRole="alert" style={[T.sub, { color: C.bad.fg }]}>{err}</Text> : null}
            {picker ? <Button label="Escolher nos contatos" onPress={() => load('contatos')} disabled={busy} /> : null}
            <Button kind={picker ? 'ghost' : 'primary'} label="Abrir arquivo de contatos" onPress={() => load('arquivo')} disabled={busy} />
          </>
        }
      >
        <View style={{ gap: 24 }}>
          <View style={{ gap: 12 }}>
            <IconBox name="users" />
            <Text style={T.display}>Traga suas clientes dos contatos</Text>
            <Text style={T.body}>
              {picker ? 'Seu celular abre a lista de contatos e você marca quem é cliente.' : 'Neste navegador, seus contatos chegam por um arquivo. Depois você marca quem é cliente.'}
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
          {picker ? null : (
            <Section title="Como fazer">
              <Card style={{ gap: 12 }}>
                {HOW[phoneKind()].map((t, i) => (
                  <View key={t} style={{ flexDirection: 'row', gap: 12 }}>
                    <Text style={[T.body, { fontWeight: '700', color: C.lipText, width: 14 }]}>{i + 1}</Text>
                    <Text style={[T.body, { flex: 1 }]}>{t}</Text>
                  </View>
                ))}
              </Card>
            </Section>
          )}
        </View>
      </Page>
    );
  }

  return (
    <Page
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
            {plural(list.length, 'contato', 'contatos')}. Só quem estiver marcado entra no Mimo.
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
            style={st.input}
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
        <Button kind="secondary" label={picker ? 'Escolher mais contatos' : 'Abrir outro arquivo'} onPress={() => load(picker ? 'contatos' : 'arquivo')} disabled={busy} />
      </View>
    </Page>
  );
}
