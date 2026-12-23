import { router, type Href } from 'expo-router';

import { canImport } from '@/lib/contacts';
import { usePrefs } from '@/store/usePrefs';
import { useMimo } from '@/store/useMimo';
import { useAccount } from '@/sync/engine';

import { IconBox, List, Row, Section } from './kit';
import type { IconName } from './svgData';

/** O que falta para o app começar a render. O Hoje mostra até ela ter cliente e horário. */
export function FirstSteps() {
  const { services, clients, appointments } = useMimo();
  const linkShared = usePrefs((s) => s.linkShared);
  const session = useAccount((a) => a.session);
  const steps: { done: boolean; icon: IconName; title: string; sub: string; href: Href }[] = [
    { done: services.length > 0, icon: 'tag', title: 'Confira seus serviços', sub: 'Preço, tempo e cuidados de cada um', href: '/servicos' },
    ...(session ? [{ done: linkShared, icon: 'send' as const, title: 'Mande seu link para uma cliente', sub: 'Ela escolhe o horário sozinha', href: '/link' as Href }] : []),
    { done: clients.length > 0, icon: 'user', title: 'Cadastre a primeira cliente', sub: canImport ? 'Traga dos seus contatos ou digite' : 'Nome e WhatsApp já bastam', href: canImport ? '/clientes' : '/cliente/editar' },
    { done: appointments.length > 0, icon: 'cal', title: 'Marque um horário', sub: 'O app só mostra horários que cabem', href: '/novo-horario' },
  ];
  const done = steps.filter((x) => x.done).length;
  return (
    <Section title={`Primeiros passos, ${done} de ${steps.length}`}>
      <List>
        {steps.map((x, i) => (
          <Row key={x.title} first={i === 0} left={<IconBox name={x.done ? 'check' : x.icon} />} title={x.title} sub={x.done ? 'Feito' : x.sub} onPress={() => router.push(x.href)} />
        ))}
      </List>
    </Section>
  );
}
