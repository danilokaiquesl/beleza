// Termos de Uso e Política de Privacidade. O texto foi aprovado pelo responsável:
// mudou algo no que o app guarda ou envia? Atualize aqui e a data abaixo.

export const CONTACT_EMAIL = 'ajudamemimei@gmail.com';
const UPDATED = '26 de dezembro de 2026';
const OWNER = 'Danilo Kaique da Silva Lima, pessoa física';

/** Parágrafo, lista (com começo em negrito, se houver) ou tabela por grupos. */
export type LegalBlock =
  | { p: string }
  | { list: (string | { lead: string; text: string })[] }
  | { table: { group?: string; rows: { name: string; text: string }[] }[] };

export interface LegalDoc {
  updated: string;
  intro?: string;
  sections: { title: string; blocks: LegalBlock[] }[];
}

export const TERMS: LegalDoc = {
  updated: UPDATED,
  sections: [
    {
      title: '1. O que é o Me Mimei',
      blocks: [
        {
          p: `O Me Mimei é um aplicativo para profissionais de beleza organizarem agenda, clientes, serviços, materiais e finanças, e receberem pedidos de horário por um link. O responsável é ${OWNER}. Contato: ${CONTACT_EMAIL}.`,
        },
        { p: 'Ao criar uma conta, você concorda com estes termos e com a Política de Privacidade.' },
      ],
    },
    {
      title: '2. Sua conta',
      blocks: [
        {
          list: [
            'Você precisa ter 18 anos ou mais.',
            'Use dados verdadeiros e cuide do seu acesso. O que for feito com a sua conta é sua responsabilidade.',
            'Se achar que alguém entrou na sua conta, troque a senha e nos avise.',
          ],
        },
      ],
    },
    {
      title: '3. O atendimento é entre você e a cliente',
      blocks: [
        { p: 'O Me Mimei é a ferramenta. Preços, horários, qualidade do serviço, sinal, devoluções e vales são combinados e cumpridos por você.' },
        {
          p: 'O app não recebe nem guarda dinheiro. Os valores que aparecem nele são anotações. O sinal vai direto para o seu Pix, e a devolução é feita por você, mesmo quando o app já registrou que ele foi devolvido.',
        },
      ],
    },
    {
      title: '4. Os dados das suas clientes',
      blocks: [
        {
          list: [
            'Você decide o que cadastrar e responde por ter autorização para isso.',
            'Alergias e informações de saúde são dados sensíveis. Só anote com a autorização da cliente e só o que for preciso para atender com segurança.',
            'Só poste fotos e só mande promoções para quem autorizou.',
            'Para atender menores de idade, combine com a mãe, o pai ou o responsável.',
            'Se uma cliente pedir para ver, corrigir ou apagar os dados dela, atenda o pedido. Podemos ajudar.',
          ],
        },
      ],
    },
    {
      title: '5. O que não pode',
      blocks: [
        {
          list: [
            'Usar o app para enganar pessoas, mandar mensagens em massa sem autorização ou praticar algo ilegal.',
            'Publicar fotos, textos ou marcas que não são seus sem permissão.',
            'Tentar acessar dados de outras contas ou atrapalhar o funcionamento do app.',
          ],
        },
        { p: 'Se isso acontecer, podemos suspender a conta. Sempre que possível, avisamos antes e ouvimos você.' },
      ],
    },
    {
      title: '6. Seu conteúdo',
      blocks: [
        {
          p: 'Suas fotos, textos e cadastros continuam seus. Você só nos autoriza a guardá-los e mostrá-los para o app funcionar, como na sua página de agendamento.',
        },
      ],
    },
    {
      title: '7. Preço',
      blocks: [
        {
          p: 'O Me Mimei é gratuito hoje. Se algum recurso passar a ser pago, avisamos com pelo menos 30 dias de antecedência. Nada será cobrado sem você aceitar.',
        },
      ],
    },
    {
      title: '8. Funcionamento',
      blocks: [
        {
          p: 'Cuidamos para o app ficar no ar e seguro, mas ele pode ter falhas ou pausas. Alguns recursos dependem de outros serviços, como WhatsApp, Google e a internet. Você pode baixar seus dados em Ajustes > Conta quando quiser, e recomendamos fazer isso de tempos em tempos.',
        },
        { p: 'Nada nestes termos tira direitos que a lei garante a você.' },
      ],
    },
    {
      title: '9. Sair do Me Mimei',
      blocks: [
        {
          p: 'Você pode excluir a conta em Ajustes > Conta. A exclusão é na hora e não tem volta: apaga cadastros, atendimentos, fotos e o login. Antes disso, baixe seus dados.',
        },
        { p: 'Se um dia o Me Mimei for encerrado, avisamos com pelo menos 30 dias para você baixar tudo.' },
      ],
    },
    {
      title: '10. Mudanças e lei aplicável',
      blocks: [
        {
          p: 'Se estes termos mudarem de forma importante, avisamos no app antes de a mudança valer. Vale a lei brasileira, e qualquer disputa pode ser resolvida na cidade onde você mora.',
        },
      ],
    },
  ],
};

