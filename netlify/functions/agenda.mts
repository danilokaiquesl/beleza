// Link da agenda para o Google Agenda: https://<site>/agenda/<token>.ics
// A lógica fica em src/server/agendaFeed.ts (com testes).
import { handleAgendaFeed } from '../../src/server/agendaFeed';

export default async (req: Request, context: { params: Record<string, string | undefined> }) =>
  handleAgendaFeed(req, context.params.file, {
    supabaseUrl: process.env.SUPABASE_URL || process.env.EXPO_PUBLIC_SUPABASE_URL,
    supabaseKey: process.env.SUPABASE_PUBLISHABLE_KEY || process.env.EXPO_PUBLIC_SUPABASE_KEY,
  });

export const config = {
  path: '/agenda/:file',
  method: ['GET', 'HEAD'],
};
