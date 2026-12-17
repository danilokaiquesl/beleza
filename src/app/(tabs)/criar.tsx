import { Text } from 'react-native';

import { Card, IconBox, List, Row, Section, TabScreen } from '@/ui/kit';
import { T } from '@/ui/theme';

// A aba Criar (fotos/vídeos dos trabalhos, ideias de post, publis e permutas)
// vem depois do núcleo. Fica o lugar reservado para manter as 5 abas do protótipo.
export default function Criar() {
  return (
    <TabScreen title="Criar" subtitle="Conteúdo dos seus trabalhos">
      <Card style={{ gap: 6 }}>
        <Text style={T.title}>Em construção</Text>
        <Text style={T.sub}>
          Esta aba chega na próxima etapa. Primeiro estamos fazendo agenda, clientes e financeiro funcionarem de verdade.
        </Text>
      </Card>
      <Section title="O que vem aqui">
        <List>
          <Row first left={<IconBox name="star" />} title="Fotos e vídeos por atendimento" sub="Com autorização da cliente (menor de idade fica travado)" />
          <Row left={<IconBox name="send" />} title="Vídeo da semana" sub="Ideias de post com os trabalhos da semana" />
          <Row left={<IconBox name="tag" />} title="Publis e permutas" sub="O que entrou e o que foi combinado" />
        </List>
      </Section>
    </TabScreen>
  );
}
