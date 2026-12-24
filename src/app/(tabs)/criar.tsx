import { router } from 'expo-router';

import { CriarDesk } from '@/ui/desk/Criar';
import { useDesktop } from '@/ui/desktop';
import { IconBox, List, Row, Section, Side, TabScreen } from '@/ui/kit';

// Aba Criar: posts de story prontos com os dados do app (agenda, serviços,
// atendimentos) e a identidade do espaço. Fotos/vídeos por atendimento, vídeo
// da semana e publis vêm depois.
export default function Criar() {
  return useDesktop() ? <CriarDesk /> : <CriarMobile />;
}

function CriarMobile() {
  return (
    <TabScreen title="Criar" subtitle="Stories prontos com a sua agenda e os seus preços">
      <Section title="Stories">
        <List>
          <Row first left={<IconBox name="cal" />} title="Horários da semana" sub="Os horários livres da agenda, do jeito que você posta" onPress={() => router.push('/criar/horarios')} />
          <Row left={<IconBox name="tag" />} title="Tabela de preços" sub="Seus serviços, com tema da época e selo de promoção" onPress={() => router.push('/criar/precos')} />
          <Row left={<IconBox name="gift" />} title="Vale-mimo" sub="Divulgue o seu vale-presente" onPress={() => router.push('/criar/vale')} />
          <Row left={<IconBox name="star" />} title="Antes e depois" sub="Duas fotos e o nome do serviço" onPress={() => router.push('/criar/antes-depois')} />
        </List>
      </Section>
      <Side>
      <Section title="Vem depois">
        <List>
          <Row first left={<IconBox name="send" />} title="Vídeo da semana" sub="Ideias de post com os trabalhos da semana" />
          <Row left={<IconBox name="users" />} title="Publis e permutas" sub="O que entrou e o que foi combinado" />
        </List>
      </Section>
      </Side>
    </TabScreen>
  );
}
