import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Platform, View } from 'react-native';

import { plural } from '@/domain/clients';
import { couponState } from '@/domain/coupons';
import { today } from '@/domain/dates';
import { DAY_NAMES, WEEK_ORDER } from '@/domain/hours';
import { isCustom } from '@/domain/messages';
import { formatPhone, isValidPhone } from '@/domain/publicBooking';
import { isLow } from '@/domain/stock';
import { useFeedback } from '@/lib/feedback';
import { useInstallWay } from '@/lib/install';
import { supabase, supabaseConfigured } from '@/lib/supabase';
import { useMimo } from '@/store/useMimo';
import { useTour } from '@/store/usePrefs';
import { signOutAndClear, syncNow, useAccount, type SyncStatus } from '@/sync/engine';
import { Button, Card, Columns, Field, IconBox, List, Page, Row, Section, Segmented, Side, Status } from '@/ui/kit';
import { InstallSheet } from '@/ui/InstallInvite';
import { isDesktop } from '@/ui/desktop';
import { LoginWays } from '@/ui/LoginWays';
import { Text } from '@/ui/Text';
import { canChooseTheme, chooseTheme, T, themeChoice, type ThemeChoice } from '@/ui/theme';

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

/** Os dados são dela: leva quando quiser e apaga quando quiser. */
function DataRows({ canDelete }: { canDelete?: boolean }) {
  return (
    <List>
      <Row first left={<IconBox name="download" />} title="Exportar meus dados" sub="Clientes, agenda e financeiro em uma planilha" onPress={() => router.push('/exportar')} />
      {canDelete ? <Row left={<IconBox name="close" />} title="Excluir minha conta" sub="Apaga a conta e tudo o que está nela" onPress={() => router.push('/excluir-conta')} /> : null}
    </List>
  );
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
        <DataRows />
      </Section>
    );
  }
  if (!session) return null;

  const st = STATUS[status];
  const when = lastSyncAt ? new Date(lastSyncAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : null;
  const hasPassword = session.user.app_metadata?.provider === 'email';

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
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Status label={st.label} tone={st.tone} />
          {when && status === 'idle' ? <Text style={T.sub}>às {when}</Text> : null}
        </View>
        {status === 'offline' ? <Text style={T.sub}>Tudo continua salvo no aparelho e vai para a nuvem quando a internet voltar.</Text> : null}
        {status === 'error' && error ? <Text style={T.sub}>{error}</Text> : null}
        <Button kind="ghost" small icon="check" label="Sincronizar agora" onPress={syncNow} disabled={status === 'syncing'} />
      </Card>
      <LoginWays />
      {hasPassword ? (
        <Card style={{ gap: 10 }}>
          <Field label="Nova senha" value={pw} onChangeText={setPw} secureTextEntry autoComplete="new-password" />
          {pwMsg ? <Text style={T.sub}>{pwMsg}</Text> : null}
          <Button kind="secondary" small label="Trocar senha" onPress={changePassword} disabled={!pw} />
        </Card>
      ) : null}
      <DataRows canDelete />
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
  const { settings, updateSettings, resetDemo, stock, coupons, couponUses, appointments } = useMimo();
  const liveCoupons = coupons.filter((c) => couponState(c, couponUses, appointments, today()) === 'ativo').length;
  const [theme] = useState(themeChoice);
  const feedback = useFeedback();
  const loadFeedback = feedback.load;
  useEffect(() => {
    loadFeedback();
  }, [loadFeedback]);
  const toRead = feedback.items?.filter((f) => !f.resolved).length ?? 0;
  const way = useInstallWay();
  const [installing, setInstalling] = useState(false);
  const items = stock.filter((i) => i.active !== false);
  const low = items.filter(isLow).length;
  const phoneBad = !!settings.whatsapp && !isValidPhone(settings.whatsapp);
  const open = WEEK_ORDER.filter((d) => settings.hours[d]).map((d) => DAY_NAMES[d].slice(0, 3));

  return (
    <Page wide>
      <Columns gap={28} even>
        <Section title="Seu espaço">
          <Card style={{ gap: 14 }}>
            <Field label="Nome do espaço" value={settings.businessName} onChangeText={(businessName) => updateSettings({ businessName })} maxLength={60} />
            <Field label="Seu nome" value={settings.ownerName} onChangeText={(ownerName) => updateSettings({ ownerName })} maxLength={60} />
            <Field
              label="Seu WhatsApp"
              value={settings.whatsapp ?? ''}
              onChangeText={(t) => updateSettings({ whatsapp: formatPhone(t) || undefined })}
              placeholder="(11) 90000-0000"
              keyboardType="phone-pad"
              error={phoneBad ? 'Coloque o DDD e o número.' : undefined}
              hint="Aparece como “Falar com você” nas páginas da cliente."
            />
            <Field label="Chave Pix (para o sinal)" value={settings.pixKey ?? ''} onChangeText={(pixKey) => updateSettings({ pixKey })} autoCapitalize="none" />
          </Card>
        </Section>

        <Side>
        <Section title="Negócio">
          <List>
            <Row first left={<IconBox name="tag" />} title="Serviços" sub="Preço, tempo, material e cuidados pós" onPress={() => router.push('/servicos')} />
            <Row left={<IconBox name="clock" />} title="Horário de trabalho" sub={open.length ? open.join(', ') : 'Nenhum dia aberto'} onPress={() => router.push('/horarios')} />
            <Row left={<IconBox name="tv" />} title="Painel de atendimento" sub="Quem está sendo atendida e quem vem depois, na TV ou no tablet" onPress={() => router.push('/painel-link')} />
            <Row
              left={<IconBox name="box" />}
              title="Materiais e estoque"
              sub={`${plural(items.length, 'item', 'itens')}, baixa automática ${settings.autoStock === false ? 'desligada' : 'ligada'}${low ? `, ${low} acabando` : ''}`}
              onPress={() => router.push('/estoque')}
            />
            <Row left={<IconBox name="wallet" />} title="Custos fixos" sub="Aluguel, internet, DAS" onPress={() => router.push('/custos')} />
            <Row left={<IconBox name="chart" />} title="Relatório do mês" sub="Quem voltou, quem faltou e quem marcou sozinha" onPress={() => router.push('/relatorio')} />
          </List>
        </Section>
        </Side>

        <Side>
        <Section title="Faça suas clientes voltarem">
          <List>
            <Row first left={<IconBox name="send" />} title="Meu link de agendamento" sub="A cliente marca sozinha, só nos horários livres" onPress={() => router.push('/link')} />
            <Row left={<IconBox name="globe" />} title="Minha página" sub="Capa, cor, fotos e redes sociais no seu link" onPress={() => router.push('/pagina')} />
            <Row left={<IconBox name="gift" />} title="Vale-mimo" sub="Vale-presente com o nome do seu espaço" onPress={() => router.push('/vales')} />
            <Row
              left={<IconBox name="tag" />}
              title="Cupons de desconto"
              sub={liveCoupons ? plural(liveCoupons, 'cupom valendo', 'cupons valendo') : 'A cliente usa o código no seu link'}
              onPress={() => router.push('/cupons')}
            />
            <Row
              left={<IconBox name="star" />}
              title="Cartão fidelidade"
              sub={settings.loyaltyOn ? `Ligado, ${settings.loyaltyGoal ?? 10} visitas` : 'Um prêmio para quem volta'}
              onPress={() => router.push('/fidelidade')}
            />
            <Row
              left={<IconBox name="wa" />}
              title="Mensagens"
              sub={`Confirmação e pós-atendimento, ${isCustom(settings, 'confirm') || isCustom(settings, 'aftercare') ? 'com o seu texto' : 'com o texto padrão'}`}
              onPress={() => router.push('/mensagens')}
            />
          </List>
        </Section>
        </Side>

        <Section title="Sinal e cancelamento">
          <Card style={{ gap: 6 }}>
            <Text style={T.body}>Sinal sugerido: {settings.depositPercent}%, descontado no final</Text>
            <Text style={T.body}>Devolve o sinal se desmarcar com {settings.refundNoticeHours}h</Text>
          </Card>
        </Section>

        <Side>
        <Section title="Aplicativo">
          {canChooseTheme ? (
            <Card style={{ gap: 10 }}>
              <Text style={T.label}>Aparência</Text>
              <Segmented<ThemeChoice>
                value={theme}
                onChange={chooseTheme}
                options={[
                  { value: 'claro', label: 'Clara' },
                  { value: 'escuro', label: 'Escura' },
                  { value: 'celular', label: isDesktop() ? 'Do computador' : 'Do celular' },
                ]}
              />
            </Card>
          ) : null}
          <List>
            <Row first left={<IconBox name="bell" />} title="Avisos" sub="Pedidos, trocas e desmarques pelo link" onPress={() => router.push('/avisos')} />
            <Row left={<IconBox name="cal" />} title="Ver no Google Agenda" sub="Seus atendimentos aparecem também lá" onPress={() => router.push('/google-agenda')} />
            <Row
              left={<IconBox name="spark" />}
              title="Tour pelo Me Mimei"
              sub="Reveja onde fica cada coisa"
              onPress={() => {
                router.dismissTo('/');
                useTour.getState().go(0);
              }}
            />
            {feedback.available ? (
              <Row left={<IconBox name="mail" />} title="Enviar feedback" sub="Uma ideia, um problema ou um elogio" onPress={() => router.push('/feedback')} />
            ) : null}
            {feedback.items ? (
              <Row
                left={<IconBox name="users" />}
                title="Feedbacks recebidos"
                sub={toRead ? `${toRead} para ver` : 'Nada novo para ver'}
                onPress={() => router.push('/feedbacks')}
              />
            ) : null}
            {way ? <Row left={<IconBox name="download" />} title="Instalar na tela inicial" sub="Abra o Me Mimei pelo ícone, como um app" onPress={() => setInstalling(true)} /> : null}
          </List>
          <InstallSheet visible={installing} onClose={() => setInstalling(false)} />
        </Section>
        </Side>

        <Conta />

        {!supabaseConfigured ? <Button kind="ghost" label="Apagar dados de teste deste aparelho" onPress={resetDemo} /> : null}
      </Columns>
    </Page>
  );
}
