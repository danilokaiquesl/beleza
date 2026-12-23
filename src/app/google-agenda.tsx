import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Linking, Platform, Share, View } from 'react-native';

import { googleSubscribeUrl, webcalUrl } from '@/domain/ical';
import { agendaFeedUrl, loadAgendaFeed, setShowNames, type AgendaFeed } from '@/lib/agendaGoogle';
import { supabaseConfigured } from '@/lib/supabase';
import { syncNow, useAccount } from '@/sync/engine';
import { Button, Card, Page, Section, Toggle } from '@/ui/kit';
import { Text } from '@/ui/Text';
import { C, T } from '@/ui/theme';

// "Ver no Google Agenda": um link secreto que o Google Agenda assina. Os
// atendimentos do Me Mimei aparecem lá sozinhos (só para ver; mudar continua
// sendo aqui no Me Mimei).

function confirm(title: string, msg: string, ok: string, onOk: () => void) {
  if (Platform.OS === 'web') {
    if (window.confirm(`${title}\n\n${msg}`)) onOk();
    return;
  }
  Alert.alert(title, msg, [
    { text: 'Cancelar', style: 'cancel' },
    { text: ok, style: 'destructive', onPress: onOk },
  ]);
}

function open(url: string) {
  if (Platform.OS === 'web') window.open(url, '_blank', 'noopener');
  else Linking.openURL(url);
}

