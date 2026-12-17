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
3. Faça o mesmo com `supabase/migrations/0002_login_sync.sql`.
4. Confira em **Table Editor**: devem aparecer `businesses`, `clients`,
   `appointments` e as outras, todas com o selo de RLS ligado.

## 3. Ligar o app ao projeto

1. Em **Project Settings** > **API Keys**, copie a **Publishable key**
   (começa com `sb_publishable_`). Se só aparecer a aba "Legacy", use a `anon`
   `public`. **Não copie a Secret key / service_role.**
2. Em **Project Settings** > **Data API** (ou **API**), copie a **Project URL**
   (`https://xxxx.supabase.co`).
3. Na pasta do projeto, copie `.env.example` para `.env` e cole os dois valores.
   O `.env` não vai para o GitHub.
4. Reinicie o app (`npm start` ou `npm run web`). Agora ele abre na tela de entrar.

## 4. Login com e-mail e senha

Já vem ligado. Em **Authentication** > **URL Configuration**:

- **Site URL**: `http://localhost:8081` por enquanto (depois, o endereço do app na web).
- **Redirect URLs**, adicione:
  - `mimo://**` (app instalado)
  - `exp://**` (testes com o Expo Go)
  - `http://localhost:8081/**` (web no computador)

O Supabase gratuito manda poucos e-mails por hora (confirmação de conta e
"esqueci a senha"). Para os testes com a Milena isso basta. Para vender o app,
configure um SMTP próprio em **Authentication** > **Emails** > **SMTP Settings**
(ex.: Resend ou Brevo).

## 5. Login com Google

1. Em https://console.cloud.google.com crie um projeto (`projetobeleza`).
2. **APIs e serviços** > **Tela de permissão OAuth**: tipo **Externo**, nome
   "Mimo", seu e-mail de suporte. Em "Usuários de teste", adicione seu e-mail e o
   da Milena (enquanto o app não for publicado).
3. **Credenciais** > **Criar credenciais** > **ID do cliente OAuth** >
   **Aplicativo da Web**.
   - Em **URIs de redirecionamento autorizados**, cole o endereço que o Supabase
     mostra em **Authentication** > **Sign In / Providers** > **Google**
     ("Callback URL", parecido com `https://xxxx.supabase.co/auth/v1/callback`).
4. Copie o **ID do cliente** e a **Chave secreta do cliente** e cole direto no
   Supabase, em **Authentication** > **Sign In / Providers** > **Google**, e ligue
   o Google. Essa chave secreta fica só no Supabase: não mande por chat.

## 6. Login com Apple (depois)

Exige a conta de desenvolvedor da Apple (US$ 99 por ano), que também é
necessária para publicar na App Store. O botão já está no app (no iPhone e na
web); quando houver a conta, siga **Authentication** > **Sign In / Providers** >
**Apple** no Supabase. Até lá, o botão mostra "Esse tipo de login ainda não foi
ligado".

## Como a sincronização funciona

- Tudo é salvo primeiro no aparelho, então o app funciona sem internet.
- Com login, cada mudança vai para o Supabase em cerca de 2 segundos. Ao abrir o
  app ou voltar para ele, o que mudou em outro aparelho é trazido.
- No primeiro login, o que já estava no aparelho vai para a nuvem. Se a conta já
  tinha dados (ex.: celular novo), os dados da nuvem substituem os do aparelho.
- "Sair da conta" envia o que falta e apaga os dados deste aparelho (eles
  continuam na nuvem).
- Cada conta só enxerga o próprio negócio (RLS no banco), e clientes nunca são
  apagadas, nem pelo banco.
