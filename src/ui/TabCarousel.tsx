import type React from 'react';
import { useEffect, useRef } from 'react';
import { Animated, Pressable, ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native';
import type { BottomTabBarProps } from 'expo-router/js-tabs';

import { Icon } from './Icon';
import { usePressScale } from './motion';
import type { IconName } from './svgData';
import { C, HAIR, R } from './theme';

const APress = Animated.createAnimatedComponent(Pressable);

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
        contentContainerStyle={s.row}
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
            <TabPill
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
              focused={focused}
            >
              <Icon name={icons[route.name] ?? 'home'} color={color} size={19} stroke={1.4} />
              <Text style={[s.label, { color }]}>{label}</Text>
            </TabPill>
          );
        })}
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  bar: { backgroundColor: C.bg, borderTopWidth: HAIR, borderTopColor: C.line, paddingTop: 10 },
  row: { paddingHorizontal: 12, gap: 8, alignItems: 'center' },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 44,
    paddingHorizontal: 16,
    borderRadius: R.pill,
    borderWidth: HAIR,
    borderColor: C.line,
  },
  pillOn: { backgroundColor: C.ink, borderColor: C.ink },
  label: { fontSize: 14, fontWeight: '500', letterSpacing: 0.2 },
});

/**
 * Pílula da aba. Trocar de aba é a ação mais repetida do app, então a troca é
 * imediata (sem transição de tela); só o toque afunda um pouco para confirmar.
 */
function TabPill({
  focused,
  children,
  ...props
}: Omit<React.ComponentProps<typeof Pressable>, 'style' | 'children'> & { focused: boolean; children: React.ReactNode }) {
  const press = usePressScale(0.95);
  return (
    <APress {...props} onPressIn={press.onPressIn} onPressOut={press.onPressOut} style={[s.pill, focused && s.pillOn, press.style]}>
      {children}
    </APress>
  );
}
