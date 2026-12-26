# Me Mimei

App de gestão para profissionais de beleza solo e salões pequenos. Primeira
usuária: Milena (MIHMAKEUPS), maquiagem e sobrancelha, no espaço e a domicílio.

Um código só para **Android, iOS e Web**: Expo (React Native) + TypeScript +
Expo Router. Banco: Supabase (Postgres) — esquema em `supabase/migrations`.

## O que já funciona

- **Primeiros passos**: conta nova começa em branco e responde uma coisa por
  tela (nome do espaço, o que faz e onde, preços sugeridos, dias e horas); no
  fim, o link já está no ar.
- **Tour**: depois dos primeiros passos, sete paradas mostram onde fica cada
  função, com a tela de verdade atrás. Quem já tinha conta recebe o convite no
  Hoje, e dá para rever em Ajustes (`src/domain/tour.ts`, `src/ui/Tour.tsx`).
- **Hoje**: a próxima cliente, quanto falta receber, pedidos do link e **quem
  chamar hoje** (clientes que passaram do ritmo de volta, com
  mensagem pronta no WhatsApp).
- **Agenda**: 14 dias para a frente e 30 para trás, expediente e almoço, horários livres, bloqueio de manhã/tarde. Vista por **dia** ou por **semana**.
- **Novo horário**: um ou mais serviços (soma preço e tempo), no espaço ou a
  domicílio (tempo de ida e volta + taxa), e **só mostra horários que cabem**.
  Sinal opcional (30% ou o que ela escolher), descontado no final.
- **Lembretes**: o Hoje lista as clientes do próximo dia com horário e marca quem já
  foi lembrada, no celular e no computador (`src/domain/reminders.ts`).
- **Atendimento**: aceitar ou recusar o pedido do link com a mensagem pronta, alergia
  à vista de quem atende, lembrar e confirmar pelo WhatsApp, "Recebi o Pix" do sinal,
  chegou (registra atraso), terminou (recebe o restante e dá baixa no estoque),
  desmarcar (se foi a profissional, o sinal sempre volta; se foi a cliente, vale o
  prazo de 48h ou o que ela escolheu), cuidados pós. Os textos ficam em Ajustes > Mensagens.
- **Acertar depois**: horário que já passou vira **Como foi?** (atendi, não veio
  ou remarcou), com as horas de verdade. **Atendi sem marcar** registra encaixe em
  qualquer dia e hora passados. Se a cliente pagou sem ser atendida, o valor
  entra no caixa como "horário perdido" ou vira sinal do próximo horário.
- **Painel de atendimento** (`/painel`): tela deitada para TV ou tablet, com quem
  está sendo atendida, quando termina, quem vem depois e a agenda correndo. Tem
  botões de começar e finalizar, ou só exibição. Como as clientes podem ver, só
  mostra primeiro nome, serviço e horário (`src/domain/panel.ts`).
- **Clientes**: cadastro, busca, ordem por quem mais gastou, ficha com LTV,
  ticket médio, ritmo de volta e histórico. **Clientes nunca são apagadas**,
  só inativadas. **Importar dos contatos**: ela escolhe quem vira cliente (no
  Chrome do Android abre a lista do celular; no iPhone e em outros navegadores,
  por um arquivo de contatos `.vcf`, lido só no aparelho).
- **Financeiro**: entradas e saídas do mês, fechamento por categoria, contas
  fixas do mês (DAS do MEI entra aqui como custo fixo), lançamento manual e
  **relatório do mês** (quem voltou, quem faltou, quem marcou sozinha).
- **Ajustes**: seu espaço (nome, WhatsApp e chave Pix), sinal e cancelamento (porcentagem e
  prazo de devolução), serviços (preço, tempo, cuidados pós), custos fixos.
- **Criar**: stories prontos em 1080×1920 para baixar ou compartilhar no
  Instagram: horários livres da semana (tirados da agenda, dá para desmarcar
  algum), tabela de preços (serviços cadastrados, tema Clássico/Natal/Dia das
  Mães/Noite e faixa de promoção) e antes e depois (duas fotos e o nome do
  serviço; o atendimento concluído tem o atalho). A imagem é feita no canvas do
  navegador, então por enquanto só no Me Mimei web.
- **Link de agendamento** (`/agendar/<nome>`): a cliente escolhe um ou mais
  serviços, vê valor e tempo somados e só horários livres (almoço, outros
  atendimentos e deslocamento no domicílio), informa nome e WhatsApp e escolhe
  o que autoriza (tudo desligado por padrão). O pedido cai na agenda e aparece em
  **Hoje > Pedidos pelo link**. Ajustes em **Ajustes > Meu link de agendamento**.
- **Minha página** (Ajustes ou Meu link): o link vira o site da profissional, com
  capa, foto, cor, letra, texto sobre ela, fotos dos trabalhos, redes sociais e onde
  fica. A cliente marca os serviços ali mesmo e segue para o horário. Quem não montou
  a página continua com o link abrindo direto no agendamento. No WhatsApp, o link
  mostra o nome, a frase e a capa (`src/domain/site.ts`, `src/ui/site.tsx`).
