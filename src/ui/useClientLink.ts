import type { Appointment } from '@/domain/types';
import { myBookingUrl } from '@/lib/booking';
import { useNotices } from '@/lib/notices';
import { syncNow, useAccount } from '@/sync/engine';

/**
 * Link em que a cliente confirma, troca ou desmarca o próprio horário. Só vai na
 * mensagem quando a nuvem já tem essa página e quando é a cliente quem falta
 * confirmar (pedido ou troca feita por ela espera o sim da dona).
 */
export function useClientLink(): (a: Appointment) => string | undefined {
  const on = useAccount((s) => s.extras && !!s.session);
  const notices = useNotices((s) => s.items);
  return (a) => {
    if (!on) return undefined;
    const hers = a.source === 'link' || notices.some((n) => n.appointment_id === a.id && n.kind === 'remarcou');
    if (a.status === 'agendado' && hers) return undefined;
    syncNow(); // o horário precisa estar na nuvem quando ela abrir
    return myBookingUrl(a.id);
  };
}
