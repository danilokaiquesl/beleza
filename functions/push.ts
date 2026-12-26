// Aviso no celular da profissional com o app fechado: https://<site>/push
// Pages Function do Cloudflare. A lógica fica em src/server/push.ts (com testes).
import { handlePush } from '../src/server/push';

interface Env {
  SUPABASE_URL?: string;
  SUPABASE_PUBLISHABLE_KEY?: string;
  EXPO_PUBLIC_SUPABASE_URL?: string;
  EXPO_PUBLIC_SUPABASE_KEY?: string;
}

export const onRequest = (ctx: { request: Request; env: Env }): Promise<Response> =>
  handlePush(ctx.request, {
    supabaseUrl: ctx.env.SUPABASE_URL || ctx.env.EXPO_PUBLIC_SUPABASE_URL,
    supabaseKey: ctx.env.SUPABASE_PUBLISHABLE_KEY || ctx.env.EXPO_PUBLIC_SUPABASE_KEY,
  });