- **Horário especial**: se a dona ligar em Meu link, a cliente sugere um dia e uma
  hora fora da agenda. O pedido não ocupa horário: aparece no Hoje, as duas
  combinam pelo WhatsApp e a dona marca. No Novo horário, **Outro horário** aceita
  qualquer dia e hora e avisa o que atropela.
- **Tolerância no fim do dia**: em Dias e horários, quantos minutos o último
  atendimento pode passar do fechamento.

- **Vale-mimo**: vale-presente de um serviço ou de um valor, com cartão, código e
  página para quem recebe (`/vale/<id>`). O dinheiro entra no caixa na venda; o
  uso abate do atendimento e não entra de novo. Vale vendido e ainda não usado
  aparece separado, em Financeiro.
- **Cupom de desconto**: a dona cria o código (porcentagem ou valor, validade, limite de
  usos, uma vez por cliente ou só na primeira visita). A cliente usa no link, ou a dona
  aplica ao marcar e no atendimento. O desconto entra no valor do horário e no sinal, e
  o Financeiro recebe só o que foi pago (`src/domain/coupons.ts`).
- **Página do horário** (`/meu-horario/<id>`): a cliente confirma, troca,
  desmarca, põe na agenda do celular e vê como chegar. O link vai na mensagem de
  confirmação. As regras (prazo do sinal, horário livre) valem no banco.
- **Sinais em aberto**: a cliente toca em "Já paguei o sinal" na página do horário e a
  dona confere no Hoje. "Caiu" marca como pago e confirma o horário; quem não pagou dá
  para cobrar pelo WhatsApp ou liberar (`src/domain/deposits.ts`).
- **Avisos**: pedidos, sinais avisados, trocas e desmarques no sino e, se ela ligar, no
  celular mesmo com o Me Mimei fechado (`src/server/push.ts`, `src/lib/push.ts`).
- **Cartão fidelidade**, **fotos do trabalho** e **QR code** do link.
- **Enviar feedback**: em Ajustes, a profissional manda uma ideia, um problema ou um
  elogio e diz se quer resposta no WhatsApp. Quem cuida do Me Mimei lê tudo em
  **Ajustes > Feedbacks recebidos**, que não aparece para as outras contas.
- **Versão para computador**: em janela a partir de 1000 px e com mouse ou touchpad, o
  app troca sozinho para menu lateral, telas em colunas, agenda da semana aberta e
  clientes em tabela; a página da cliente ganha calendário e resumo ao lado. Celular
  e tablet não mudam. A regra está em `src/ui/desktop.ts`. As cinco abas têm tela
  própria de computador em `src/ui/desk/`; nas telas internas, `Columns` e `Side`
  dizem o que vai para a direita e `useDense` troca os tamanhos (`dk`, no `kit.tsx`).
- **Conta**: login com Google, Apple, digital ou rosto (passkey) ou e-mail e senha;
  a tela só mostra o que está ligado no Supabase. Em Ajustes dá para conectar vários
  jeitos de entrar à mesma conta. Os dados ficam no
  aparelho (funciona sem internet) e são copiados para o Supabase em segundos;
  ao abrir o app, o que mudou em outro aparelho é trazido. Já vem ligado ao projeto
  `projetobeleza`; com `EXPO_PUBLIC_SUPABASE_URL=off` no `.env` roda só no aparelho. Como configurar: [docs/supabase.md](docs/supabase.md).
- **Seus dados** (Ajustes > Conta): **Exportar meus dados** monta no aparelho uma
  planilha `.xlsx` com clientes, atendimentos, financeiro e o resto
  (`src/lib/exportSheets.ts`). **Excluir minha conta** apaga na hora as fotos, os
  dados e o login; é o único caminho que apaga clientes de verdade.

- **Termos e privacidade**: `/termos` e `/privacidade` abrem com ou sem login. O texto e
  o e-mail de contato ficam em `src/domain/legal.ts`; mudou o que o app guarda ou envia,
  mude lá também.

## Site de apresentação

`public/conheca/index.html` é a página que apresenta o Me Mimei para outras
profissionais, publicada em `/conheca/`. É um HTML só, sem build; o app continua
na raiz do endereço.

## Rodar

```bash
npm install
npm run web        # abre no navegador
npm start          # QR code para abrir no celular com Expo Go
npm test           # regras de negócio (horários livres, sinal, LTV, fechamento)
npm run typecheck
npx expo lint
```

## Publicar na web

O app web é publicado no Cloudflare Pages a cada push na `main` (veja `docs/publicar-web.md`).
Passo a passo da primeira vez: [docs/publicar-web.md](docs/publicar-web.md).

## Organização

```
src/domain/   regras de negócio puras (testadas com Vitest)
src/store/    estado do app (Zustand, salvo no aparelho)
src/lib/      cliente do Supabase e login
src/sync/     sincronização aparelho ↔ Supabase (tradução para as tabelas, envio e busca)
src/ui/       visual (tokens em theme.ts, componentes em kit.tsx, ícones e logo)
src/app/      telas (Expo Router): (tabs)/ Hoje, Agenda, Clientes, Financeiro, Criar
supabase/     esquema do banco com RLS por negócio
```

Fonte do visual e do fluxo: o protótipo clicável do Me Mimei.
