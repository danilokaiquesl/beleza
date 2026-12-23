import { router, usePathname, type Href } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { confirmAction } from './confirm';
import { menuStyles, TabItem } from './TabItem';
import { parentTab, TABS } from './tabs';

/** O mesmo menu das abas, para as telas internas. `unsaved`: há algo preenchido sem salvar? */
export function InnerMenu({ unsaved }: { unsaved: () => boolean }) {
  const insets = useSafeAreaInsets();
  // a tela continua montada embaixo da próxima: guarda o endereço dela, não o atual
  const path = usePathname();
  const [current] = useState(() => parentTab(path));

  const go = (href: Href) => {
    // fecha as telas internas em vez de empilhar outra cópia das abas
    const leave = () => router.dismissTo(href);
    if (unsaved()) confirmAction('Sair sem salvar?', 'O que você preencheu nesta tela será perdido.', 'Sair', leave);
    else leave();
  };

  return (
    <View style={[menuStyles.bar, { paddingBottom: Math.max(insets.bottom, 6) }]}>
      <View style={menuStyles.col}>
        {TABS.map((t) => (
          <TabItem key={t.name} icon={t.icon} label={t.title} selected={t.name === current} onPress={() => go(t.href)} />
        ))}
      </View>
    </View>
  );
}
