# Configurar o Supabase (login e nuvem)

Passo a passo para ligar o login e a cópia dos dados na nuvem. Leva uns 15
minutos para o e-mail e mais uns 15 para o Google. Nenhuma chave secreta
precisa ser compartilhada com ninguém.

## 1. Criar a conta e o projeto

1. Entre em https://supabase.com e clique em **Start your project**. Dá para
   entrar com o GitHub (o mesmo do repositório).
2. Crie uma organização (plano **Free**).
3. **New project**:
   - Name: `projetobeleza`
   - Database password: clique em **Generate a password** e guarde num lugar
     seguro (gerenciador de senhas). O app não usa essa senha.
   - Region: **South America (São Paulo)**.
4. Espere o projeto ficar pronto (1 a 2 minutos).

## 2. Criar as tabelas

1. No menu da esquerda, abra **SQL Editor** > **New query**.
2. Copie todo o conteúdo de `supabase/migrations/0001_nucleo.sql`, cole e
   clique em **Run**. Deve aparecer "Success. No rows returned".
3. Faça o mesmo com cada arquivo seguinte de `supabase/migrations/`, **na ordem
   dos números** (0002, 0003, 0004…). Cada um só precisa rodar uma vez. Ao
   atualizar o app, rode só os arquivos novos.
4. Confira em **Table Editor**: devem aparecer `businesses`, `clients`,
   `appointments` e as outras, todas com o selo de RLS ligado.

## 3. Ligar o app ao projeto

O app já vem ligado ao projeto `projetobeleza` (endereço e chave pública em
`src/lib/supabase.ts`). Só mexa nisso para usar outro projeto: aí copie a
**Project URL** (sem o `/rest/v1/` do final) e a **Publishable key** para um
`.env` (veja `.env.example`). **Nunca use a Secret key / service_role no app.**

## Rodar no Windows

1. Instale o **Node.js LTS** em https://nodejs.org (avançar, avançar, concluir).
2. Instale o **GitHub Desktop** em https://desktop.github.com, entre com sua conta
   e clique em **File > Clone repository > danilokaiquesl/beleza**.
3. No GitHub Desktop, em **Current branch**, escolha a branch do PR que quer
   testar (ou `main` depois de mesclar).
4. Clique em **Repository > Open in Command Prompt** (ou PowerShell) e rode:
   ```
   npm install
   npm run web
   ```
   O navegador abre em `http://localhost:8081` com a tela de entrar.
5. Para testar no celular: instale o app **Expo Go**, rode `npm start` no lugar de
   `npm run web` e leia o QR code com a câmera (celular e computador no mesmo Wi-Fi).

## 4. Login com e-mail e senha

Já vem ligado. Em **Authentication** > **URL Configuration**:

- **Site URL**: `http://localhost:8081` por enquanto (depois, o endereço do app na web: veja [publicar-web.md](publicar-web.md)).
- **Redirect URLs**, adicione:
  - `mimo://**` (app instalado)
  - `exp://**` (testes com o Expo Go)
  - `http://localhost:8081/**` (web no computador)

Se o e-mail de confirmação não chegar (o envio gratuito é limitado e às vezes
cai no spam), para os testes dá para desligar a confirmação em
**Authentication** > **Sign In / Providers** > **Email** > **Confirm email**.
Religue antes de abrir o app para clientes.

O Supabase gratuito manda poucos e-mails por hora (confirmação de conta e
"esqueci a senha"). Para os testes com a Milena isso basta. Para vender o app,
configure um SMTP próprio em **Authentication** > **Emails** > **SMTP Settings**
(ex.: Resend ou Brevo).

## 5. Login com Google

1. Em https://console.cloud.google.com crie um projeto (`projetobeleza`).
2. Abra **Google Auth Platform** e preencha **Branding** (nome "Me Mimei", seu e-mail) e
   **Audience** como **External**. Em **Data Access**, só `openid`,
   `userinfo.email` e `userinfo.profile`.
3. **Clients** > **Create client** > **Web application**.
   - Em **URIs de redirecionamento autorizados**, cole o endereço que o Supabase
     mostra em **Authentication** > **Sign In / Providers** > **Google**
     ("Callback URL", parecido com `https://xxxx.supabase.co/auth/v1/callback`).
4. Copie o **ID do cliente** e a **Chave secreta do cliente** e cole direto no
   Supabase, em **Authentication** > **Sign In / Providers** > **Google**, e ligue
   o Google. Essa chave secreta fica só no Supabase: não mande por chat.

