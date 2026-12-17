# Mimo

App de gestão para profissionais de beleza solo e salões pequenos. Primeira
usuária: Milena (MIHMAKEUPS), maquiagem e sobrancelha, no espaço e a domicílio.

Um código só para **Android, iOS e Web**: Expo (React Native) + TypeScript +
Expo Router. Banco: Supabase (Postgres) — esquema em `supabase/migrations`.

## O que já funciona

- **Hoje**: atendimentos do dia, quanto falta receber, lucro do mês, primeiros
  passos e **quem chamar hoje** (clientes que passaram do ritmo de volta, com
  mensagem pronta no WhatsApp).
- **Agenda**: 14 dias, expediente e almoço, horários livres, bloqueio de manhã/tarde.
- **Novo horário**: um ou mais serviços (soma preço e tempo), no espaço ou a
  domicílio (tempo de ida e volta + taxa), e **só mostra horários que cabem**.
  Sinal opcional de 30%, descontado no final.
- **Atendimento**: lembrar e confirmar pelo WhatsApp, "Recebi o Pix" do sinal,
  chegou (registra atraso), terminou (recebe o restante e dá baixa no estoque),
  faltou, desmarcar (devolve o sinal com 48h, senão retém), cuidados pós.
- **Clientes**: cadastro, busca, ordem por quem mais gastou, ficha com LTV,
  ticket médio, ritmo de volta e histórico. **Clientes nunca são apagadas**,
  só inativadas.
- **Financeiro**: entradas e saídas do mês, fechamento por categoria, contas
  fixas do mês (DAS do MEI entra aqui como custo fixo), lançamento manual.
- **Ajustes**: nome do espaço, serviços (preço, tempo, cuidados pós), custos fixos.
- **Criar**: aba reservada (conteúdo vem na próxima etapa).

- **Conta**: login com e-mail e senha, Google ou Apple. Os dados ficam no
  aparelho (funciona sem internet) e são copiados para o Supabase em segundos;
  ao abrir o app, o que mudou em outro aparelho é trazido. Sem o `.env` o app
  roda só no aparelho, sem login. Como configurar: [docs/supabase.md](docs/supabase.md).

## Rodar

```bash
npm install
cp .env.example .env   # opcional: login e nuvem (ver docs/supabase.md)
npm run web        # abre no navegador
npm start          # QR code para abrir no celular com Expo Go
npm test           # regras de negócio (horários livres, sinal, LTV, fechamento)
npm run typecheck
npx expo lint
```

## Organização

```
src/domain/   regras de negócio puras (testadas com Vitest)
src/store/    estado do app (Zustand, salvo no aparelho)
src/lib/      cliente do Supabase e login
src/sync/     sincronização aparelho ↔ Supabase (tradução para as tabelas, envio e busca)
src/ui/       visual do protótipo v2 (tokens, componentes, ícones e logo do olho)
src/app/      telas (Expo Router): (tabs)/ Hoje, Agenda, Clientes, Financeiro, Criar
supabase/     esquema do banco com RLS por negócio
```

Fonte do visual e do fluxo: o protótipo clicável do Mimo.
