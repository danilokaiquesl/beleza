import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { useState } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';

import type { TourTarget } from '@/domain/tour';

import { AddSheet } from './AddSheet';
import { useDesktop } from './desktop';
import { Icon } from './Icon';
import { usePressScale } from './motion';
import type { IconName } from './svgData';
import { menuStyles, TabItem } from './TabItem';
import { C } from './theme';
import { spot } from './tourSpots';

const APress = Animated.createAnimatedComponent(Pressable);

/** Menu fixo com as cinco abas à vista e o botão "+" com o que ela mais registra. */
export function TabBar({ state, descriptors, emitter, navigateToTab, insets, icons }: BottomTabBarProps & { icons: Record<string, IconName> }) {
  const [adding, setAdding] = useState(false);
  const press = usePressScale(0.92);
  const desktop = useDesktop();
  if (desktop) return null; // no computador o menu fica ao lado
  return (
    <View style={[menuStyles.bar, { paddingBottom: Math.max(insets.bottom, 6) }]}>
      <View style={menuStyles.col}>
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
          return (
            <TabItem
              key={route.key}
              ref={spot(route.name as TourTarget)}
              icon={icons[route.name] ?? 'home'}
              label={label}
              selected={focused}
              onPress={() => {
                const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                if (!focused && !event.defaultPrevented) navigateToTab(route.key);
              }}
              onLongPress={() => emitter.emit({ type: 'tabLongPress', target: route.key })}
            />
          );
        })}
      </View>
      <AddSheet visible={adding} onClose={() => setAdding(false)} />
    </View>
  );
}

const s = StyleSheet.create({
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