export const PRIVACY: LegalDoc = {
  updated: UPDATED,
  intro: 'Guardamos só o que o app precisa para funcionar. Não vendemos dados, não mostramos anúncios e não usamos ferramentas de rastreamento.',
  sections: [
    {
      title: '1. Quem cuida dos dados',
      blocks: [
        { p: `O responsável pelo Me Mimei é ${OWNER}. Para qualquer assunto sobre dados, escreva para ${CONTACT_EMAIL}.` },
        {
          list: [
            { lead: 'Dados da conta da profissional:', text: 'o Me Mimei é o responsável (controlador).' },
            {
              lead: 'Dados das clientes:',
              text: 'a profissional é a responsável (controladora), porque é ela quem decide o que cadastrar e como usar. O Me Mimei guarda esses dados para ela (operador).',
            },
          ],
        },
      ],
    },
    {
      title: '2. Quais dados guardamos',
      blocks: [
        {
          table: [
            {
              group: 'Da profissional',
              rows: [
                { name: 'Nome, e-mail e jeito de entrar', text: 'Criar e proteger a conta' },
                {
                  name: 'Nome do espaço, WhatsApp, chave Pix, endereço, horários, serviços, preços, redes sociais e fotos',
                  text: 'Organizar o trabalho e montar a página de agendamento',
                },
                { name: 'Entradas, saídas, custos e materiais', text: 'Mostrar o financeiro e o estoque' },
                { name: 'Feedback enviado e, se quiser resposta, WhatsApp', text: 'Responder e melhorar o app' },
              ],
            },
            {
              group: 'Da cliente',
              rows: [
                { name: 'Nome, WhatsApp, horários, serviços, valores e observações', text: 'Marcar e realizar o atendimento' },
                { name: 'Instagram, aniversário e, se for menor, nome do responsável, quando a profissional anota', text: 'Manter o cadastro' },
                { name: 'Endereço, se o atendimento for em casa', text: 'Calcular o deslocamento e chegar ao local' },
                { name: 'Alergias e informações de saúde (dado sensível)', text: 'Atender com segurança' },
                { name: 'Se aceita promoções e fotos nas redes', text: 'Respeitar a escolha dela' },
              ],
            },
          ],
        },
        {
          p: 'Senhas são guardadas embaralhadas, e ninguém consegue lê-las. Se você entra com digital ou rosto, isso fica no seu aparelho e nunca chega até nós.',
        },
        { p: 'No aparelho, guardamos só o necessário para o app abrir, manter você conectada e funcionar sem internet.' },
      ],
    },
    {
      title: '3. Por que a lei permite',
      blocks: [
        {
          list: [
            { lead: 'Para cumprir o combinado:', text: 'conta, agenda e atendimento.' },
            {
              lead: 'Com autorização:',
              text: 'saúde, promoções e fotos. No link de agendamento, essas opções começam desligadas e só a cliente liga. Dá para mudar de ideia quando quiser.',
            },
            { lead: 'Por interesse legítimo:', text: 'proteger o app contra abuso e corrigir falhas.' },
          ],
        },
      ],
    },
    {
      title: '4. Quem vê',
      blocks: [
        {
          list: [
            { lead: 'A profissional', text: 'vê os dados das próprias clientes. Uma conta não enxerga a outra.' },
            {
              lead: 'Quem abre o link de agendamento',
              text: 'vê o que a profissional publica: nome, serviços, preços, fotos, redes, endereço do espaço e horários livres. Nunca vê outras clientes.',
            },
            { lead: 'Quem tem o link de um horário ou de um vale', text: 'vê os dados daquele horário ou vale. Não repasse esse link.' },
            {
              lead: 'O responsável pelo Me Mimei',
              text: 'só acessa dados quando é preciso para dar suporte, corrigir um problema ou cumprir a lei.',
            },
          ],
        },
        { p: 'Não entregamos dados a mais ninguém, a não ser por obrigação legal ou ordem da Justiça.' },
      ],
    },
    {
      title: '5. Serviços que usamos',
      blocks: [
        {
          table: [
            {
              rows: [
                { name: 'Supabase', text: 'Banco de dados, fotos e login' },
                { name: 'Cloudflare', text: 'Páginas do app e do link' },
                { name: 'ViaCEP', text: 'CEP, para completar o endereço' },
                { name: 'OpenStreetMap e OSRM', text: 'Endereço ou ponto no mapa, para calcular a distância, sem nome nem telefone' },
                { name: 'Google e Apple', text: 'Login, se você escolher entrar por eles' },
                {
                  name: 'Google Agenda',
                  text: 'Horário, serviço, primeiro nome e endereço do atendimento em casa, se a profissional ligar a agenda. Ela pode esconder o nome',
                },
                {
                  name: 'Google, Apple e Mozilla',
                  text: 'Entrega dos avisos no celular, com o conteúdo protegido por criptografia, se a profissional ligar',
                },
                { name: 'WhatsApp', text: 'A mensagem pronta e o número, quando alguém toca para enviar' },
              ],
            },
          ],
        },
        {
          p: 'Algumas dessas empresas ficam ou têm equipe fora do Brasil, como nos Estados Unidos e em Singapura. Por isso, dados podem ser tratados fora do país, só para os usos acima.',
        },
      ],
    },
    {
      title: '6. Por quanto tempo',
      blocks: [
        {
          p: 'Os dados ficam enquanto a conta da profissional existir. Quando ela exclui a conta, cadastros, atendimentos, fotos e login são apagados na hora. Cópias de segurança e registros técnicos dos fornecedores podem levar mais um tempo para sair.',
        },
      ],
    },
    {
      title: '7. Seus direitos',
      blocks: [
        {
          p: 'Você pode pedir, de graça, para saber se temos dados seus, ver, corrigir, levar para outro serviço ou apagar. Também pode saber com quem foram compartilhados e retirar uma autorização.',
        },
        {
          list: [
            { lead: 'Profissional:', text: 'corrija, baixe ou apague tudo direto em Ajustes, ou escreva para nós.' },
            {
              lead: 'Cliente:',
              text: 'fale com a sua profissional, que cuida do seu cadastro. Se não conseguir, escreva para nós com o nome dela e o seu WhatsApp, e ajudamos.',
            },
          ],
        },
        {
          p: 'Respondemos em até 15 dias. Podemos pedir uma confirmação de que você é você. Se não ficar satisfeita, você pode reclamar na Autoridade Nacional de Proteção de Dados (ANPD).',
        },
      ],
    },
    {
      title: '8. Menores de idade',
      blocks: [
        {
          p: 'A conta é só para maiores de 18 anos. Quem é menor deve marcar horário junto com a mãe, o pai ou o responsável, que também autoriza o uso dos dados.',
        },
      ],
    },
    {
      title: '9. Segurança',
      blocks: [
        {
          p: 'Os dados viajam protegidos por criptografia, e cada conta só acessa o que é dela. Nenhum sistema é livre de riscos. Se acontecer um problema que possa prejudicar alguém, avisamos as pessoas afetadas e a ANPD, como manda a lei.',
        },
      ],
    },
    {
      title: '10. Mudanças',
      blocks: [{ p: 'Se algo importante mudar nesta política, avisamos no app antes de valer.' }],
    },
  ],
};
