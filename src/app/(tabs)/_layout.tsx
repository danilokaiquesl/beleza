import { Tabs } from 'expo-router/js-tabs';

import type { IconName } from '@/ui/svgData';
import { TabBar } from '@/ui/TabBar';
import { TourHost } from '@/ui/Tour';

const TABS: { name: string; title: string; icon: IconName }[] = [
  { name: 'index', title: 'Hoje', icon: 'home' },
  { name: 'agenda', title: 'Agenda', icon: 'cal' },
  { name: 'clientes', title: 'Clientes', icon: 'users' },
  { name: 'financeiro', title: 'Financeiro', icon: 'wallet' },
  { name: 'criar', title: 'Criar', icon: 'spark' },
];

const ICONS = Object.fromEntries(TABS.map((t) => [t.name, t.icon])) as Record<string, IconName>;

export default function TabLayout() {
  return (
    <>
      <Tabs
        tabBar={(props) => <TabBar {...props} icons={ICONS} />}
        screenOptions={{ headerShown: false }}
      >
        {TABS.map((t) => (
          <Tabs.Screen key={t.name} name={t.name} options={{ title: t.title }} />
        ))}
      </Tabs>
      <TourHost />
    </>
  );
}
