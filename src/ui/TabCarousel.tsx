import { useEffect, useRef } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native';
import type { BottomTabBarProps } from 'expo-router/js-tabs';

import { Icon } from './Icon';
import type { IconName } from './svgData';
import { C, R } from './theme';

// Na web publicada no Netlify grátis, o selo "Powered by Netlify" fica fixo no
// canto de baixo à direita. Esse espaço no fim do carrossel deixa rolar
// qualquer aba para fora de baixo do selo.
const WEB_END_SPACE = 210;

/** Menu de abas em carrossel: botões em pílula que rolam para o lado. */
export function TabCarousel({
  state,
  descriptors,
  emitter,
  navigateToTab,
  insets,
  icons,
}: BottomTabBarProps & { icons: Record<string, IconName> }) {
  const scroll = useRef<ScrollViewInstance>(null);
  const xs = useRef<Record<number, number>>({});

  // Traz a aba ativa para perto do começo do carrossel.
  useEffect(() => {
    const x = xs.current[state.index];
    if (x !== undefined) scroll.current?.scrollTo({ x: Math.max(0, x - 16), animated: true });
  }, [state.index]);

  return (
    <View style={[s.bar, { paddingBottom: Math.max(insets.bottom, 8) }]}>
      <ScrollView
        ref={scroll}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={[s.row, Platform.OS === 'web' && { paddingRight: WEB_END_SPACE }]}
      >
        {state.routes.map((route, index) => {
          const focused = index === state.index;
          const { options } = descriptors[route.key];
          const label = typeof options.title === 'string' ? options.title : route.name;
          const color = focused ? C.surface : C.ink2;
          const onPress = () => {
            const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
            if (!focused && !event.defaultPrevented) navigateToTab(route.key);
          };
          return (
            <Pressable
              key={route.key}
              onPress={onPress}
              onLongPress={() => emitter.emit({ type: 'tabLongPress', target: route.key })}
              onLayout={(e) => {
                xs.current[index] = e.nativeEvent.layout.x;
                // Ao abrir o app numa aba do meio, ela já aparece à vista.
                if (focused) scroll.current?.scrollTo({ x: Math.max(0, e.nativeEvent.layout.x - 16), animated: false });
              }}
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              accessibilityLabel={label}
              style={({ pressed }) => [s.pill, focused && s.pillOn, pressed && !focused && s.pillPressed]}
            >
              <Icon name={icons[route.name] ?? 'home'} color={color} size={20} stroke={focused ? 1.9 : 1.6} />
              <Text style={[s.label, { color }]}>{label}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  bar: { backgroundColor: C.surface, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line, paddingTop: 8 },
  row: { paddingHorizontal: 12, gap: 8, alignItems: 'center' },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 44,
    paddingHorizontal: 16,
    borderRadius: R.pill,
    backgroundColor: C.fill,
  },
  pillOn: { backgroundColor: C.ink },
  pillPressed: { backgroundColor: C.fill2 },
  label: { fontSize: 14, fontWeight: '600', letterSpacing: -0.1 },
});
