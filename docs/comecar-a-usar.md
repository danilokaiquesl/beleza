# Como uma profissional nova começa a usar o Me Mimei

O Me Mimei hoje é um **site que funciona como app**: https://mimo-beleza.pages.dev.
Não precisa baixar nada de loja. As versões da Play Store e da App Store vêm
depois (precisam de build no EAS e das contas de desenvolvedora: US$ 25 uma vez
no Google, US$ 99 por ano na Apple).

## 1. Pôr o Me Mimei na tela do celular

Depois de entrar, o app mostra um aviso no Hoje e na Agenda com o botão
**Instalar**. Quem dispensar acha o mesmo em **Ajustes > Instalar na tela inicial**.
No Android o aviso pode levar uns 30 segundos de uso para aparecer (regra do
Chrome); no iPhone o app mostra o passo a passo, porque a Apple não deixa
instalar por botão.

Para fazer à mão, abra o endereço no navegador do celular e:

- **iPhone (Safari)**: botão Compartilhar (quadrado com seta) > **Adicionar à
  Tela de Início** > Adicionar.
- **Android (Chrome)**: menu ⋮ > **Adicionar à tela inicial** (ou **Instalar app**).

Aparece o ícone do M com cílios, "Me Mimei", e ele abre em tela cheia, sem a barra do navegador.
O ícone, o nome e a tela cheia vêm de `public/manifest.webmanifest` e
`public/index.html`.

## 2. Criar a conta

Na tela de entrar:

- **Continuar com Google**: o jeito mais simples, se o login com Google estiver
  ligado no Supabase (docs/supabase.md, passo 5).
- **Entrar com e-mail** > **Criar conta**: o Supabase manda um e-mail de
  confirmação. Enquanto não houver SMTP próprio esse e-mail pode não chegar;
  nesse caso confirme a conta no Supabase (Authentication > Users) ou desligue
  "Confirm email" (docs/supabase.md).

## 3. O que acontece no primeiro acesso

A conta nova começa em branco e o app faz uma pergunta por tela:

1. **Nome do espaço** e primeiro nome (o WhatsApp dela é opcional).
2. **O que faz** e onde atende.
3. **Preços**: sugestões para o que ela marcou, que dá para mudar ou desligar.
4. **Dias e horas** de atendimento, com almoço.

Os passos 3 e 4 têm "Faço depois". No fim, o negócio é criado no banco e o link
de agendamento sai do nome do espaço (se já existir, ganha `-2`, `-3`...). Quem já
tinha conta não passa por isso e continua com tudo o que cadastrou.

Depois ela confere e ajusta, tudo pelo avatar no topo (**Ajustes e conta**):

1. **Seu espaço**: nome, WhatsApp e chave Pix do sinal.
2. **Serviços**: preço, tempo, materiais e cuidados pós de cada um.
3. **Dias e horários**: expediente e almoço por dia.
4. **Custos fixos** e **Materiais e estoque**.
5. **Meu link de agendamento**: endereço, sinal, antecedência, atendimento em
   casa com regiões e taxas. Botão para copiar/compartilhar (bio do Instagram,
   WhatsApp).

## 4. Passar o endereço `mihmakeups` para a conta dela

O endereço do link é único. Se uma conta de teste já usa `mihmakeups`, a conta
nova ganha `mihmakeups-2`. Para trocar:

1. Na conta de teste: Ajustes > Meu link > mude o endereço (ex.: `teste-danilo`)
   e salve.
2. Na conta dela: Ajustes > Meu link > mude para `mihmakeups` e salve.

Se a troca da conta de teste for feita **antes** de ela criar a conta, ela já
nasce com `mihmakeups` e não precisa do passo 2.

Agendamentos e clientes de teste ficam na conta de teste e não passam para a
dela.
