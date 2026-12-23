import { router, type Href } from 'expo-router';

import { IconBox, List, Row, Sheet } from './kit';
import type { IconName } from './svgData';
import { leaveSafely } from './unsaved';

const ADD: { icon: IconName; title: string; sub: string; href: Href }[] = [
  { icon: 'cal', title: 'Novo horário', sub: 'Marcar uma cliente na agenda', href: '/novo-horario' },
  { icon: 'check', title: 'Atendi sem marcar', sub: 'Registrar um atendimento que já aconteceu', href: '/ja-atendi' },
  { icon: 'wallet', title: 'Lançamento', sub: 'Algo que você pagou ou recebeu', href: '/lancamento' },
  { icon: 'gift', title: 'Vale-mimo', sub: 'Vender um presente para alguém usar aqui', href: '/vales/novo' },
  { icon: 'spark', title: 'Story', sub: 'Horários livres prontos para postar', href: '/criar/horarios' },
];

/** O que ela mais registra, atrás do botão "+". */
export function AddSheet({ visible, onClose, go = router.push }: { visible: boolean; onClose: () => void; go?: (href: Href) => void }) {
  return (
    <Sheet visible={visible} onClose={onClose} title="Adicionar">
      <List>
        {ADD.map((x, i) => (
          <Row
            key={x.title}
            first={i === 0}
            left={<IconBox name={x.icon} />}
            title={x.title}
            sub={x.sub}
            onPress={() => {
              onClose();
              leaveSafely(() => go(x.href));
            }}
          />
        ))}
      </List>
    </Sheet>
  );
}
