import type { ComponentRef, Ref } from 'react';
import { Pressable, StyleSheet, type View } from 'react-native';

import { Icon } from './Icon';
import type { IconName } from './svgData';
import { Text } from './Text';
import { C, HAIR, MAX_W } from './theme';

/** Um item do menu de baixo, igual nas abas e nas telas internas. */
export function TabItem({ ref, icon, label, selected, onPress, onLongPress }: { ref?: Ref<ComponentRef<typeof View>>; icon: IconName; label: string; selected: boolean; onPress: () => void; onLongPress?: () => void }) {
  const color = selected ? C.lipText : C.muted;
  return (
    <Pressable
      ref={ref}
      accessibilityRole="tab"
      accessibilityState={{ selected }}
      accessibilityLabel={label}
      onPress={onPress}
      onLongPress={onLongPress}
      style={menuStyles.tab}
    >
      <Icon name={icon} color={color} size={23} stroke={selected ? 2.2 : 1.7} />
      <Text style={{ fontSize: 11.5, fontWeight: selected ? '700' : '500', color }} numberOfLines={1}>{label}</Text>
    </Pressable>
  );
}

export const menuStyles = StyleSheet.create({
  bar: { backgroundColor: C.bg, borderTopWidth: HAIR, borderTopColor: C.line, paddingTop: 4 },
  col: { flexDirection: 'row', width: '100%', maxWidth: MAX_W, alignSelf: 'center', paddingHorizontal: 4 },
  tab: { flex: 1, minHeight: 52, alignItems: 'center', justifyContent: 'center', gap: 3 },
});
