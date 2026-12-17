import { Tabs } from 'expo-router/js-tabs';

import { Icon } from '@/ui/Icon';
import type { IconName } from '@/ui/svgData';
import { C } from '@/ui/theme';

const TABS: { name: string; title: string; icon: IconName }[] = [
  { name: 'index', title: 'Hoje', icon: 'home' },
  { name: 'agenda', title: 'Agenda', icon: 'cal' },
  { name: 'clientes', title: 'Clientes', icon: 'users' },
  { name: 'financeiro', title: 'Financeiro', icon: 'wallet' },
  { name: 'criar', title: 'Criar', icon: 'spark' },
];

export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: C.ink,
        tabBarInactiveTintColor: C.muted,
        tabBarStyle: { backgroundColor: C.surface, borderTopColor: C.line },
        tabBarLabelStyle: { fontSize: 11, fontWeight: '500' },
      }}
    >
      {TABS.map((t) => (
        <Tabs.Screen
          key={t.name}
          name={t.name}
          options={{
            title: t.title,
            tabBarIcon: ({ color, focused }) => <Icon name={t.icon} color={typeof color === 'string' ? color : C.ink} size={22} stroke={focused ? 1.9 : 1.6} />,
          }}
        />
      ))}
    </Tabs>
  );
}
