import { StyleSheet, View } from 'react-native';

import { Mark } from './Icon';
import { Text } from './Text';
import { C, F, R } from './theme';

/** Cartão fidelidade: cada visita ganha um "m" de cílios. */
export function StampCard({ stamps, goal, title, text }: { stamps: number; goal: number; title: string; text: string }) {
  return (
    <View style={s.card} accessible accessibilityLabel={`Cartão fidelidade: ${stamps} de ${goal} selos. ${text}`}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
        <Text style={s.title} numberOfLines={1}>{title}</Text>
        <Text style={[s.title, { flex: 0 }]}>{stamps}/{goal}</Text>
      </View>
      <View style={s.grid}>
        {Array.from({ length: goal }, (_, i) => (
          <View key={i} style={[s.stamp, i < stamps ? { backgroundColor: C.lip } : { borderWidth: 1.5, borderColor: C.faint, borderStyle: 'dashed' }]}>
            {i < stamps ? <Mark width={26} color="#FFFFFF" /> : null}
          </View>
        ))}
      </View>
      <Text style={{ fontSize: 14, lineHeight: 20, color: C.ink2 }}>{text}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  card: { backgroundColor: C.soft, borderRadius: R.hero, padding: 18, gap: 14 },
  title: { flex: 1, fontFamily: F.title, fontSize: 18, color: C.ink },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  stamp: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
});
