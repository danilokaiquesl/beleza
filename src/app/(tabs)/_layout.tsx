import { Tabs } from 'expo-router/js-tabs';

import type { IconName } from '@/ui/svgData';
import { TABS } from '@/ui/tabs';
import { TabBar } from '@/ui/TabBar';
import { TourHost } from '@/ui/Tour';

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
