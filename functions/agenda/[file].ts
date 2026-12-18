// Link da agenda para o Google Agenda: https://<site>/agenda/<token>.ics
// Pages Function do Cloudflare (a pasta functions/ vira rotas do site).
// A lógica fica em src/server/agendaFeed.ts (com testes).
import { handleAgendaFeed } from '../../src/server/agendaFeed';

interface Env {
  SUPABASE_URL?: string;
  SUPABASE_PUBLISHABLE_KEY?: string;
  EXPO_PUBLIC_SUPABASE_URL?: string;
  EXPO_PUBLIC_SUPABASE_KEY?: string;
}

interface Context {
  request: Request;
  params: Record<string, string | string[] | undefined>;
  env: Env;
}

export const onRequest = (ctx: Context): Promise<Response> => {
  const file = ctx.params.file;
  return handleAgendaFeed(ctx.request, Array.isArray(file) ? file[0] : file, {
    supabaseUrl: ctx.env.SUPABASE_URL || ctx.env.EXPO_PUBLIC_SUPABASE_URL,
    supabaseKey: ctx.env.SUPABASE_PUBLISHABLE_KEY || ctx.env.EXPO_PUBLIC_SUPABASE_KEY,
  });
};
