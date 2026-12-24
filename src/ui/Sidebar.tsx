import { router, usePathname, type Href } from 'expo-router';
import { useState, type ComponentRef, type Ref } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { TourTarget } from '@/domain/tour';
import { useNotices } from '@/lib/notices';
import { useMimo } from '@/store/useMimo';

import { AddSheet } from './AddSheet';
import { useDesktop } from './desktop';
import { Icon, Wordmark } from './Icon';
import { Button, Wide } from './kit';
import type { IconName } from './svgData';
import { currentTab, hasSidebar, TABS } from './tabs';
import { Text } from './Text';
import { C, F, HAIR } from './theme';
import { spot } from './tourSpots';
import { leaveSafely } from './unsaved';

/** Menu do computador: fica à esquerda em todas as telas da profissional. */
export function Sidebar() {
  const desktop = useDesktop();
  const path = usePathname();
  const [adding, setAdding] = useState(false);
  const name = useMimo((s) => s.settings.businessName);
  const owner = useMimo((s) => s.settings.ownerName);
  const unread = useNotices((s) => s.items.filter((n) => !n.read_at).length);
  if (!desktop || !hasSidebar(path)) return null;

  const onTab = TABS.some((t) => t.href === path);
  const current = currentTab(path);
  // das abas, abre por cima; de uma tela interna, troca de tela em vez de empilhar
  const open = (href: Href) => (onTab ? router.push(href) : router.dismissTo(href));
  const go = (href: Href) => {
    if (href === path) return;
    leaveSafely(() => (onTab && TABS.some((t) => t.href === href) ? router.navigate(href) : open(href)));
  };

  return (
    <View role="navigation" aria-label="Menu" style={s.side}>
      <Pressable accessibilityRole="link" accessibilityLabel={`Me Mimei, início. ${name}`} onPress={() => go('/')} style={s.brand}>
        <Wordmark width={124} color={C.blush} />
        <Text style={s.space} numberOfLines={1}>{name}</Text>
      </Pressable>

      <View ref={spot('add')} style={s.add}>
        <Wide><Button icon="plus" label="Adicionar" onPress={() => setAdding(true)} /></Wide>
      </View>

      <View style={s.items}>
        {TABS.map((t) => (
          <Item key={t.name} ref={spot(t.name as TourTarget)} icon={t.icon} label={t.title} selected={t.name === current} onPress={() => go(t.href)} />
        ))}
      </View>

      <View style={s.foot}>
        <Item icon="bell" label="Avisos" badge={unread} selected={path === '/avisos'} onPress={() => go('/avisos')} />
        <Pressable
          ref={spot('avatar')}
          accessibilityRole="link"
          accessibilityLabel="Ajustes e conta"
          aria-current={path === '/ajustes' ? 'page' : undefined}
          onPress={() => go('/ajustes')}
          style={[s.item, path === '/ajustes' && s.on]}
        >
          <View style={s.avatar}>
            <Text style={s.avatarT}>{owner.slice(0, 1).toUpperCase()}</Text>
          </View>
          <Text style={[s.label, path === '/ajustes' && s.labelOn]} numberOfLines={1}>Ajustes e conta</Text>
        </Pressable>
      </View>
      <AddSheet visible={adding} onClose={() => setAdding(false)} go={open} />
    </View>
  );
}

function Item({ ref, icon, label, selected, badge, onPress }: { ref?: Ref<ComponentRef<typeof View>>; icon: IconName; label: string; selected: boolean; badge?: number; onPress: () => void }) {
  return (
    <Pressable
      ref={ref}
      accessibilityRole="link"
      accessibilityLabel={badge ? `${label}, ${badge} ${badge === 1 ? 'novo' : 'novos'}` : label}
      aria-current={selected ? 'page' : undefined}
      onPress={onPress}
      style={[s.item, selected && s.on]}
    >
      <View style={s.ic}>
        <Icon name={icon} size={19} color={selected ? C.onWine : C.onWine2} stroke={selected ? 2.1 : 1.7} />
      </View>
      <Text style={[s.label, selected && s.labelOn]}>{label}</Text>
      {badge ? (
        <View style={s.badge}>
          <Text style={s.badgeT}>{badge > 9 ? '9+' : badge}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

const s = StyleSheet.create({
  side: { width: 224, backgroundColor: C.side, paddingHorizontal: 12, paddingTop: 22, paddingBottom: 12 },
  brand: { paddingHorizontal: 10, gap: 5, borderRadius: 10 },
  space: { fontSize: 12.5, color: C.onWine2 },
  add: { marginTop: 20, marginBottom: 16 },
  items: { gap: 2, flex: 1 },
  foot: { gap: 2, borderTopWidth: HAIR, borderTopColor: 'rgba(255,255,255,0.14)', paddingTop: 10 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 40, paddingHorizontal: 10, borderRadius: 10, backgroundColor: C.side },
  on: { backgroundColor: C.sideOn },
  ic: { width: 24, alignItems: 'center' },
  label: { flex: 1, fontSize: 14.5, fontWeight: '500', color: C.onWine2 },
  labelOn: { fontWeight: '600', color: C.onWine },
  avatar: { width: 24, height: 24, borderRadius: 12, backgroundColor: C.blush, alignItems: 'center', justifyContent: 'center' },
  avatarT: { fontFamily: F.title, fontSize: 12, color: C.onBlush },
  badge: { minWidth: 20, height: 20, paddingHorizontal: 5, borderRadius: 10, backgroundColor: C.lip, alignItems: 'center', justifyContent: 'center' },
  badgeT: { fontSize: 11, lineHeight: 13, fontWeight: '700', color: C.onLip },
});