export default function GoogleAgenda() {
  const session = useAccount((a) => a.session);
  const [feed, setFeed] = useState<AgendaFeed | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'missing' | 'error'>('loading');
  const [msg, setMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    if (!session) return;
    let alive = true;
    loadAgendaFeed()
      .then((f) => {
        if (!alive) return;
        if (!f) return setState('missing');
        setFeed(f);
        setState('ready');
      })
      .catch((e) => {
        if (!alive) return;
        setMsg(e instanceof Error ? e.message : String(e));
        setState('error');
      });
    return () => {
      alive = false;
    };
  }, [session, reload]);

  if (!supabaseConfigured || !session) {
    return (
      <Page>
        <Card style={{ gap: 8 }}>
          <Text style={T.title}>Precisa da conta</Text>
          <Text style={T.sub}>A agenda chega no Google pela nuvem, então só funciona com login.</Text>
        </Card>
      </Page>
    );
  }
  if (state === 'loading') {
    return (
      <Page>
        <ActivityIndicator color={C.ink} />
      </Page>
    );
  }
  if (state !== 'ready' || !feed) {
    return (
      <Page>
        <Card style={{ gap: 10 }}>
          <Text style={T.title}>{state === 'missing' ? 'Seus dados ainda estão indo para a nuvem' : 'Não deu para abrir'}</Text>
          <Text style={T.sub}>
            {state === 'missing'
              ? 'Confira a internet e tente de novo em instantes.'
              : `${msg ?? ''} Se acabou de atualizar o app, confira se a migração 0005 foi rodada no Supabase.`}
          </Text>
          <Button
            kind="secondary"
            small
            label="Tentar de novo"
            onPress={() =>
              syncNow().then(() => {
                setState('loading');
                setReload((n) => n + 1);
              })
            }
          />
        </Card>
      </Page>
    );
  }

  const url = agendaFeedUrl(feed.token);

  async function copy() {
    if (Platform.OS === 'web') {
      await navigator.clipboard?.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 3000);
    } else {
      await Share.share({ message: url });
    }
  }

  async function toggleNames(v: boolean) {
    if (!feed) return;
    const before = feed;
    setFeed({ ...feed, show_names: v });
    setMsg(null);
    try {
      await setShowNames(feed.business_id, v);
    } catch (e) {
      setFeed(before);
      setMsg(e instanceof Error ? e.message : String(e));
    }
  }

  function reset() {
    confirm(
      'Gerar um link novo?',
      'O link antigo para de funcionar na hora. Depois, tire a agenda antiga do Google Agenda e adicione a nova.',
      'Gerar novo',
      async () => {
        setBusy(true);
        setMsg(null);
        try {
          const f = await loadAgendaFeed(true);
          if (f) setFeed(f);
          setMsg('Link novo pronto. Adicione de novo no Google Agenda.');
        } catch (e) {
          setMsg(e instanceof Error ? e.message : String(e));
        } finally {
          setBusy(false);
        }
      },
    );
  }

  return (
    <Page>
      <View style={{ gap: 28 }}>
        <Text style={T.sub}>
          Seus atendimentos aparecem sozinhos numa agenda chamada “Me Mimei” no seu Google Agenda, junto com seus outros compromissos.
          Para marcar, mudar ou desmarcar, continue usando o Me Mimei.
        </Text>

        <Section title="1. Adicionar no Google Agenda">
          <Card style={{ gap: 12 }}>
            <Button icon="cal" label="Abrir no Google Agenda" onPress={() => open(googleSubscribeUrl(url))} />
            <Text style={T.sub}>
              Abre o Google Agenda perguntando “Adicionar esta agenda?”. Toque em Adicionar. Melhor fazer isso no navegador do
              computador ou do celular, entrando com a sua conta Google.
            </Text>
            <Button small kind="secondary" label="Usar na Agenda do iPhone" onPress={() => open(webcalUrl(url))} />
          </Card>
        </Section>

        <Section title="Se o botão não funcionar">
          <Card style={{ gap: 10 }}>
            <Text style={T.body}>1. Copie o link abaixo.</Text>
            <Text style={T.body}>2. No computador, abra calendar.google.com.</Text>
            <Text style={T.body}>3. Na esquerda, em “Outras agendas”, clique no + e depois em “Do URL”.</Text>
            <Text style={T.body}>4. Cole o link e clique em “Adicionar agenda”.</Text>
            <Text selectable style={[T.sub, { fontFamily: Platform.select({ ios: 'Menlo', default: 'monospace' }) }]}>
              {url}
            </Text>
            <Button small icon="send" label={Platform.OS === 'web' ? (copied ? 'Copiado' : 'Copiar link') : 'Compartilhar link'} onPress={copy} />
          </Card>
        </Section>

        <Section title="Bom saber">
          <Card style={{ gap: 8 }}>
            <Text style={T.sub}>• O Google atualiza essa agenda sozinho, mas sem pressa: uma mudança no Me Mimei pode levar algumas horas para aparecer lá.</Text>
            <Text style={T.sub}>• No celular Android, abra o app Google Agenda › Configurações › Me Mimei e ligue “Sincronizar”, se ela não aparecer.</Text>
            <Text style={T.sub}>• Horários a confirmar aparecem com “?” no começo.</Text>
            <Text style={T.sub}>• Vai para lá só o horário, os serviços, o primeiro nome e o endereço do domicílio. Telefone, alergias, observações e valores ficam só no Me Mimei.</Text>
          </Card>
        </Section>

        <Section title="Privacidade">
          <Card style={{ gap: 14 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={{ flex: 1 }}>
                <Text style={T.body}>Mostrar o nome da cliente</Text>
                <Text style={T.sub}>{feed.show_names ? 'Ex.: “Maquiagem · Ana”' : 'Ex.: “Maquiagem · Cliente”'}</Text>
              </View>
              <Toggle value={feed.show_names} onChange={toggleNames} label="Mostrar o nome da cliente" />
            </View>
            <Text style={T.sub}>
              O link é secreto: quem tiver ele vê seus horários. Não poste nem mande para ninguém. Se mandou sem querer, gere um novo.
            </Text>
            <Button small kind="danger" label={busy ? 'Gerando…' : 'Gerar link novo'} disabled={busy} onPress={reset} />
          </Card>
          {msg ? <Text style={[T.sub, !msg.startsWith('Link novo') && { color: C.bad.fg }]}>{msg}</Text> : null}
        </Section>
      </View>
    </Page>
  );
}
