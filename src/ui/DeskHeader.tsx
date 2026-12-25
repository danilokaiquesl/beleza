import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { useHeadAction } from './deskHead';
import { Icon } from './Icon';
import { dk, FORM, WIDE } from './kit';
import { Text } from './Text';
import { C, HAIR } from './theme';
import { leaveSafely } from './unsaved';

/** O que cada tela interna diz ao cabeçalho (ver Page, no kit). */
export interface HeadOptions {
  title?: string;
  wide?: boolean;
  headId?: string;
}

/** Cabeçalho das telas internas no computador, na mesma coluna do conteúdo. `onBack` ausente: a seta leva ao início. */
export function DeskHeader({ options, onBack }: { options: HeadOptions; onBack?: () => void }) {
  const action = useHeadAction(options.headId);
  return (
    <View style={s.bar}>
      <View style={[s.col, { maxWidth: options.wide ? WIDE : FORM }]}>
        <Pressable accessibilityRole="button" accessibilityLabel={onBack ? 'Voltar' : 'Ir para o início'} onPress={() => leaveSafely(onBack ?? (() => router.replace('/')))} style={s.back}>
          <Icon name="back" size={18} color={C.ink2} />
        </Pressable>
        <Text accessibilityRole="header" style={[dk.title, { flex: 1 }]} numberOfLines={1}>{options.title ?? ''}</Text>
        {action ? <View style={dk.footerRow}>{action}</View> : null}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  bar: { backgroundColor: C.ground, paddingHorizontal: 32, paddingTop: 22, paddingBottom: 12 },
  col: { width: '100%', alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 40 },
  back: { width: 34, height: 34, borderRadius: 10, borderWidth: HAIR, borderColor: C.line, backgroundColor: C.surface, alignItems: 'center', justifyContent: 'center' },
});
