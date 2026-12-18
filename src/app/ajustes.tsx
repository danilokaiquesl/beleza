import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Platform, Text, View } from 'react-native';

import { DAY_NAMES, describeDay, WEEK_ORDER } from '@/domain/hours';
import { isCustom } from '@/domain/messages';
import { isLow } from '@/domain/stock';
import { supabase, supabaseConfigured } from '@/lib/supabase';
import { useMimo } from '@/store/useMimo';
import { signOutAndClear, syncNow, useAccount, type SyncStatus } from '@/sync/engine';
import { Button, Card, Field, IconBox, List, Page, Row, Section, Status } from '@/ui/kit';
import { T } from '@/ui/theme';

const STATUS: Record<SyncStatus, { label: string; tone: 'ok' | 'warn' | 'bad' | 'neutral' | 'info' }> = {
  off: { label: 'Só neste aparelho', tone: 'neutral' },
  idle: { label: 'Salvo na nuvem', tone: 'ok' },
  syncing: { label: 'Sincronizando…', tone: 'info' },
  offline: { label: 'Sem internet', tone: 'warn' },
  error: { label: 'Erro ao salvar', tone: 'bad' },
};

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

function Conta() {
  const session = useAccount((a) => a.session);
  const status = useAccount((a) => a.status);
  const lastSyncAt = useAccount((a) => a.lastSyncAt);
  const error = useAccount((a) => a.error);
  const [pw, setPw] = useState('');
  const [pwMsg, setPwMsg] = useState<string | null>(null);

  if (!supabaseConfigured) {
    return (
      <Section title="Conta">
        <Card style={{ gap: 6 }}>
          <Status label={STATUS.off.label} tone="neutral" />
          <Text style={T.sub}>Login e cópia na nuvem ainda não foram configurados neste app. Os dados ficam só neste aparelho.</Text>
        </Card>
      </Section>
    );
  }
  if (!session) return null;

  const st = STATUS[status];
  const when = lastSyncAt ? new Date(lastSyncAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : null;
  const provider = session.user.app_metadata?.provider;

  async function changePassword() {
    setPwMsg(null);
    if (pw.length < 8) return setPwMsg('A senha precisa ter pelo menos 8 caracteres.');
    const { error: e } = (await supabase?.auth.updateUser({ password: pw })) ?? {};
    setPwMsg(e ? e.message : 'Senha trocada.');
    if (!e) setPw('');
  }

  return (
    <Section title="Conta">
      <Card style={{ gap: 12 }}>
        <View style={{ gap: 2 }}>
          <Text style={T.body}>{session.user.email}</Text>
          <Text style={T.sub}>Entrou com {provider === 'google' ? 'Google' : provider === 'apple' ? 'Apple' : 'e-mail e senha'}</Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Status label={st.label} tone={st.tone} />
          {when && status === 'idle' ? <Text style={T.sub}>às {when}</Text> : null}
        </View>
        {status === 'offline' ? <Text style={T.sub}>Tudo continua salvo no aparelho e vai para a nuvem quando a internet voltar.</Text> : null}
        {status === 'error' && error ? <Text style={T.sub}>{error}</Text> : null}
        <Button kind="ghost" small icon="check" label="Sincronizar agora" onPress={syncNow} disabled={status === 'syncing'} />
      </Card>
      {provider === 'email' ? (
        <Card style={{ gap: 10 }}>
          <Field label="Nova senha" value={pw} onChangeText={setPw} secureTextEntry autoComplete="new-password" />
          {pwMsg ? <Text style={T.sub}>{pwMsg}</Text> : null}
          <Button kind="secondary" small label="Trocar senha" onPress={changePassword} disabled={!pw} />
        </Card>
      ) : null}
      <Button
        kind="danger"
        label="Sair da conta"
        onPress={() =>
          confirm('Sair da conta?', 'Os dados ficam guardados na nuvem e voltam quando você entrar de novo. Este aparelho fica sem eles.', 'Sair', signOutAndClear)
        }
      />
    </Section>
  );
}

export default function Ajustes() {
  const { settings, updateSettings, resetDemo, stock } = useMimo();
  const items = stock.filter((i) => i.active !== false);
  const low = items.filter(isLow).length;

  return (
    <Page>
      <View style={{ gap: 28 }}>
        <Section title="Meu negócio">
          <Card style={{ gap: 14 }}>
            <Field label="Nome do espaço" value={settings.businessName} onChangeText={(businessName) => updateSettings({ businessName })} />
            <Field label="Seu nome" value={settings.ownerName} onChangeText={(ownerName) => updateSettings({ ownerName })} />
            <Field label="Chave Pix (para o sinal)" value={settings.pixKey ?? ''} onChangeText={(pixKey) => updateSettings({ pixKey })} autoCapitalize="none" />
          </Card>
        </Section>

        <Section title="Cadastros">
          <List>
            <Row first left={<IconBox name="tag" />} title="Serviços" sub="Preço, tempo, material e cuidados pós" onPress={() => router.push('/servicos')} />
            <Row
              left={<IconBox name="box" />}
              title="Materiais e estoque"
              sub={`${items.length} ${items.length === 1 ? 'item' : 'itens'} · baixa automática ${settings.autoStock === false ? 'desligada' : 'ligada'}${low ? ` · ${low} acabando` : ''}`}
              onPress={() => router.push('/estoque')}
            />
            <Row left={<IconBox name="clock" />} title="Custos fixos" sub="Aluguel, internet, DAS..." onPress={() => router.push('/custos')} />
            <Row
              left={<IconBox name="wa" />}
              title="Mensagens"
              sub={`Confirmação e pós-atendimento · ${isCustom(settings, 'confirm') || isCustom(settings, 'aftercare') ? 'seu texto' : 'texto padrão'}`}
              onPress={() => router.push('/mensagens')}
            />
            <Row left={<IconBox name="send" />} title="Meu link de agendamento" sub="A cliente marca sozinha só nos horários livres" onPress={() => router.push('/link')} />
            <Row left={<IconBox name="cal" />} title="Ver no Google Agenda" sub="Seus atendimentos aparecem também no Google Agenda" onPress={() => router.push('/google-agenda')} />
          </List>
        </Section>

        <Section title="Horário de trabalho" link="Editar" onLink={() => router.push('/horarios')}>
          <List>
            {WEEK_ORDER.map((wd, i) => (
              <Row
                key={wd}
                first={i === 0}
                title={DAY_NAMES[wd]}
                sub={describeDay(settings.hours[wd])}
                onPress={() => router.push('/horarios')}
              />
            ))}
          </List>
        </Section>

        <Section title="Sinal e cancelamento">
          <Card style={{ gap: 6 }}>
            <Text style={T.body}>Sinal sugerido: {settings.depositPercent}% (descontado no final)</Text>
            <Text style={T.body}>Devolve o sinal se desmarcar com {settings.refundNoticeHours}h</Text>
          </Card>
        </Section>

        <Conta />

        {!supabaseConfigured ? <Button kind="ghost" label="Apagar dados de teste deste aparelho" onPress={resetDemo} /> : null}
      </View>
    </Page>
  );
}
