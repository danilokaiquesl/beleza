# Publicar o app web (Netlify, grátis)

O app web fica num endereço público, como `https://mimo-beleza.netlify.app`, e o
link das clientes vira `https://mimo-beleza.netlify.app/agendar/mihmakeups`.
O arquivo `netlify.toml` na raiz já diz ao Netlify como montar o site. Depois de
ligado, **cada mudança que entra na `main` é publicada sozinha** em 1 a 3 minutos.

Por que Netlify: liga direto no GitHub, não precisa de terminal e o plano
grátis permite uso comercial (o grátis da Vercel é só para uso pessoal).

## 1. Criar a conta e ligar o repositório (uma vez só)

1. Abra <https://app.netlify.com/signup> e clique em **GitHub**. Autorize.
2. Na primeira tela, escolha o plano **Free** (não precisa de cartão).
3. Clique em **Add new project** → **Import an existing project** → **GitHub**.
4. Na janela do GitHub, permita o acesso ao repositório **beleza** (pode
   escolher "Only select repositories" e marcar só ele).
5. Escolha `danilokaiquesl/beleza`. Confira o que o Netlify preencheu sozinho
   (vem do `netlify.toml`):
   - Branch to deploy: `main`
   - Build command: `npx expo export -p web`
   - Publish directory: `dist`
6. Em **Project name**, escreva um nome livre, por exemplo `mimo-beleza`. Esse
   nome vira o endereço `https://mimo-beleza.netlify.app`.
7. Clique em **Deploy**. Espere a bolinha ficar verde ("Published").
8. Abra o endereço no celular e teste `/agendar/mihmakeups` no fim dele.

Não precisa colocar nenhuma chave no Netlify: o app já usa a chave pública do
Supabase que está no código.

## 2. Avisar o Supabase do endereço novo

No painel do Supabase (projeto `projetobeleza`) → **Authentication** →
**URL Configuration**:

- **Site URL**: troque para o endereço do Netlify, por exemplo
  `https://mimo-beleza.netlify.app`.
- **Redirect URLs** → **Add URL**: `https://mimo-beleza.netlify.app/**`.
  Deixe também as que já existem (`http://localhost:8081/**` e as do celular).
- Clique em **Save**.

Sem isso, o login com Google e os e-mails de confirmação voltariam para o
`localhost`.

## 3. Link certo também no app do celular

No navegador o link usa o próprio endereço do site. No app do celular ele usa
`https://mimo-beleza.netlify.app`, que já vem no código (`src/lib/booking.ts`).
Se um dia o site mudar de endereço, troque ali ou ponha
`EXPO_PUBLIC_SITE_URL=https://novo-endereco` num arquivo `.env`.

## Se algo der errado

- **Build falhou (bolinha vermelha)**: clique no deploy, copie as últimas
  linhas do log e mande no chat.
- **Página em branco ou "Page not found" ao abrir `/agendar/...`**: confira se
  o `netlify.toml` está na `main`.
- **Quero outro nome**: Project configuration → **Change project name**. Depois
  atualize o Site URL e as Redirect URLs no Supabase.
