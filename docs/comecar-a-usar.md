# Como uma profissional nova começa a usar o Mimo

O Mimo hoje é um **site que funciona como app**: https://mimo-beleza.netlify.app.
Não precisa baixar nada de loja. As versões da Play Store e da App Store vêm
depois (precisam de build no EAS e das contas de desenvolvedora: US$ 25 uma vez
no Google, US$ 99 por ano na Apple).

## 1. Pôr o Mimo na tela do celular

Abra o endereço no navegador do celular e:

- **iPhone (Safari)**: botão Compartilhar (quadrado com seta) > **Adicionar à
  Tela de Início** > Adicionar.
- **Android (Chrome)**: menu ⋮ > **Adicionar à tela inicial** (ou **Instalar app**).

Aparece o ícone do olho "Mimo" e ele abre em tela cheia, sem a barra do navegador.
O ícone, o nome e a tela cheia vêm de `public/manifest.webmanifest` e
`public/index.html`.

## 2. Criar a conta

Na tela de entrar:

- **Continuar com Google**: o jeito mais simples, se o login com Google estiver
  ligado no Supabase (docs/supabase.md, passo 5).
- **E-mail e senha** (aba "Criar conta"): o Supabase manda um e-mail de
  confirmação. Enquanto não houver SMTP próprio esse e-mail pode não chegar;
  nesse caso confirme a conta no Supabase (Authentication > Users) ou desligue
  "Confirm email" (docs/supabase.md).

## 3. O que acontece no primeiro acesso

Ao entrar pela primeira vez, o app cria o negócio dela no banco com os dados
iniciais de `src/domain/seed.ts`: nome **MIHMAKEUPS**, a tabela de serviços do
flyer, expediente de terça a sábado com almoço, custos fixos e alguns materiais.
Junto, o banco cria o link de agendamento a partir do nome do espaço
(`mihmakeups`; se já existir, `mihmakeups-2`, `-3`...).

Depois ela confere e ajusta, tudo pelo avatar no topo (**Ajustes e conta**):

1. **Meu negócio**: nome do espaço, nome dela e chave Pix do sinal.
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

## O que ainda falta para outras profissionais

Os dados iniciais são os da Milena. Antes de abrir o Mimo para outras pessoas é
preciso um cadastro de primeiro acesso (nome do espaço, tipo de serviço,
horários) que comece com uma conta em branco ou com modelos por área.
