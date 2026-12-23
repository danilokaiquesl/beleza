import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, Share, View } from 'react-native';

import { panelUrl } from '@/lib/booking';
import { Button, Card, Page, Section } from '@/ui/kit';
import { Text } from '@/ui/Text';
import { T } from '@/ui/theme';

// O endereço do painel de atendimento. Fica longe do link de agendamento de
// propósito: aquele é da cliente, este é só para as telas da dona.
export default function LinkDoPainel() {
  const [copied, setCopied] = useState(false);
  const url = panelUrl();

  async function share() {
    if (Platform.OS === 'web') {
      await navigator.clipboard?.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 3000);
    } else {
      await Share.share({ message: url });
    }
  }

  return (
    <Page>
      <View style={{ gap: 28 }}>
        <Text style={T.sub}>Uma tela deitada para deixar aberta na TV ou no tablet do seu espaço, com quem está sendo atendida e quem vem depois.</Text>
        <Button icon="tv" label="Abrir neste aparelho" onPress={() => router.push('/painel')} />
        <Section title="Abrir em outra tela">
          <Card style={{ gap: 12 }}>
            <Text selectable style={[T.body, { fontWeight: '600' }]}>{url}</Text>
            <Text style={T.sub}>Abra este endereço no navegador da TV ou do tablet e entre com a sua conta.</Text>
            <Button small kind="secondary" icon="link" label={Platform.OS === 'web' ? (copied ? 'Copiado' : 'Copiar link') : 'Compartilhar'} onPress={share} />
          </Card>
          <Text style={T.sub}>Este link é só seu. Sem a sua conta, quem abrir vê apenas a tela de entrar.</Text>
        </Section>
      </View>
    </Page>
  );
}
