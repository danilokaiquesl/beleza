import { router, type Href } from 'expo-router';
import { Fragment, type ReactNode } from 'react';
import { Linking, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CONTACT_EMAIL, type LegalBlock, type LegalDoc } from '@/domain/legal';

import { Wordmark } from './Icon';
import { Text } from './Text';
import { C, HAIR, MAX_W, T } from './theme';

/** Trecho sublinhado dentro de uma frase, que abre uma tela do app. */
export function TextLink({ href, children }: { href: Href; children: ReactNode }) {
  return (
    <Text accessibilityRole="link" onPress={() => router.push(href)} style={s.link}>
      {children}
    </Text>
  );
}

/** Termos ou Política: abrem com ou sem login, para a profissional e para a cliente. */
export function LegalPage({ doc, other }: { doc: LegalDoc; other: { label: string; href: Href } }) {
  return (
    <SafeAreaView edges={['bottom']} style={s.root}>
      <ScrollView contentContainerStyle={s.scroll}>
        <View style={s.col}>
          <Text style={T.sub}>Última atualização: {doc.updated}</Text>
          {doc.intro ? <Text style={s.p}>{doc.intro}</Text> : null}
          {doc.sections.map((x) => (
            <View key={x.title} style={{ gap: 10 }}>
              <Text accessibilityRole="header" style={T.title}>{x.title}</Text>
              {x.blocks.map((b, i) => (
                <Block key={i} block={b} />
              ))}
            </View>
          ))}
          <View style={s.end}>
            <Text style={s.p}>
              Leia também: <TextLink href={other.href}>{other.label}</TextLink>
            </Text>
            <Wordmark width={96} />
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function Block({ block }: { block: LegalBlock }) {
  if ('p' in block) return <Text style={s.p}>{withEmail(block.p)}</Text>;
  if ('list' in block) {
    return (
      <View style={{ gap: 8 }}>
        {block.list.map((it, i) => (
          <View key={i} style={s.item}>
            <View style={s.dot} />
            <Text style={[s.p, { flex: 1 }]}>
              {typeof it === 'string' ? it : (
                <>
                  <Text style={{ fontWeight: '600' }}>{it.lead}</Text> {it.text}
                </>
              )}
            </Text>
          </View>
        ))}
      </View>
    );
  }
  return (
    <View style={{ gap: 16 }}>
      {block.table.map((g, i) => (
        <View key={i}>
          {g.group ? <Text style={[T.label, { marginBottom: 4 }]}>{g.group}</Text> : null}
          {g.rows.map((r) => (
            <View key={r.name} style={s.row}>
              <Text style={[s.p, { fontWeight: '600' }]}>{r.name}</Text>
              <Text style={T.sub}>{r.text}</Text>
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

/** O e-mail de contato, onde aparecer, abre o aplicativo de e-mail. */
function withEmail(text: string): ReactNode {
  return text.split(CONTACT_EMAIL).map((part, i) => (
    <Fragment key={i}>
      {i > 0 ? (
        <Text accessibilityRole="link" onPress={() => Linking.openURL(`mailto:${CONTACT_EMAIL}`)} style={s.link}>{CONTACT_EMAIL}</Text>
      ) : null}
      {part}
    </Fragment>
  ));
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  scroll: { padding: 20, paddingBottom: 40 },
  col: { width: '100%', maxWidth: MAX_W + 80, alignSelf: 'center', gap: 28 },
  p: { fontSize: 15.5, lineHeight: 24, color: C.ink },
  item: { flexDirection: 'row', gap: 10 },
  dot: { width: 5, height: 5, borderRadius: 3, backgroundColor: C.lip, marginTop: 10 },
  row: { gap: 2, paddingVertical: 10, borderBottomWidth: HAIR, borderBottomColor: C.line },
  link: { textDecorationLine: 'underline' },
  end: { gap: 20, alignItems: 'center', paddingTop: 8 },
});