Com o login usando só nome e e-mail, o Google não pede análise do app. Depois de
testar, em **Audience**, toque em **Publish app**. Para aparecer o nome
do app (e não o endereço do Supabase) na tela do Google, é preciso verificar a
marca, com domínio próprio, página inicial e política de privacidade.

O app pergunta ao Supabase (`/auth/v1/settings`) o que está ligado e só mostra
esses botões. Ligar ou desligar no painel já muda a tela, sem publicar de novo.

## 6. Login com Apple

Exige a conta de desenvolvedor da Apple (US$ 99 por ano), que também serve para
publicar na App Store. Em https://developer.apple.com/account, em
**Certificates, Identifiers & Profiles**:

1. **Identifiers** > **+** > **App IDs**: Bundle ID `app.mimo.beleza`, com **Sign in
   with Apple** marcado.
2. **Identifiers** > **+** > **Services IDs**: por exemplo `app.mimo.beleza.web`.
   Ligue **Sign in with Apple** > **Configure** e coloque:
   - Domains: `jcrizzfkfhkkkypicgdw.supabase.co`
   - Return URLs: `https://jcrizzfkfhkkkypicgdw.supabase.co/auth/v1/callback`
3. **Keys** > **+**, com **Sign in with Apple**. Baixe o arquivo `.p8` (só dá para
   baixar uma vez) e guarde num lugar seguro, nunca no repositório nem no chat.
4. No Supabase, **Authentication** > **Sign In / Providers** > **Apple**: em
   **Client IDs**, o Services ID vem **primeiro**; em **Secret Key**, o código gerado
   com o `.p8` na página de ajuda do Supabase.

**O Secret Key vence em 6 meses.** Ponha um lembrete para gerar outro com o mesmo
`.p8`; se vencer, o botão da Apple para de funcionar (os outros continuam).

## 7. Digital ou rosto (passkey)

Em **Authentication** > **Passkeys**, ligue e preencha:

- **Relying Party Display Name**: `Me Mimei`
- **Relying Party ID**: `mimo-beleza.pages.dev` (sem `https://`)
- **Relying Party Origins**: `https://mimo-beleza.pages.dev`

É um recurso beta do Supabase. A biometria fica no celular; o Supabase guarda só
uma chave pública. Quem já tem conta ativa pelo convite no Hoje ou em **Ajustes >
Conta > Formas de entrar**. **Trocar o Relying Party ID (um domínio novo) invalida
as digitais já ativadas**: cada pessoa entra de outro jeito e ativa de novo.
Funciona no navegador; os apps de loja vão precisar de um módulo nativo.

## 8. Uma pessoa, uma conta

- Entrar com Google ou Apple usando o **mesmo e-mail** já confirmado cai na mesma
  conta, sozinho.
- Com e-mail diferente (ou o "Ocultar meu e-mail" da Apple) o Supabase cria outra
  conta, vazia. Para evitar, a pessoa entra do jeito de sempre e usa **Ajustes >
  Conta > Formas de entrar > Conectar Google/Apple**. Isso precisa de **Allow
  manual linking** ligado em **Authentication** > **Sign In / Providers**.
- Se cair numa conta vazia, a primeira tela mostra com que e-mail ela entrou e
  oferece **Entrar com outra conta**. Nada da conta certa se perde.

## Como a sincronização funciona

- Tudo é salvo primeiro no aparelho, então o app funciona sem internet.
- Com login, cada mudança vai para o Supabase em cerca de 2 segundos. Ao abrir o
  app ou voltar para ele, o que mudou em outro aparelho é trazido.
- No primeiro login, o que já estava no aparelho vai para a nuvem. Se a conta já
  tinha dados (ex.: celular novo), os dados da nuvem substituem os do aparelho.
- "Sair da conta" envia o que falta e apaga os dados deste aparelho (eles
  continuam na nuvem).
- Cada conta só enxerga o próprio negócio (RLS no banco), e clientes nunca são
  apagadas, nem pelo banco. A exceção é excluir a conta inteira (abaixo).
- Com o app aberto, ele confere a nuvem a cada minuto, para os pedidos do link
  de agendamento aparecerem sozinhos.

## Excluir a conta

Precisa da migração `0012_excluir_conta.sql`. Em **Ajustes > Conta > Excluir minha
conta**, a profissional escreve EXCLUIR e tudo some na hora: as fotos no Storage,
os dados do negócio e o login. Não dá para recuperar. Sem a migração, a tela avisa
e nada é apagado.

- O app apaga primeiro os arquivos da pasta do negócio, em qualquer bucket, e o
  banco só exclui a conta se não sobrou nenhum.
