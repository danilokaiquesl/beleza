import { randomUUID } from 'expo-crypto';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { canSend, FEEDBACK_KINDS, FEEDBACK_MAX, sendError, type FeedbackKind } from '@/domain/feedback';
import { formatPhone, isValidPhone } from '@/domain/publicBooking';
import { sendFeedback } from '@/lib/feedback';
import { useMimo } from '@/store/useMimo';
import { Button, Card, Field, IconBox, Page, Segmented, Toggle } from '@/ui/kit';
import { Text } from '@/ui/Text';
import { C, T } from '@/ui/theme';

// Ajustes > Enviar feedback: ideia, problema ou elogio para quem faz o Me Mimei.

export default function EnviarFeedback() {
  const whatsapp = useMimo((s) => s.settings.whatsapp);
  const [id, setId] = useState(randomUUID);
  const [kind, setKind] = useState<FeedbackKind>('ideia');
  const [message, setMessage] = useState('');
  const [reply, setReply] = useState(false);
  const [phone, setPhone] = useState(whatsapp ?? '');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(0);
  const [done, setDone] = useState(false);

  const k = FEEDBACK_KINDS.find((x) => x.value === kind)!;
  const phoneBad = reply && !isValidPhone(phone);

  const send = async () => {
    setSending(true);
    setError(null);
    const e = await sendFeedback({ id, kind, message: message.trim(), contact: reply ? phone : null }).catch(() => ({ message: '' }));
    setSending(false);
    if (e) return setError(sendError(e.message));
    setSent((n) => n + 1);
    setDone(true);
  };

  const again = () => {
    setId(randomUUID());
    setMessage('');
    setDone(false);
  };

  if (done) {
    return (
      <Page saves={sent}>
        <Card style={{ alignItems: 'center', gap: 14, paddingVertical: 32, paddingHorizontal: 20 }}>
          <IconBox name="check" />
          <View accessibilityLiveRegion="polite" style={{ gap: 6 }}>
            <Text style={[T.title, { textAlign: 'center' }]}>Recebemos o seu recado!</Text>
            <Text style={[T.sub, { textAlign: 'center', maxWidth: 300 }]}>
              {reply ? 'Se precisar de mais detalhes, a gente chama você no WhatsApp.' : 'É lendo recados como o seu que a gente decide o que melhorar.'}
            </Text>
          </View>
          <Button label="Voltar" onPress={() => (router.canGoBack() ? router.back() : router.replace('/ajustes'))} />
          <Button kind="ghost" small label="Enviar outro" onPress={again} />
        </Card>
      </Page>
    );
  }

  return (
    <Page
      draft
      saves={sent}
      footer={<Button icon="send" label={sending ? 'Enviando…' : 'Enviar'} onPress={send} disabled={sending || !canSend(message) || phoneBad} />}
    >
      <View style={{ gap: 20 }}>
        <Text style={T.sub}>Conte o que ajudaria no seu dia. Quem faz o Me Mimei lê tudo.</Text>
        <Segmented<FeedbackKind> value={kind} onChange={setKind} options={FEEDBACK_KINDS} />
        <Field label={k.ask} value={message} onChangeText={setMessage} placeholder={k.example} multiline maxLength={FEEDBACK_MAX} />
        <View style={{ gap: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Text style={[T.body, { flex: 1, fontWeight: '600' }]}>Quero resposta no meu WhatsApp</Text>
            <Toggle value={reply} onChange={setReply} label="Quero resposta no meu WhatsApp" />
          </View>
          {reply ? (
            <Field
              label="Seu WhatsApp"
              value={phone}
              onChangeText={(t) => setPhone(formatPhone(t))}
              placeholder="(11) 90000-0000"
              keyboardType="phone-pad"
              error={phone && phoneBad ? 'Coloque o DDD e o número.' : undefined}
            />
          ) : null}
        </View>
        {error ? <Text accessibilityLiveRegion="polite" style={[T.sub, { color: C.bad.fg }]}>{error}</Text> : null}
        <Text style={T.sub}>Vão junto o seu nome, o nome do espaço e o tipo do aparelho. Nada das suas clientes é enviado.</Text>
      </View>
    </Page>
  );
}
