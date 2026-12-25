import { Stack } from 'expo-router';
import type { ReactNode } from 'react';
import { ActivityIndicator, Image, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Icon, Wordmark } from './Icon';
import { useDesktop } from './desktop';
import { Button, Card, Columns, Side } from './kit';
import { usePaint } from './paint';
import { Text } from './Text';
import { C, F, MAX_W, T } from './theme';

// No computador a página usa a largura: o conteúdo à esquerda e, à direita, o
// resumo com o botão, que acompanha a rolagem (no celular ele fica embaixo).

// Moldura das páginas que a cliente abre sem login: o link, o horário dela e o
// presente. O nome do espaço vem primeiro; o Me Mimei só assina embaixo.

export function PublicHero({ name, about, address, left, avatar }: { name: string; about?: string | null; address?: string | null; left?: ReactNode; avatar?: string | null }) {
  const desktop = useDesktop();
  const P = usePaint();
  return (
    <View style={[s.hero, { backgroundColor: P.wine }]}>
      <View style={[s.col, desktop && s.wide, { gap: 6 }]}>
        {left}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          {avatar ? <Image source={{ uri: avatar }} accessibilityLabel={`Foto de ${name}`} style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: P.wine2 }} /> : null}
          <Text style={[s.name, { color: P.onWine, flexShrink: 1 }]}>{name}</Text>
        </View>
        {about ? <Text style={[s.about, { color: P.onWine2 }]}>{about}</Text> : null}
        {address ? (
          <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
            <Icon name="pin" size={15} color={P.onWine2} />
            <Text style={[s.about, { flex: 1, color: P.onWine2 }]}>{address}</Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

export function PublicScreen({ title, header, children, footer, aside }: { title: string; header?: ReactNode; children: ReactNode; footer?: ReactNode; aside?: ReactNode }) {
  const desktop = useDesktop();
  if (desktop) {
    return (
      <View style={[s.root, { backgroundColor: C.ground }]}>
        <Stack.Screen options={{ title }} />
        <ScrollView keyboardShouldPersistTaps="handled">
          {header}
          <View style={[s.col, s.wide, s.wideBody]}>
            <Columns gap={28}>
              {footer ? (
                <Side sticky>
                  <Card style={{ padding: 20, gap: aside ? 16 : 10 }}>
                    {aside}
                    {footer}
                  </Card>
                </Side>
              ) : null}
              {children}
            </Columns>
            <Signature />
          </View>
        </ScrollView>
      </View>
    );
  }
  return (
    <SafeAreaView edges={['bottom']} style={s.root}>
      <Stack.Screen options={{ title }} />
      <ScrollView keyboardShouldPersistTaps="handled">
        {header}
        <View style={[s.col, s.body]}>
          {children}
          <Signature />
        </View>
      </ScrollView>
      {footer ? (
        <View style={s.bar}>
          <View style={[s.col, { gap: 8 }]}>{footer}</View>
        </View>
      ) : null}
    </SafeAreaView>
  );
}

function Signature() {
  return (
    <View style={{ alignItems: 'center', gap: 2, paddingTop: 8 }}>
      <Text style={{ fontSize: 12.5, color: C.muted }}>Agenda feita com</Text>
      <Wordmark width={96} />
    </View>
  );
}

/** Carregando, link que não existe ou sem internet. */
export function PublicState({ title, text, onRetry }: { title?: string; text?: string; onRetry?: () => void }) {
  return (
    <View style={[s.root, { alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12 }]}>
      {title ? (
        <>
          <Text style={[T.title, { fontSize: 22, lineHeight: 28, textAlign: 'center' }]}>{title}</Text>
          <Text style={[T.body, { textAlign: 'center', color: C.muted, maxWidth: 340 }]}>{text}</Text>
          {onRetry ? <Button kind="secondary" label="Tentar de novo" onPress={onRetry} /> : null}
        </>
      ) : (
        <ActivityIndicator color={C.lip} />
      )}
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  col: { width: '100%', maxWidth: MAX_W, alignSelf: 'center' },
  // 32 de margem fora: alinha o nome do espaço com o conteúdo
  wide: { maxWidth: 1040 },
  wideBody: { padding: 32, paddingTop: 36, paddingBottom: 40, gap: 48, maxWidth: 1104 },
  hero: { paddingHorizontal: 20, paddingTop: 30, paddingBottom: 24 },
  name: { fontFamily: F.title, fontSize: 31, lineHeight: 36, letterSpacing: -0.9 },
  about: { fontSize: 14.5, lineHeight: 20 },
  body: { padding: 20, paddingTop: 24, paddingBottom: 32, gap: 28 },
  bar: { backgroundColor: C.bg, borderTopWidth: 1, borderTopColor: C.line, padding: 16 },
});