- Outro aparelho ligado à mesma conta se limpa ao sincronizar, na primeira hora. Depois
  disso, só volta para a tela de entrar.
- **Tabela nova**: `business_id` com `on delete cascade`, e também `cascade` ou `set
  null` se apontar para clientes, serviços ou atendimentos. Senão a exclusão falha.

## Link de agendamento da cliente

Precisa da migração `0004_link_agendamento.sql`. Cada negócio ganha um link
(`/agendar/nome-do-espaco`), que a dona vê e ajusta em **Ajustes > Meu link de
agendamento**.

- A cliente não faz login. Ela só chama duas funções do banco: `booking_page`
  (serviços, expediente e os intervalos ocupados, sem nome nem telefone de
  ninguém) e `request_booking` (faz o pedido). Visitantes continuam sem acesso a
  nenhuma tabela.
- O pedido é conferido de novo no banco: serviços ativos, preço e tempo, dia
  aberto, almoço, bloqueios, outros atendimentos e ida e volta no domicílio. Dois
  pedidos ao mesmo tempo não pegam o mesmo horário.
- Contra abuso: no máximo 20 pedidos pelo link por hora no negócio, e 3 pedidos
  em aberto por telefone.
- A cliente é achada pelo telefone (ou criada). As escolhas dela (promoções,
  fotos, alergias) começam desligadas e ficam na ficha.
- Para a cliente abrir o link de fora, o app web precisa estar publicado num
  endereço (ex.: EAS Hosting). Coloque esse endereço em `EXPO_PUBLIC_SITE_URL`
  para o app do celular mostrar o link certo. Enquanto isso, teste em
  `http://localhost:8081/agendar/<seu-link>`.

## Taxa de deslocamento por km

