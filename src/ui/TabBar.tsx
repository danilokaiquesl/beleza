import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';

import type { TourTarget } from '@/domain/tour';

import { Icon } from './Icon';
import { IconBox, List, Row, Sheet } from './kit';
import { usePressScale } from './motion';
import type { IconName } from './svgData';
import { Text } from './Text';
import { C, HAIR, MAX_W } from './theme';
import { spot } from './tourSpots';

const APress = Animated.createAnimatedComponent(Pressable);

const ADD: { icon: IconName; title: string; sub: string; href: Href }[] = [
  { icon: 'cal', title: 'Novo horário', sub: 'Marcar uma cliente na agenda', href: '/novo-horario' },
  { icon: 'check', title: 'Atendi sem marcar', sub: 'Registrar um atendimento que já aconteceu', href: '/ja-atendi' },
  { icon: 'wallet', title: 'Lançamento', sub: 'Algo que você pagou ou recebeu', href: '/lancamento' },
  { icon: 'gift', title: 'Vale-mimo', sub: 'Vender um presente para alguém usar aqui', href: '/vales/novo' },
  { icon: 'spark', title: 'Story', sub: 'Horários livres prontos para postar', href: '/criar/horarios' },
];

/** Menu fixo com as cinco abas à vista e o botão "+" com o que ela mais registra. */
export function TabBar({ state, descriptors, emitter, navigateToTab, insets, icons }: BottomTabBarProps & { icons: Record<string, IconName> }) {
  const [adding, setAdding] = useState(false);
  const press = usePressScale(0.92);
  return (
    <View style={[s.bar, { paddingBottom: Math.max(insets.bottom, 6) }]}>
      <View style={s.col}>
        <APress
          ref={spot('add')}
          accessibilityRole="button"
          accessibilityLabel="Adicionar"
          onPress={() => setAdding(true)}
          onPressIn={press.onPressIn}
          onPressOut={press.onPressOut}
          style={[s.fab, press.style]}
        >
          <Icon name="plus" size={28} color={C.onLip} stroke={2.4} />
        </APress>
        {state.routes.map((route, index) => {
          const focused = index === state.index;
          const { options } = descriptors[route.key];
          const label = typeof options.title === 'string' ? options.title : route.name;
          const color = focused ? C.lipText : C.muted;
          return (
            <Pressable
              key={route.key}
              ref={spot(route.name as TourTarget)}
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              accessibilityLabel={label}
              onPress={() => {
                const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                if (!focused && !event.defaultPrevented) navigateToTab(route.key);
              }}
              onLongPress={() => emitter.emit({ type: 'tabLongPress', target: route.key })}
              style={s.tab}
            >
              <Icon name={icons[route.name] ?? 'home'} color={color} size={23} stroke={focused ? 2.2 : 1.7} />
              <Text style={{ fontSize: 11.5, fontWeight: focused ? '700' : '500', color }} numberOfLines={1}>{label}</Text>
            </Pressable>
          );
        })}
      </View>
      <Sheet visible={adding} onClose={() => setAdding(false)} title="Adicionar">
        <List>
          {ADD.map((x, i) => (
            <Row
              key={x.title}
              first={i === 0}
              left={<IconBox name={x.icon} />}
              title={x.title}
              sub={x.sub}
              onPress={() => {
                setAdding(false);
                router.push(x.href);
              }}
            />
          ))}
        </List>
      </Sheet>
    </View>
  );
}

const s = StyleSheet.create({
  bar: { backgroundColor: C.bg, borderTopWidth: HAIR, borderTopColor: C.line, paddingTop: 4 },
  col: { flexDirection: 'row', width: '100%', maxWidth: MAX_W, alignSelf: 'center', paddingHorizontal: 4 },
  tab: { flex: 1, minHeight: 52, alignItems: 'center', justifyContent: 'center', gap: 3 },
  fab: {
    position: 'absolute',
    right: 16,
    top: -74,
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: C.lip,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#2A0A14',
    shadowOpacity: 0.28,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
    zIndex: 5,
  },
});
