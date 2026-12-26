# Publicar o app web (Cloudflare Pages, grátis)

O app web fica em `https://mimo-beleza.pages.dev`, e o link das clientes vira
`https://mimo-beleza.pages.dev/agendar/mihmakeups`. Depois de ligado, **cada
mudança que entra na `main` é publicada sozinha** em 1 a 3 minutos.

Por que Cloudflare Pages: liga direto no GitHub, não precisa de terminal, o
plano grátis permite uso comercial, não tem selo no canto da tela e não cobra
por créditos (500 publicações por mês e visitas sem limite). O link do Google
Agenda (`/agenda/<token>.ics`) roda na pasta `functions/` do repositório, que o
Cloudflare publica junto (100 mil acessos por dia no grátis).

O que o repositório já traz para o Cloudflare:

- `functions/agenda/[file].ts`: o link da agenda para o Google Agenda.
- `functions/agendar/[slug].ts`: nome, frase e capa na prévia do link das clientes.
- `functions/push.ts`: manda para o celular da profissional os avisos com o app
  fechado. Quem chama é o banco. Se o endereço do site mudar, ajuste a regra de
  `p_site` em `save_push` (migração 0019).
- `.node-version`: usa o Node 22 no build.
- Sem `404.html` no site, o Cloudflare abre o `index.html` em qualquer endereço
  (como `/agendar/mihmakeups`) e o app mostra a tela certa.

## 1. Criar a conta e ligar o repositório (uma vez só)

1. Abra <https://dash.cloudflare.com/sign-up> e crie a conta com e-mail e senha
   (não precisa de cartão). Confirme o e-mail.
2. No menu da esquerda, abra **Compute (Workers)** → **Workers & Pages** e
   clique em **Create** (ou **Create application**).
3. Escolha a aba **Pages** e clique em **Import an existing Git repository**
   (ou **Connect to Git**). Se aparecer a opção, prefira Pages, não Workers.
4. Clique em **Connect GitHub**, autorize e, na janela do GitHub, permita o
   acesso só ao repositório **beleza** ("Only select repositories").
5. Escolha `danilokaiquesl/beleza` e clique em **Begin setup**.
6. Preencha:
   - **Project name**: `mimo-beleza` (vira `https://mimo-beleza.pages.dev`).
     Se o nome já estiver ocupado, escolha outro e avise no chat, porque o
     endereço padrão fica no código.
   - **Production branch**: `main`
   - **Framework preset**: `None`
   - **Build command**: `npx expo export -p web`
   - **Build output directory**: `dist`
   - Não precisa de variável de ambiente nem chave: o app usa a chave pública
     do Supabase que já está no código.
7. Clique em **Save and Deploy** e espere aparecer **Success**.
8. Abra `https://mimo-beleza.pages.dev/agendar/mihmakeups` no celular.

O site já nasce público. Os ramos que não são a `main` também ganham um
endereço de prévia, como `https://<ramo>.mimo-beleza.pages.dev`.

## 2. Avisar o Supabase do endereço novo

No painel do Supabase (projeto `projetobeleza`) → **Authentication** →
**URL Configuration**:

- **Site URL**: troque para `https://mimo-beleza.pages.dev`.
- **Redirect URLs** → **Add URL**: `https://mimo-beleza.pages.dev/**`.
  Deixe as que já existem (a do Netlify, `http://localhost:8081/**` e as do
  celular) até a troca terminar.
- Clique em **Save**.

Sem isso, o login com Google e os e-mails de confirmação voltariam para o
endereço antigo.

## 3. Antes de largar o Netlify

O que fica guardado só no aparelho não muda de endereço sozinho: cada site tem a
sua memória no navegador. Então, **antes** de passar a usar o endereço novo:

1. No endereço antigo, abra o Me Mimei com internet e espere sincronizar (o que não
   subiu ainda vai para o Supabase).
2. No endereço novo, entre com a mesma conta. Tudo volta do Supabase.
3. Quem colocou o Me Mimei na Tela de Início: apague o atalho velho e adicione de
   novo a partir do endereço novo.
4. Troque o link das clientes onde ele estiver divulgado (bio do Instagram,
   WhatsApp, etc.).
5. No Google Agenda, o endereço da agenda muda. Em **Ajustes > Ver no Google
   Agenda**, toque em **Abrir no Google Agenda** de novo e apague a agenda
   antiga no Google.

O `netlify.toml` já faz o Netlify só mandar quem abrir o endereço antigo
(`mimo-beleza.netlify.app/...`) para o mesmo caminho no endereço novo. Ele não
monta mais o app. Para gastar ainda menos créditos, no painel do Netlify:
**Project configuration** → **Build & deploy** → **Deploy Previews** → **Don't
deploy pull requests**. Depois de uns meses, quando ninguém mais usar o link
velho, dá para apagar o projeto do Netlify, o `netlify.toml` e a Redirect URL do
Netlify no Supabase.

## 4. Link certo também no app do celular

No navegador o link usa o próprio endereço do site. No app do celular ele usa
`https://mimo-beleza.pages.dev`, que já vem no código (`src/lib/booking.ts`).
Se um dia o site mudar de endereço (um domínio próprio, por exemplo), troque ali
ou ponha `EXPO_PUBLIC_SITE_URL=https://novo-endereco` num arquivo `.env`.

## Se algo der errado

- **Build falhou**: abra o deploy, copie as últimas linhas do log e mande no
  chat.
- **Página em branco ao abrir `/agendar/...`**: confira se o build terminou com
  **Success** e se o diretório de saída é `dist`.
- **Quero outro nome ou um domínio próprio**: em **Custom domains** dá para
  ligar um domínio (como `mimo.app.br`). Depois atualize o Site URL e as
  Redirect URLs no Supabase e o endereço padrão no código.