Precisa da migração `0007_deslocamento_km.sql`. Em **Ajustes > Meu link de
agendamento > Atendimento em casa**, a dona escolhe **Por km** (ou continua
**Por região**), marca de onde sai (pelo endereço do espaço ou "Estou no espaço
agora") e diz o valor do km, se cobra ida e volta, a taxa mínima e até quantos
km vai.

- A cliente preenche o endereço completo (CEP, rua, número, complemento,
  bairro, cidade e UF). O CEP preenche o resto sozinho (ViaCEP).
- "Calcular deslocamento" acha o endereço no mapa (OpenStreetMap/Nominatim) e
  a distância de carro (OSRM). Taxa = km × valor do km (× 2 com ida e volta),
  para cima no real, nunca abaixo da mínima. Tempo de ida = 10 min + 2 min por
  km, de 5 em 5; a agenda guarda ida e volta.
- O banco refaz a conta: a distância informada tem que ficar entre a linha reta
  e 2,5× ela (sem rota, linha reta × 1,3). Acima do limite de km, o pedido é
  recusado. O endereço do atendimento fica com os km no fim (ex.: "· 6,9 km").
- Os três serviços de mapa são grátis e sem chave, com limite de uso justo
  (1 busca por segundo no Nominatim). Para muito volume, trocar em
  `src/lib/geo.ts`.

## Ver os atendimentos no Google Agenda

Precisa da migração `0005_agenda_google.sql` e do site publicado no Cloudflare Pages
(veja [publicar-web.md](publicar-web.md)). A dona abre **Ajustes > Ver no Google
Agenda** e toca em **Abrir no Google Agenda**.

- É uma agenda **assinada por link** (formato iCal, `.ics`), não uma
  sincronização pela API do Google. Não precisa de chave, projeto no Google Cloud
  nem permissão especial na conta Google.
- O link é `https://<site>/agenda/<token>.ics`. O token tem 64 letras aleatórias e
  é o que protege a agenda; **Gerar link novo** troca o token e o antigo para de
  funcionar na hora.
- O site chama a função pública `calendar_feed(token)`, que devolve só horário,
  serviços, primeiro nome da cliente (dá para trocar por "Cliente") e o endereço
  no domicílio. Nunca telefone, alergias, observações nem valores. A montagem do
  arquivo fica em `functions/agenda/[file].ts` → `src/server/agendaFeed.ts`.
- Só leitura: o que ela mudar no Google não volta para o Me Mimei.
- O Google atualiza agendas assinadas no tempo dele (em geral algumas vezes por
  dia), então uma mudança pode levar algumas horas para aparecer lá.
- Entram atendimentos de 60 dias atrás até 1 ano para frente; desmarcados e
  faltas saem da agenda na próxima atualização.

## Vale-mimo, fidelidade, avisos e página do horário

Precisa das migrações `0008_vale_fidelidade_avisos.sql` e `0009_fotos_do_link.sql`.
As duas só criam coisas novas; nada do que existe muda, então podem rodar antes
de publicar a versão nova do app.

Sem elas o app continua funcionando e salvando o resto: vales, fidelidade e o
WhatsApp da dona ficam só no aparelho e sobem sozinhos depois; a página do
horário (`/meu-horario/…`), a página do vale e as fotos não aparecem.

- `client_notices` é escrita só pelo banco. A dona lê e marca como visto.
- As funções `my_booking`, `confirm_my_booking`, `cancel_my_booking`,
  `move_my_booking` e `gift_page` são públicas: a chave é o id, que ninguém
  adivinha. Elas mostram só o primeiro nome da cliente e nunca o endereço dela.
- Pedido (ou troca) feito pela cliente é confirmado pela dona, não por ela mesma.
- Fotos: bucket público `link-fotos`, até 12 por espaço, cada dona só mexe na
  própria pasta.

## Horário especial e tolerância no fim do dia

Precisa das migrações `0010_horario_especial.sql` e `0011_tolerancia_fechamento.sql`,
nessa ordem. Podem rodar antes ou depois de publicar a versão nova do app: sem
elas, as duas opções só não aparecem.

- **Horário especial**: com **Ajustes > Meu link de agendamento > Horário especial**
  em "Mostrar no link" (começa desligado), a cliente sugere dia e hora fora da
  agenda, até um ano para a frente. O pedido fica em `special_requests`, não ocupa
  horário e não cria cliente. A dona combina pelo WhatsApp e marca, ou recusa.
- Contra abuso: 20 sugestões por hora no negócio e 3 em aberto por telefone.
- **Tolerância**: em **Dias e horários**, quantos minutos o último atendimento pode
  passar do fechamento (`businesses.overtime_min`). Vale no app e no link; não
  invade almoço, bloqueio nem outro atendimento, e ninguém começa depois de fechar.

## Cupom de desconto

Precisa da migração `0015_cupons.sql`. Ela só cria coisas novas, então pode rodar
antes ou depois de publicar a versão nova do app. Sem ela, os cupons ficam só no
aparelho (dá para aplicar ao marcar e no atendimento) e o link não mostra o campo.

- O desconto vale para os serviços, nunca para o deslocamento, e o sinal é
  calculado sobre o valor já com desconto.
- `coupon_open`, `coupon_check` e `request_booking_coupon` são públicas. A última
  chama a `request_booking` e põe o desconto em cima, na mesma transação: se o
  cupom não valer, o pedido não é gravado.
- "Uma vez por cliente" e "primeira visita" olham o telefone. Horário desmarcado
  ou falta não conta como uso.
- O link de divulgação é `/agendar/<nome>?cupom=CODIGO`.

## Feedback das profissionais

Precisa da migração `0013_feedback.sql`. Pode rodar antes ou depois de publicar a
versão nova do app: sem ela, **Enviar feedback** só não aparece em Ajustes.

Para uma conta poder **ler** o que chega, rode uma vez no **SQL Editor**, com o
e-mail que ela usa para entrar no Me Mimei:

```sql
insert into public.app_admins (user_id)
select id from auth.users where email = lower('SEU-EMAIL-AQUI')
on conflict do nothing
returning 'pronto' as resultado;
```

Deve voltar uma linha com "pronto". Se voltar vazio, o e-mail não é o da conta (ou
ela já estava liberada). Depois, **Ajustes > Feedbacks recebidos** aparece nela.

- As tabelas `feedback` e `app_admins` são fechadas: o app só usa as funções
  `send_feedback`, `feedback_inbox` e `resolve_feedback`.
- Vão junto o nome dela, o nome do espaço e o tipo do aparelho ("iPhone · Safari").
  O WhatsApp só vai se ela pedir resposta. O e-mail dela não é mostrado.
- No máximo 20 envios por conta por dia. Excluir a conta apaga o que ela enviou.

## Minha página (mini site)

Precisa da migração `0014_mini_site.sql` (e da `0009`, das fotos). Só cria coisas
novas, então pode rodar antes ou depois de publicar. Sem ela, o link abre como antes
e a tela Minha página avisa que falta a migração.

- `link_sites`: uma linha por negócio. Só a dona lê e grava; a cliente recebe pela
  função pública `booking_site(slug)`, e o WhatsApp só sai se a dona ligar.
- A mensagem do botão de WhatsApp é editável com a migração `0017_mensagem_whatsapp.sql`
  (depois da `0014`). Sem ela, o campo não aparece e o botão usa a mensagem padrão.
- Das redes fica só o nome do perfil; quem monta o endereço é o app.
- Capa e foto de perfil vão no bucket `link-fotos`, na pasta do negócio. Ao trocar, a
  imagem antiga é apagada.
- A prévia do link no WhatsApp é a função `functions/agendar/[slug].ts`, do
  Cloudflare. Conta no mesmo limite grátis de 100 mil acessos por dia do link da
  agenda. Se o banco não responder em 1,5 s, a página abre sem a prévia.

## Etiquetas de clientes

Precisa da migração `0016_etiquetas_clientes.sql`. Pode rodar antes ou depois de
publicar a versão nova do app: sem ela, as etiquetas ficam só no aparelho e sobem
sozinhas quando a tabela existir.

- Cada linha de `client_tags` é uma etiqueta em uma cliente. Não há lista à parte:
  uma etiqueta existe enquanto alguma cliente tiver ela.
- Só a dona vê e muda. Nenhuma função pública lê essa tabela.
- **Sumidas** não é etiqueta gravada: o app calcula na hora, com a mesma regra do
  "Quem chamar hoje" (passou da hora de voltar e não tem horário marcado), incluindo
  quem já foi chamada.

## Mensagens prontas e lembretes

Precisa da migração `0018_mensagens_e_lembretes.sql`. Pode rodar antes ou depois de
publicar a versão nova do app: sem ela, os textos e as marcas ficam só no aparelho e
sobem sozinhos quando as tabelas existirem.

- `message_templates` guarda só os textos que a dona mudou. Sem linha, vale o padrão
  de `src/domain/messages.ts`. Confirmação e pós-atendimento continuam em `businesses`.
- `appointment_reminders` guarda para qual dia e hora ela abriu o lembrete. Se o
  horário mudar, a cliente volta a aparecer como não lembrada.

## Sinal avisado e avisos com o app fechado

Precisa da migração `0019_sinal_e_avisos.sql`. Pode rodar antes ou depois de publicar
a versão nova do app: sem ela, "Já paguei o sinal" e os avisos com o app fechado não
aparecem.

- `deposit_claims`: a cliente avisou que pagou, pela página do horário. Isso não muda
  o sinal; só a dona marca como pago. São no máximo 3 avisos por horário por dia.
- `push_devices`: aparelhos em que a dona ligou os avisos. Ninguém lê pela API.
- Quando entra um aviso em `client_notices` (menos `confirmou`), o banco chama
  `<site>/push` com um código que vale uma vez (`pg_net`). O site troca o código pelo
  aviso (`take_push`), cifra e envia. Detalhes em `src/server/push.ts`.
- Na tela bloqueada vão só primeiro nome, dia e hora.

Falta uma chave, posta uma vez só no SQL Editor. Gere o par no computador:

```bash
npx web-push generate-vapid-keys
```

```sql
insert into public.push_key (public_key, private_key) values ('PÚBLICA', 'PRIVADA');
```

A parte privada nunca vai para o repositório. Trocar a chave desliga os aparelhos até
cada um abrir o app de novo.

## Retorno por serviço

Precisa da migração `0020_retorno_por_servico.sql`. Pode rodar antes ou depois de
publicar a versão nova do app: sem ela, prazos, marcas de "Chamada" e o texto de
retorno ficam só no aparelho e sobem sozinhos quando as tabelas existirem.

- `service_returns` guarda só os serviços em que a dona escolheu o prazo (`days` nulo
  é "Não chamar"). Sem linha, vale a sugestão da categoria, em `src/domain/returns.ts`.
- `client_calls`: quando a cliente foi chamada pela última vez e quantas vezes seguidas.
  A marca deixa de valer quando ela é atendida.
- `return_messages`: o texto da mensagem, se a dona mudou o padrão.

## Preço "a partir de" e o que está incluso

Precisa da migração `0021_preco_a_partir_de.sql`. Pode rodar antes ou depois de
publicar a versão nova do app: sem ela, os campos ficam só no aparelho e o link mostra
o preço como antes.

- `service_details`: só os serviços em que a dona ligou "a partir de" ou escreveu o que
  está incluso. O preço do serviço passa a ser o mínimo.
- `appointment_prices`: os serviços "a partir de" de cada atendimento, com o mínimo do
  dia em que foi marcado. `final_cents` nulo é "ainda não combinado". Nos pedidos do
  link, quem cria a linha é um gatilho em `appointment_services`.
- O sinal é sempre sobre o mínimo. Valor final acima do mínimo entra em
  `services_cents`; abaixo, a diferença entra em `discount_cents`.
- As contas estão em `src/domain/prices.ts`.
