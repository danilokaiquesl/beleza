// Prévia do link de agendamento (nome, frase e capa) no WhatsApp e nas redes.
// Pages Function do Cloudflare. A lógica fica em src/server/bookingShare.ts.
import { handleBookingShare } from '../../src/server/bookingShare';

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
  next: () => Promise<Response>;
}

export const onRequest = (ctx: Context): Promise<Response> => {
  const slug = ctx.params.slug;
  return handleBookingShare(ctx.request, Array.isArray(slug) ? slug[0] : slug, () => ctx.next(), {
    supabaseUrl: ctx.env.SUPABASE_URL || ctx.env.EXPO_PUBLIC_SUPABASE_URL,
    supabaseKey: ctx.env.SUPABASE_PUBLISHABLE_KEY || ctx.env.EXPO_PUBLIC_SUPABASE_KEY,
  });
};
